import { useMemo, useCallback, useRef, useEffect, useState, lazy, Suspense } from 'react';
import { productColor } from '../../utils/productColors';
import ReactFlow, {
  Background,
  MiniMap,
  Node,
  Edge,
  NodeTypes,
  ReactFlowProvider,
  useReactFlow,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useModelStore } from '../../stores/modelStore';
import { useLiveSimulationStore } from '../../stores/liveSimulationStore';
import { useAppStore } from '../../stores/appStore';
import { LiveStationNode } from '../factory-builder/nodes/LiveStationNode';
import { LiveBufferNode } from '../factory-builder/nodes/LiveBufferNode';
import { LiveGenericNode } from '../factory-builder/nodes/LiveGenericNode';
import { LiveAnimationOverlay } from './LiveAnimationOverlay';
import { useSimulationStore } from '../../stores/simulationStore';
import { registerElement } from '../../services/elementRegistry';

import { t } from '../../i18n';
import { useIsPhone } from '../../hooks/useIsPhone';
import { LiveFigures, ReplayBar } from './ReplayHud';
const Factory3DView = lazy(() =>
  import('../factory-builder/3d/Factory3DView').then(m => ({ default: m.Factory3DView }))
);


const liveNodeTypes: NodeTypes = {
  station: LiveStationNode,
  buffer: LiveBufferNode,
  source: LiveGenericNode,
  sink: LiveGenericNode,
  conveyor: LiveGenericNode,
  operator: LiveGenericNode,
  inspection: LiveStationNode,
  assembly: LiveStationNode,
  splitter: LiveGenericNode,
  merge: LiveGenericNode,
  disassembly: LiveStationNode,
  palletize: LiveStationNode,
  depalletize: LiveStationNode,
  matchbuffer: LiveBufferNode,
  agv: LiveGenericNode,
  roboticcell: LiveStationNode,
  humanoid: LiveGenericNode,
};

// Product type colors (must match LiveAnimationOverlay)
// #3 — State legend colors (always shown)
const STATE_LEGEND: { label: string; key: string; color: string }[] = [
  { label: 'Processing', key: 'processing', color: '#17C964' },
  { label: 'Starved', key: 'starved', color: '#F5A524' },
  { label: 'Blocked', key: 'blocked', color: '#F31260' },
  { label: 'Idle', key: 'idle', color: '#9ca3af' },
  { label: 'Off-shift', key: 'off_shift', color: '#64748b' },
  { label: 'Setup', key: 'setup', color: '#f97316' },
  { label: 'Failed', key: 'failed', color: '#b91c1c' },
  { label: 'Batching', key: 'batch_wait', color: '#2563EB' },
];

// Strip distribution type: "CNC Mill (Weibull)" → "CNC Mill"

// Solid zone colors for nav buttons
const ZONE_BTN_COLORS = [
  '#2563EB', '#f97316', '#17C964', '#a855f7', '#14b8a6', '#f43f5e',
];

interface LiveSimulationViewProps {
  progress: number;
  elapsedSeconds: number;
  simDuration: number;
  height?: string | number;
}

function LiveSimulationViewInner({ progress, height: heightOverride }: LiveSimulationViewProps) {
  const { model } = useModelStore();
  // Station panels mean nothing for a pure warehouse / distribution centre
  const hasStations = model.stations.length > 0;
  const warmupPeriod = useSimulationStore((s) => s.defaultOptions.warmupPeriod) ?? 0;
  const stationStates = useLiveSimulationStore((s) => s.stationStates);
  const bufferLevels = useLiveSimulationStore((s) => s.bufferLevels);
  const activeProducts = useLiveSimulationStore((s) => s.activeProducts);
  const currentTime = useLiveSimulationStore((s) => s.currentTime);
  const isReplaying = useLiveSimulationStore((s) => s.isReplaying);
  const stationProducts = useLiveSimulationStore((s) => s.stationProducts);
  const stationProcessedCounts = useLiveSimulationStore((s) => s.stationProcessedCounts);
  const batchQueueCounts = useLiveSimulationStore((s) => s.batchQueueCounts);
  const sourceGeneratedCounts = useLiveSimulationStore((s) => s.sourceGeneratedCounts);
  const sinkExitedCounts = useLiveSimulationStore((s) => s.sinkExitedCounts);
  const productTypes = useLiveSimulationStore((s) => s.productTypes);
  const stationUtilizations = useLiveSimulationStore((s) => s.stationUtilizations);
  const edgeFlowCounts = useLiveSimulationStore((s) => s.edgeFlowCounts);

  // P0 — Fullscreen
  const isFullscreen = useAppStore((s) => s.isAnimationFullscreen);
  const setFullscreen = useAppStore((s) => s.setAnimationFullscreen);
  const reactFlow = useReactFlow();

  // P0 — Escape key listener
  useEffect(() => {
    if (!isFullscreen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isFullscreen, setFullscreen]);

  // P0 — fitView after fullscreen toggle (skip mount — ReactFlow's own fitView handles that)
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    const t = setTimeout(() => reactFlow.fitView({ padding: 0.08, minZoom: 0.5, maxZoom: 2, duration: 300 }), 150);
    return () => clearTimeout(t);
  }, [isFullscreen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track product color assignments

  // Same palette and order as the 3D totes (utils/productColors)
  const modelProducts = useModelStore((st) => st.model.products);
  const getProductColor = useCallback((pt: string) => productColor(pt, modelProducts), [modelProducts]);

  // State filter — dim non-matching stations (shared via store for 3D view)
  const stateFilter = useLiveSimulationStore((s) => s.stateFilter);
  const setStateFilter = useLiveSimulationStore((s) => s.setStateFilter);

  // Count station states for summary
  const stateCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const state of Object.values(stationStates)) {
      counts[state] = (counts[state] || 0) + 1;
    }
    return counts;
  }, [stationStates]);

  // Build active edge set for highlighting
  const activeEdgeNodes = useMemo(() => {
    const active = new Set<string>();
    for (const [name, state] of Object.entries(stationStates)) {
      if (state === 'processing' || state === 'blocked') {
        active.add(name);
      }
    }
    for (const [name, info] of Object.entries(stationProducts)) {
      if (info) active.add(name);
    }
    for (const [name, bl] of Object.entries(bufferLevels)) {
      if (bl.level > 0) active.add(name);
    }
    return active;
  }, [stationStates, stationProducts, bufferLevels]);

  // P2 — Detect bottleneck stations: util > 95% AND upstream buffer full
  const bottleneckStationIds = useMemo(() => {
    const ids = new Set<string>();
    // Build station-id→name and name→id maps
    const stationIdToName = new Map<string, string>();
    for (const s of model.stations) stationIdToName.set(s.id, s.name);
    // Find stations with high utilization
    for (const s of model.stations) {
      const util = stationUtilizations[s.name] ?? 0;
      if (util < 0.95) continue;
      // Check if any upstream buffer is full
      for (const conn of model.connections) {
        if (conn.target !== s.id) continue;
        const srcBuf = bufferLevels[
          model.buffers.find(b => b.id === conn.source)?.name || ''
        ];
        if (srcBuf && srcBuf.capacity > 0 && srcBuf.level >= srcBuf.capacity) {
          ids.add(s.id);
          break;
        }
      }
      // Also flag if util > 98% regardless of buffer state
      if (util >= 0.98) ids.add(s.id);
    }
    return ids;
  }, [model, stationUtilizations, bufferLevels]);

  // Total sink exits — the true "Done" count matching KPIs
  const totalSinkExited = useMemo(() => {
    return Object.values(sinkExitedCounts).reduce((sum, c) => sum + c, 0);
  }, [sinkExitedCounts]);

  const nodes: Node[] = useMemo(() => {
    const stationNodes: Node[] = model.stations.map((station) => {
      const currentState = stationStates[station.name] || 'idle';
      const dimmed = stateFilter ? currentState !== stateFilter : false;
      return {
        id: station.id,
        type: station.id.startsWith('inspection') ? 'inspection' :
              station.id.startsWith('assembly') ? 'assembly' :
              station.id.startsWith('disassembly') ? 'disassembly' :
              station.id.startsWith('palletize') ? 'palletize' :
              station.id.startsWith('depalletize') ? 'depalletize' :
              'station',
        position: station.position,
        data: {
          name: station.name,
          liveState: currentState,
          currentProduct: stationProducts[station.name] || undefined,
          processedCount: stationProcessedCounts[station.name] || 0,
          simTime: currentTime,
          utilization: stationUtilizations[station.name] ?? 0,
          isBottleneck: bottleneckStationIds.has(station.id),
          batchSize: station.batchSize || 1,
          batchQueueCount: batchQueueCounts[station.name] || 0,
          dimmedByFilter: dimmed,
        },
        draggable: false,
        selectable: false,
        connectable: false,
        style: dimmed ? { opacity: 0.25, transition: 'opacity 0.3s' } : { transition: 'opacity 0.3s' },
      };
    });

    const bufferNodes: Node[] = model.buffers.map((buffer) => {
      // Try name first, then id (server may key by either)
      const live = bufferLevels[buffer.name] || bufferLevels[buffer.id];
      return {
        id: buffer.id,
        type: buffer.id.startsWith('matchbuffer') ? 'matchbuffer' : 'buffer',
        position: buffer.position,
        data: {
          name: buffer.name,
          liveLevel: live?.level ?? 0,
          liveCapacity: live?.capacity ?? buffer.capacity,
        },
        draggable: false,
        selectable: false,
        connectable: false,
      };
    });

    const extraNodes: Node[] = model.extraNodes.map((entry) => ({
      id: entry.id,
      type: entry.type,
      position: entry.position,
      data: {
        name: entry.data.name,
        nodeType: entry.type,
        completedCount: entry.type === 'sink' ? totalSinkExited : undefined,
        generatedCount: entry.type === 'source' ? (sourceGeneratedCounts[entry.data.name] || 0) : undefined,
        exitedCount: entry.type === 'sink' ? (sinkExitedCounts[entry.data.name] || 0) : undefined,
        simTime: currentTime,
      },
      draggable: false,
      selectable: false,
      connectable: false,
    }));

    return [...stationNodes, ...bufferNodes, ...extraNodes];
  }, [model, stationStates, bufferLevels, totalSinkExited, stationProducts, stationProcessedCounts, batchQueueCounts, sourceGeneratedCounts, sinkExitedCounts, currentTime, stationUtilizations, bottleneckStationIds, stateFilter]);

  // Build name→id map for edge highlighting
  const nameToIdMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of model.stations) map.set(s.name, s.id);
    for (const b of model.buffers) map.set(b.name, b.id);
    for (const e of model.extraNodes) map.set(e.data.name, e.id);
    return map;
  }, [model]);

  // #6 — Build buffer ID→capacity map for bottleneck detection
  const bufferIdCapMap = useMemo(() => {
    const map = new Map<string, { level: number; capacity: number }>();
    for (const b of model.buffers) {
      const live = bufferLevels[b.name];
      if (live) map.set(b.id, live);
    }
    return map;
  }, [model.buffers, bufferLevels]);

  // P2 — Compute node flow map: nodeId → throughput count
  // Combine edgeFlowCounts (from animation) with stationProcessedCounts + sourceGeneratedCounts (from diagnostics)
  const nodeFlowMap = useMemo(() => {
    const map = new Map<string, number>();
    // Station processed counts (from Python diagnostics)
    for (const [name, count] of Object.entries(stationProcessedCounts)) {
      const id = nameToIdMap.get(name);
      if (id && count > 0) map.set(id, count);
    }
    // Source generated counts
    for (const [name, count] of Object.entries(sourceGeneratedCounts)) {
      const id = nameToIdMap.get(name);
      if (id && count > 0) map.set(id, count);
    }
    // Sink exited counts
    for (const [name, count] of Object.entries(sinkExitedCounts)) {
      const id = nameToIdMap.get(name);
      if (id && count > 0) map.set(id, count);
    }
    return map;
  }, [stationProcessedCounts, sourceGeneratedCounts, sinkExitedCounts, nameToIdMap]);

  // P2 — Compute max flow count for normalization (prefer nodeFlowMap, fallback to edgeFlowCounts)
  const maxFlowCount = useMemo(() => {
    const nodeVals = Array.from(nodeFlowMap.values());
    const edgeVals = Object.values(edgeFlowCounts);
    const all = [...nodeVals, ...edgeVals];
    return all.length > 0 ? Math.max(...all, 1) : 1;
  }, [nodeFlowMap, edgeFlowCounts]);

  const edges: Edge[] = useMemo(() => {
    const activeNodeIds = new Set<string>();
    for (const name of activeEdgeNodes) {
      const id = nameToIdMap.get(name);
      if (id) activeNodeIds.add(id);
    }

    const processingNodeIds = new Set<string>();
    for (const [name, state] of Object.entries(stationStates)) {
      if (state === 'processing') {
        const id = nameToIdMap.get(name);
        if (id) processingNodeIds.add(id);
      }
    }

    return model.connections.map((conn) => {
      const isActive = activeNodeIds.has(conn.target) || activeNodeIds.has(conn.source);
      const isProcessing = processingNodeIds.has(conn.target) || processingNodeIds.has(conn.source);

      const tgtBuf = bufferIdCapMap.get(conn.target);
      const isBottleneck = tgtBuf && tgtBuf.capacity > 0 && tgtBuf.level >= tgtBuf.capacity;
      const srcBuf = bufferIdCapMap.get(conn.source);
      const srcBottleneck = srcBuf && srcBuf.capacity > 0 && srcBuf.level >= srcBuf.capacity;
      const anyBottleneck = isBottleneck || srcBottleneck;

      // Quiet edges: no glow filters, subtle color, thin lines
      let stroke: string;
      let stateWidth: number;
      let opacity: number;

      if (anyBottleneck) {
        stroke = '#f87171';
        stateWidth = 2.5;
        opacity = 0.8;
      } else if (isProcessing) {
        stroke = '#4ade80';
        stateWidth = 1.5;
        opacity = 0.5;
      } else if (isActive) {
        stroke = '#60a5fa';
        stateWidth = 1.5;
        opacity = 0.4;
      } else {
        stroke = '#475569';
        stateWidth = 1;
        opacity = 0.25;
      }

      // Flow-based width — range 1-4px, zero-flow edges get dashed stroke
      const flowKey = `${conn.source}->${conn.target}`;
      let flowCount = edgeFlowCounts[flowKey] || 0;
      if (flowCount === 0) {
        const srcFlow = nodeFlowMap.get(conn.source) || 0;
        const tgtFlow = nodeFlowMap.get(conn.target) || 0;
        flowCount = Math.max(srcFlow, tgtFlow);
      }
      const flowRatio = maxFlowCount > 0 ? flowCount / maxFlowCount : 0;
      const flowWidth = 1 + flowRatio * 3; // 1-4px
      const strokeWidth = Math.max(stateWidth, flowWidth);
      const hasFlow = flowCount > 0;

      return {
        id: conn.id,
        source: conn.source,
        target: conn.target,
        type: 'smoothstep',
        animated: false,
        style: {
          stroke,
          strokeWidth,
          opacity: hasFlow ? opacity : Math.min(opacity, 0.15),
          strokeDasharray: hasFlow ? undefined : '4 4',
          transition: 'stroke 0.6s, stroke-width 0.6s, opacity 0.6s',
        },
        pathOptions: { borderRadius: 12 },
      };
    });
  }, [model.connections, activeEdgeNodes, nameToIdMap, stationStates, bufferIdCapMap, edgeFlowCounts, maxFlowCount, nodeFlowMap]);

  // Register container element for frame capture
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    registerElement('live-simulation', containerRef.current);
    return () => registerElement('live-simulation', null);
  }, []);

  // Product type legend items
  const productLegend = useMemo(() => {
    const items: { name: string; color: string }[] = [];
    for (const pt of productTypes) {
      items.push({ name: pt, color: getProductColor(pt) });
    }
    return items;
  }, [productTypes, getProductColor]);

  // P4 — Zone node IDs map for zoom presets
  // P4 — Zone detection: only split on " - " or "_" delimiters (not every space)
  const zoneNodeIds = useMemo(() => {
    const map = new Map<string, string[]>();
    const allItems: { name: string; id: string }[] = [];
    for (const s of model.stations) allItems.push({ name: s.name, id: s.id });
    for (const b of model.buffers) allItems.push({ name: b.name, id: b.id });
    for (const e of model.extraNodes) allItems.push({ name: e.data.name, id: e.id });

    for (const item of allItems) {
      // Only detect zones from explicit delimiters: "Zone A - Station 1" or "ZoneA_Station1"
      let prefix: string | null = null;
      if (item.name.includes(' - ')) {
        prefix = item.name.split(' - ')[0].trim();
      } else if (item.name.includes('_') && item.name.indexOf('_') < 20) {
        prefix = item.name.split('_')[0].trim();
      }
      if (!prefix || prefix.length > 20) continue;
      if (!map.has(prefix)) map.set(prefix, []);
      map.get(prefix)!.push(item.id);
    }
    // Only keep zones with 2+ members
    for (const [k, v] of map) {
      if (v.length < 2) map.delete(k);
    }
    return map;
  }, [model]);



  // Throughput rate — excludes warmup period for stable reading
  // During warmup, pipelines are filling so exits are artificially inflated
  const effectiveTime = warmupPeriod > 0 ? Math.max(0, currentTime - warmupPeriod) : currentTime;
  // 0 means "not computable yet" (shown as —), not "nothing produced"
  const throughputRate = effectiveTime > 60 // wait at least 1 min of effective sim time
    ? (totalSinkExited / effectiveTime) * 3600
    : 0;

  // Issue 4+5 — Extract top bottleneck entry at component level (used by HUD + fly-to)
  // Only consider utilization keys that map to actual model stations (filters out orphaned/stale keys)
  // Falls back to lastResult KPI utilization when live data is empty (e.g. replay reset, post-sim)
  const lastResult = useSimulationStore((s) => s.lastResult);
  const topBnEntry = useMemo(() => {
    // Try live utilizations first
    const liveEntries = Object.entries(stationUtilizations)
      .filter(([name, u]) => u > 0 && nameToIdMap.has(name));
    if (liveEntries.length > 0) {
      return liveEntries.sort((a, b) => b[1] - a[1])[0] || null;
    }
    // Fallback to lastResult KPI utilization (station ID keys → need to map via name)
    if (lastResult?.kpis?.utilization?.byStation) {
      const byStation = lastResult.kpis.utilization.byStation;
      const entries: [string, number][] = [];
      for (const s of model.stations) {
        const u = byStation[s.id];
        if (u) {
          const util = (u.busy || 0) + (u.setup || 0) + (u.failed || 0);
          if (util > 0) entries.push([s.name, util]);
        }
      }
      return entries.sort((a, b) => b[1] - a[1])[0] || null;
    }
    return null;
  }, [stationUtilizations, nameToIdMap, lastResult, model.stations]);

  const topBnId = useMemo(() => {
    if (!topBnEntry) return null;
    return nameToIdMap.get(topBnEntry[0]) || null;
  }, [topBnEntry, nameToIdMap]);

  // P3 — Double-click to focus
  const handleNodeDoubleClick = useCallback((_event: React.MouseEvent, node: Node) => {
    reactFlow.fitView({ nodes: [node], padding: 0.5, minZoom: 0.5, maxZoom: 2, duration: 500 });
  }, [reactFlow]);

  // Issue 5 — B key shortcut to fly to bottleneck
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'b' || e.key === 'B') {
        if (topBnId) {
          reactFlow.fitView({ nodes: [{ id: topBnId }] as any, padding: 0.5, minZoom: 0.5, maxZoom: 2, duration: 500 });
          useLiveSimulationStore.getState().triggerFlyToBottleneck3D();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [topBnId, reactFlow]);

  // P5 — Track selected zone for visual feedback
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [zoneNavExpanded, setZoneNavExpanded] = useState(false);

  // Collapsible left panel state (state filters + products)
  const [leftPanelCollapsed, setLeftPanelCollapsed] = useState(true); // collapsed by default so the 3D line stays in view


  // P0 — Fullscreen toggle handler
  const toggleFullscreen = useCallback(() => {
    setFullscreen(!isFullscreen);
  }, [isFullscreen, setFullscreen]);

  const isPhone = useIsPhone();

  const lineWip = Math.max(
    activeProducts,
    Object.values(bufferLevels).reduce((sum, b) => sum + b.level, 0) +
      Object.values(stationStates).filter((st) => st === 'processing').length,
  );
  const flyToBusiest = useCallback(() => {
    if (!topBnId) return;
    reactFlow.fitView({ nodes: [{ id: topBnId }] as any, padding: 0.5, minZoom: 0.5, maxZoom: 2, duration: 500 });
    useLiveSimulationStore.getState().triggerFlyToBottleneck3D();
  }, [topBnId, reactFlow]);

  // 3D view mode toggle — default to 3D during replay
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(isReplaying ? '3d' : '2d');

  // The 2D view is mounted while hidden, so it can only be fitted once shown
  useEffect(() => {
    if (viewMode !== '2d') return;
    const id = setTimeout(() => reactFlow.fitView({ padding: 0.15, minZoom: 0.2, maxZoom: 1.5 }), 60);
    return () => clearTimeout(id);
  }, [viewMode, reactFlow]);

  // Auto-switch to 3D when replay starts and unpause
  useEffect(() => {
    if (isReplaying) {
      setViewMode('3d');
      // Small delay to let Factory3DView mount before unpausing
      const t = setTimeout(() => {
        useLiveSimulationStore.getState().setReplayPaused(false);
      }, 500);
      return () => clearTimeout(t);
    }
  }, [isReplaying]);

  return (
    <div
      ref={containerRef}
      className={`sim-hud-light relative border overflow-hidden${isPhone ? ' is-phone' : ''}`}
      style={{ height: heightOverride ?? (isFullscreen ? '100vh' : 560) }}
    >
      {hasStations && (
        <LiveFigures
          done={totalSinkExited}
          perHour={throughputRate}
          inLine={lineWip}
          failed={stateCounts.failed ?? 0}
          busiest={currentTime > 0 ? topBnEntry : null}
          onFlyTo={flyToBusiest}
        />
      )}
      {isReplaying && (
        <ReplayBar compact={isPhone} viewMode={viewMode} onToggleView={() => setViewMode(viewMode === '3d' ? '2d' : '3d')}
          isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
      )}

      {/* During batch simulation: max-speed indicator overlay */}
      {!isReplaying && progress < 1 && progress > 0 && (
        <div className="absolute top-10 left-1/2 -translate-x-1/2 z-20 bg-slate-800/95 backdrop-blur-sm rounded-lg border border-blue-500/50 shadow-xl px-4 py-2 text-center">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-[12px] font-bold text-blue-300 uppercase tracking-wider">{t('Computing at max speed')}</span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">3D replay will start automatically when done</span>
        </div>
      )}

      {/* 3D view — kept mounted (hidden via CSS) to prevent Three.js disposal bugs */}
      <div style={{ display: viewMode === '3d' ? 'contents' : 'none' }}>
        <Suspense fallback={<div className="flex items-center justify-center h-full text-slate-400">{t('Loading 3D view...')}</div>}>
          <Factory3DView />
        </Suspense>
      </div>

      {/* 2D view */}
      <div style={{ display: viewMode === '2d' ? 'contents' : 'none' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={liveNodeTypes}
          fitView
          fitViewOptions={{ padding: 0.12, minZoom: 0.3, maxZoom: 1.5 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          zoomOnPinch
          minZoom={0.3}
          maxZoom={4}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
          onNodeDoubleClick={handleNodeDoubleClick}
        >
          <Background color="#334155" gap={24} size={1} />

          <LiveAnimationOverlay />
          <MiniMap
            nodeColor={(node) => {
              if (node.type === 'source') return '#17C964';
              if (node.type === 'sink') return '#F31260';
              if (node.type === 'buffer' || node.type === 'matchbuffer') {
                const bl = (node.data as any);
                if (bl?.liveCapacity > 0 && bl?.liveLevel >= bl?.liveCapacity) return '#F31260';
                return '#F5A524';
              }
              const state = (node.data as any)?.liveState;
              if (state === 'processing') return '#17C964';
              if (state === 'blocked') return '#F31260';
              if (state === 'failed') return '#b91c1c';
              if (state === 'starved') return '#eab308';
              if (state === 'setup') return '#f97316';
              if (state === 'off_shift') return '#a855f7';
              return '#9ca3af';
            }}
            style={{ height: 110, width: 170, bottom: 58 }}
            maskColor="rgba(0,0,0,0.6)"
            pannable
            zoomable={false}
          />
        </ReactFlow>
      </div>

      {/* Collapsible left panel — Station States + Products */}
      <div
        className="absolute z-20 bg-slate-900/95 backdrop-blur-md rounded-xl border border-slate-600/50 shadow-2xl"
        style={{
          top: 52,
          left: 8,
          width: leftPanelCollapsed ? 28 : 180,
          transition: 'width 0.25s ease, padding 0.25s ease',
          overflow: 'hidden',
          display: hasStations && viewMode === '2d' && !isPhone ? undefined : 'none',
        }}
      >
        {/* Collapse/expand toggle on right edge */}
        <button
          onClick={() => setLeftPanelCollapsed(!leftPanelCollapsed)}
          className="absolute top-1/2 -translate-y-1/2 w-5 h-8 flex items-center justify-center rounded-l bg-slate-700/80 hover:bg-slate-600 text-slate-300 hover:text-white transition-colors z-30 border border-r-0 border-slate-500"
          style={{ right: -1 }}
          title={leftPanelCollapsed ? 'Expand panel' : 'Collapse panel'}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            {leftPanelCollapsed ? <path d="M9 5l7 7-7 7" /> : <path d="M15 19l-7-7 7-7" />}
          </svg>
        </button>

        {leftPanelCollapsed ? (
          <div className="flex flex-col items-center gap-2 py-3 px-1">
            <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
          </div>
        ) : (
          <div className="px-3 py-3">
            {/* Section: Station States */}
            <div className="mb-3">
              <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-2">{t('Station States')}</div>
              <div className="flex flex-wrap gap-1">
                <button
                  onClick={() => setStateFilter(null)}
                  className={`px-2 py-1 rounded-md text-[9px] font-bold transition-colors ${
                    !stateFilter ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                  }`}
                >
                  All
                </button>
                {STATE_LEGEND.map((item) => {
                  const count = stateCounts[item.key] || 0;
                  return (
                    <button
                      key={item.key}
                      onClick={() => setStateFilter(stateFilter === item.key ? null : item.key)}
                      className={`px-2 py-1 rounded-md text-[9px] font-medium transition-colors flex items-center gap-1 ${
                        stateFilter === item.key
                          ? 'text-white ring-1 ring-white/40'
                          : count === 0
                            ? 'text-slate-600 hover:text-slate-400 hover:bg-slate-700/40'
                            : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                      }`}
                      style={stateFilter === item.key ? { backgroundColor: item.color + '35' } : count === 0 ? { opacity: 0.45 } : {}}
                    >
                      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
                      <span>{item.label}</span>
                      <span className="text-[10px] font-bold text-slate-300 font-mono">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Divider */}
            <div className="border-t border-slate-700/50 mb-3" />

            {/* Section: Products */}
            {productLegend.length > 0 && (
              <div>
                <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-2">{t('Products')}</div>
                <div className="flex flex-col gap-1.5">
                  {productLegend.map((item) => (
                    <div key={item.name} className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 shadow-sm" style={{ backgroundColor: item.color, boxShadow: `0 0 6px ${item.color}50` }} />
                      <span className="text-[10px] text-slate-300 font-medium truncate">{item.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* P4 — Zone-level zoom presets (bottom-left, collapsible) */}
      {viewMode === '2d' && !isPhone && zoneNodeIds.size > 0 && (
        <div className="absolute bottom-20 left-3 flex flex-col space-y-1 z-10">
          {/* Toggle button — always visible */}
          <button
            onClick={() => setZoneNavExpanded(!zoneNavExpanded)}
            className="bg-slate-800/90 backdrop-blur-sm rounded-md border border-slate-600 shadow-lg p-1.5 hover:bg-slate-700 transition-colors self-start"
            title={zoneNavExpanded ? 'Collapse zones' : 'Show zones'}
          >
            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              {zoneNavExpanded ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
              )}
            </svg>
          </button>
          {/* Zone buttons — shown when expanded */}
          {zoneNavExpanded && (
            <>
              <button
                onClick={() => { setSelectedZone(null); reactFlow.fitView({ padding: 0.08, minZoom: 0.5, maxZoom: 2, duration: 500 }); }}
                className={`backdrop-blur-sm rounded-md border shadow-lg px-2.5 py-1 text-[10px] font-bold transition-all duration-200 ${
                  selectedZone === null
                    ? 'bg-blue-600/90 border-blue-400 text-white'
                    : 'bg-slate-800/90 border-slate-600 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }`}
              >
                Fit All
              </button>
              {Array.from(zoneNodeIds.entries()).map(([prefix, ids], i) => {
                const isSelected = selectedZone === prefix;
                const zoneColor = ZONE_BTN_COLORS[i % ZONE_BTN_COLORS.length];
                return (
                  <button
                    key={prefix}
                    onClick={() => {
                      setSelectedZone(prefix);
                      const zoneNodes = ids.map(id => ({ id }));
                      reactFlow.fitView({ nodes: zoneNodes as any, padding: 0.3, minZoom: 0.5, maxZoom: 2, duration: 500 });
                    }}
                    className={`backdrop-blur-sm rounded-md border shadow-lg px-2.5 py-1 text-[10px] font-medium transition-all duration-200 flex items-center space-x-1.5 ${
                      isSelected
                        ? 'text-white border-opacity-80'
                        : 'bg-slate-800/90 border-slate-600 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                    }`}
                    style={isSelected ? {
                      backgroundColor: `${zoneColor}30`,
                      borderColor: zoneColor,
                      boxShadow: `0 0 8px ${zoneColor}40`,
                    } : {}}
                  >
                    <span
                      className="w-1.5 h-3.5 rounded-full flex-shrink-0 transition-all duration-200"
                      style={{
                        backgroundColor: zoneColor,
                        opacity: isSelected ? 1 : 0.5,
                        boxShadow: isSelected ? `0 0 4px ${zoneColor}` : 'none',
                      }}
                    />
                    <span style={isSelected ? { color: zoneColor, fontWeight: 700 } : {}}>{prefix}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}


export function LiveSimulationView(props: LiveSimulationViewProps) {
  return (
    <ReactFlowProvider>
      <LiveSimulationViewInner {...props} />
    </ReactFlowProvider>
  );
}
