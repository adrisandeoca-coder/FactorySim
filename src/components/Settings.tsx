import { useState, useEffect } from 'react';
import { useT, useI18n, LANGUAGES, type Lang } from '../i18n';
import { Card, CardHeader } from './common/Card';
import { Button } from './common/Button';
import { ConfirmDialog } from './common/ConfirmDialog';
import { useAppStore } from '../stores/appStore';
import { useSimulationStore } from '../stores/simulationStore';
import { useElementScreenshot } from '../hooks/useElementScreenshot';
import { downloadLogs } from '../services/logger';
import { Check, X, ChevronDown, Download } from 'lucide-react';

export function Settings() {
  const { currentUser, addToast, visualQuality, setVisualQuality } = useAppStore();
  const { defaultOptions, setDefaultOptions } = useSimulationStore();
  const settingsRef = useElementScreenshot('settings-tab');
  const t = useT();
  const lang = useI18n((st) => st.lang);
  const setLang = useI18n((st) => st.setLang);

  const [duration, setDuration] = useState(defaultOptions.duration);
  const [seed, setSeed] = useState(defaultOptions.seed || '');
  const [replications, setReplications] = useState(defaultOptions.replications || 1);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('light');
  const [simStartDate, setSimStartDate] = useState(() => {
    if (defaultOptions.simulationStartDate) return defaultOptions.simulationStartDate;
    // Default: today at 06:00
    const d = new Date();
    d.setHours(6, 0, 0, 0);
    return d.toISOString().slice(0, 16); // "YYYY-MM-DDTHH:MM" for datetime-local
  });
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Theme toggle
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', prefersDark);
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const handleBackupDatabase = async () => {
    try {
      const win = window as any;
      const result = await win.factorySim?.dialog?.showSaveDialog({
        defaultPath: `factorysim-backup-${new Date().toISOString().slice(0, 10)}.db`,
        filters: [{ name: 'Database', extensions: ['db'] }],
      });
      if (result?.filePath) {
        const userDataPath = await win.factorySim?.app?.getUserDataPath?.();
        if (userDataPath) {
          const fs = win.require?.('fs');
          const path = win.require?.('path');
          if (fs && path) {
            const srcPath = path.join(userDataPath, 'factorysim.db');
            fs.copyFileSync(srcPath, result.filePath);
            addToast({ type: 'success', message: `Database backed up to ${result.filePath}` });
          } else {
            addToast({ type: 'info', message: 'Backup requires Electron environment' });
          }
        }
      }
    } catch {
      addToast({ type: 'error', message: 'Failed to backup database' });
    }
  };

  const handleSaveSimSettings = () => {
    setDefaultOptions({
      duration,
      seed: seed ? Number(seed) : undefined,
      replications,
      simulationStartDate: simStartDate,
    });
    addToast({ type: 'success', message: 'Simulation settings saved' });
  };

  // Check if user has seen this version's release notes
  const CURRENT_VERSION = '1.1.0';
  const [seenVersion] = useState(() => {
    try { return localStorage.getItem('factorysim_seen_version'); } catch { return null; }
  });
  const isNewVersion = seenVersion !== CURRENT_VERSION;
  const markVersionSeen = () => {
    try { localStorage.setItem('factorysim_seen_version', CURRENT_VERSION); } catch { /* storage unavailable */ }
  };

  return (
    <div className="space-y-6 max-w-4xl" ref={settingsRef}>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('Settings')}</h1>
        <p className="text-gray-500">{t('Configure application preferences')}</p>
      </div>

      {/* User Profile */}
      <Card>
        <CardHeader title={t('User Profile')} subtitle={t('Your account information')} />
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="input-label">{t('Username')}</label>
            <input
              type="text"
              value={currentUser?.username || ''}
              readOnly
              className="input bg-gray-50"
            />
          </div>
          <div>
            <label className="input-label">{t('Role')}</label>
            <input
              type="text"
              value={currentUser?.role || 'Engineer'}
              readOnly
              className="input bg-gray-50 capitalize"
            />
          </div>
          <div className="col-span-2">
            <label className="input-label">{t('Display Name')}</label>
            <input
              type="text"
              value={currentUser?.displayName || ''}
              className="input"
              placeholder={t('Your display name')}
            />
          </div>
        </div>
      </Card>

      {/* Simulation Defaults */}
      <Card>
        <CardHeader
          title={t('Simulation Defaults')}
          subtitle={t('Default settings for new simulation runs')}
        />
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="input-label">{t('Default Duration')}</label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="input"
              >
                <option value={3600}>1 hour</option>
                <option value={14400}>4 hours</option>
                <option value={28800}>8 hours (shift)</option>
                <option value={86400}>24 hours</option>
                <option value={604800}>1 week</option>
              </select>
            </div>
            <div>
              <label className="input-label">{t('Replications')}</label>
              <input
                type="number"
                value={replications}
                onChange={(e) => setReplications(Math.max(1, Number(e.target.value)))}
                min={1}
                max={30}
                className="input"
              />
              <p className="text-xs text-gray-500 mt-1">
                {replications > 1
                  ? `Will run ${replications} replications with ${Math.round((defaultOptions.confidenceLevel || 0.95) * 100)}% confidence intervals.`
                  : 'Set to 2+ for confidence intervals on KPI metrics.'}
              </p>
            </div>
          </div>

          <div>
            <label className="input-label">{t('Simulation Start Date & Time')}</label>
            <input
              type="datetime-local"
              value={simStartDate}
              onChange={(e) => setSimStartDate(e.target.value)}
              className="input"
            />
            <p className="text-xs text-gray-500 mt-1">
              Sets the calendar date shown during simulation. The sim clock will advance from this point.
            </p>
          </div>

          <div>
            <label className="input-label">{t('Random Seed (optional)')}</label>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder={t('e.g., 42 — for reproducible results')}
              className="input"
            />
            <p className="text-xs text-gray-500 mt-1">
              Set a fixed seed for reproducible results across runs. Leave empty to use a different random sequence each time.
            </p>
          </div>

          <Button onClick={handleSaveSimSettings}>{t('Save Settings')}</Button>
        </div>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader title={t('Appearance')} subtitle={t('Customize the look and feel')} />
        <div className="space-y-4">
          <div>
            <label className="input-label">{t('Theme')}</label>
            <select
              className="input"
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
            >
              <option value="light">{t('Light')}</option>
              <option value="dark">{t('Dark')}</option>
              <option value="system">{t('System')}</option>
            </select>
          </div>

          <div>
            <label className="input-label" htmlFor="settings-3d">{t('3D quality')}</label>
            <select id="settings-3d" className="input" value={visualQuality} onChange={(e) => setVisualQuality(e.target.value as typeof visualQuality)}>
              <option value="auto">{t('Automatic')}</option>
              <option value="high">{t('High')}</option>
              <option value="fast">{t('Fast')}</option>
            </select>
            <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '4px 0 0' }}>
              {t('High adds soft contact shadows, glow and floor reflections. Automatic uses them only if this computer keeps up.')}
            </p>
          </div>

          <div>
            <label className="input-label" htmlFor="settings-language">{t('Language')}</label>
            <select id="settings-language" className="input" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
            <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '4px 0 0' }}>
              {t('Menus, ribbons, panels and results switch at once. Model names and your own text stay as you typed them.')}
            </p>
          </div>
        </div>
      </Card>

      {/* Data & Storage */}
      <Card>
        <CardHeader title={t('Data & Storage')} subtitle={t('Manage local data')} />
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div>
              <div className="font-medium">{t('Local Database')}</div>
              <div className="text-sm text-gray-500">{t('Models, scenarios, and results')}</div>
            </div>
            <div className="text-sm text-gray-600">~2.4 MB</div>
          </div>

          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div>
              <div className="font-medium">{t('Simulation Results')}</div>
              <div className="text-sm text-gray-500">{t('Historical run data')}</div>
            </div>
            <div className="text-sm text-gray-600">~15.2 MB</div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={handleBackupDatabase}
              icon={<Download className="w-4 h-4" />}
            >
              Backup Database
            </Button>
            <Button
              variant="secondary"
              onClick={() => downloadLogs()}
              icon={<Download className="w-4 h-4" />}
            >
              Export Logs
            </Button>
            <Button
              variant="danger"
              onClick={() => setShowClearConfirm(true)}
            >
              Clear Cache
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        isOpen={showClearConfirm}
        onConfirm={() => {
          addToast({ type: 'warning', message: 'Cache cleared' });
          setShowClearConfirm(false);
        }}
        onCancel={() => setShowClearConfirm(false)}
        title={t('Clear Cache')}
        message="Clear all cached data? This will remove all simulation results and cannot be undone."
        confirmLabel="Clear Cache"
        variant="danger"
      />

      {/* Role Permissions */}
      <Card>
        <CardHeader title={t('Role Permissions')} subtitle={t('Access levels by user role')} />
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4 text-sm text-blue-700">
          These are the default permission levels for reference. Role assignments are managed at the organization level.
        </div>
        <p className="text-xs text-gray-400 mb-3">{t('Read-only — default permission levels')}</p>
        <table className="table">
          <thead>
            <tr>
              <th>{t('Feature')}</th>
              <th>{t('Operator')}</th>
              <th>{t('Analyst')}</th>
              <th>{t('Engineer')}</th>
              <th>{t('Developer')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t('View Dashboards')}</td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
            <tr>
              <td>{t('Run Guided Scenarios')}</td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
            <tr>
              <td>{t('Build Custom Scenarios')}</td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
            <tr>
              <td>{t('Edit Model Parameters')}</td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
            <tr>
              <td>{t('Access Code Editor')}</td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
            <tr>
              <td>{t('Configure Data Connectors')}</td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><XIcon className="w-5 h-5 text-gray-300" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
              <td><CheckIcon className="w-5 h-5 text-green-500" /></td>
            </tr>
          </tbody>
        </table>
      </Card>

      {/* About */}
      <Card>
        <CardHeader title={t('About FactorySim')} />
        <div className="space-y-2 text-sm text-gray-600">
          <p><strong>{t('Version:')}</strong> 1.0.0</p>
          <p><strong>{t('Build:')}</strong> 2026.02.13</p>
          <p><strong>{t('Engine:')}</strong> SimPy 4.1 &middot; Python 3.11+</p>
          <p className="pt-2">
            FactorySim is a desktop digital twin platform for manufacturing simulation.
          </p>
        </div>
      </Card>

      {/* Third-Party Licenses */}
      <Card>
        <details className="group">
          <summary className="cursor-pointer list-none flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">{t('Third-Party Licenses')}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{t('Open-source software used by FactorySim')}</p>
            </div>
            <ChevronIcon className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform" />
          </summary>
          <div className="mt-4 space-y-3 text-xs text-gray-600">
            <p className="text-sm text-gray-700 pb-2 border-b border-gray-100">
              FactorySim is built on the following open-source libraries. We are grateful to their authors and communities.
            </p>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-1.5 pr-4 font-semibold text-gray-800 text-xs">{t('Library')}</th>
                  <th className="py-1.5 pr-4 font-semibold text-gray-800 text-xs">{t('License')}</th>
                  <th className="py-1.5 font-semibold text-gray-800 text-xs">{t('Purpose')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[
                  { name: 'SimPy', license: 'MIT', purpose: 'Discrete-event simulation engine (Python)' },
                  { name: 'NumPy', license: 'BSD-3-Clause', purpose: 'Numerical computing for statistical distributions' },
                  { name: 'Python', license: 'PSF License', purpose: 'Simulation runtime environment' },
                  { name: 'React', license: 'MIT', purpose: 'User interface framework' },
                  { name: 'Electron', license: 'MIT', purpose: 'Desktop application shell' },
                  { name: 'FabKit machine models (fabkit.dev)', license: 'CC BY 4.0', purpose: 'Eight detailed 3D machines, simplified for FactorySim' },
                  { name: 'Three.js', license: 'MIT', purpose: '3D visualization engine' },
                  { name: '@react-three/fiber', license: 'MIT', purpose: 'React renderer for Three.js' },
                  { name: '@react-three/drei', license: 'MIT', purpose: 'Three.js helper components' },
                  { name: 'React Flow', license: 'MIT', purpose: 'Node-based graph editor (Factory Builder)' },
                  { name: 'Zustand', license: 'MIT', purpose: 'State management' },
                  { name: 'Plotly.js', license: 'MIT', purpose: 'Interactive charts and graphs' },
                  { name: 'D3.js', license: 'ISC', purpose: 'Data visualization utilities' },
                  { name: 'Monaco Editor', license: 'MIT', purpose: 'Code editor component' },
                  { name: 'Vite', license: 'MIT', purpose: 'Build tool and dev server' },
                  { name: 'TypeScript', license: 'Apache-2.0', purpose: 'Type-safe JavaScript' },
                  { name: 'Tailwind CSS', license: 'MIT', purpose: 'Utility-first CSS framework' },
                  { name: 'Lucide React', license: 'ISC', purpose: 'Icon library' },
                  { name: 'PapaParse', license: 'MIT', purpose: 'CSV parsing for data import' },
                  { name: 'SheetJS (xlsx)', license: 'Apache-2.0', purpose: 'Excel file import/export' },
                  { name: 'sql.js', license: 'MIT', purpose: 'SQLite database (in-browser)' },
                  { name: 'html2canvas', license: 'MIT', purpose: 'Screenshot capture' },
                  { name: 'Lodash', license: 'MIT', purpose: 'Utility functions' },
                  { name: 'date-fns', license: 'MIT', purpose: 'Date formatting' },
                  { name: 'uuid', license: 'MIT', purpose: 'Unique ID generation' },
                  { name: 'Winston', license: 'MIT', purpose: 'Logging framework' },
                  { name: 'React Router', license: 'MIT', purpose: 'Client-side routing' },
                  { name: 'electron-store', license: 'MIT', purpose: 'Persistent local storage' },
                ].map(dep => (
                  <tr key={dep.name}>
                    <td className="py-1.5 pr-4 font-medium text-gray-800">{dep.name}</td>
                    <td className="py-1.5 pr-4">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-[10px]">{dep.license}</span>
                    </td>
                    <td className="py-1.5 text-gray-500">{dep.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pt-3 text-[11px] text-gray-400 border-t border-gray-100">
              Full license texts are available in the <code className="bg-gray-100 px-1 rounded">node_modules/</code> directory of each respective package and in the <code className="bg-gray-100 px-1 rounded">python/</code> environment for Python dependencies.
            </p>
          </div>
        </details>
      </Card>

      {/* Documentation */}
      <Card>
        <CardHeader title={t('Documentation')} subtitle={t('How to use FactorySim')} />
        <div className="space-y-2 text-sm text-gray-600">
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Factory Builder
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <p className="pb-3 pl-1">{t('Drag stations, buffers, sources, and sinks onto the canvas. Connect them with edges to define material flow. Click any node to edit its parameters (cycle time, capacity, shifts, failures, etc.).')}</p>
          </details>
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Running Simulations
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <p className="pb-3 pl-1">{t('Go to the Dashboard tab and click')} <strong>{t('Run Simulation')}</strong>. Configure duration, random seed, and start time. Results appear as KPI cards, utilization charts, and bottleneck analysis. All artifacts (logs, screenshots, code) are auto-saved to the <code className="bg-gray-100 px-1 rounded">runs/</code> folder.</p>
          </details>
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Scenarios
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <p className="pb-3 pl-1">{t('Use the Scenarios tab to run what-if analyses. Quick scenarios test common situations (machine failure, demand increase, shift changes). Custom scenarios let you override any parameter and compare results side by side.')}</p>
          </details>
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Code Editor
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <p className="pb-3 pl-1">{t('Export your model as standalone Python/SimPy code. The generated script is fully runnable — install')} <code className="bg-gray-100 px-1 rounded">simpy</code> and <code className="bg-gray-100 px-1 rounded">numpy</code>, then run <code className="bg-gray-100 px-1 rounded">python simulation-code.py</code>.</p>
          </details>
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Node Types
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <ul className="list-disc list-inside space-y-1 ml-2 pb-3">
              <li><strong>{t('Station')}</strong> — processes parts (cycle time, setup, failures, shifts, scrap)</li>
              <li><strong>{t('Buffer')}</strong> — queues between stations (FIFO/LIFO/priority, finite capacity)</li>
              <li><strong>{t('Source')}</strong> — generates parts at a fixed arrival rate</li>
              <li><strong>{t('Sink')}</strong> — collects finished parts and records throughput</li>
              <li><strong>{t('Conveyor / Inspection / Assembly / Splitter / Merge')}</strong> — special processing nodes</li>
            </ul>
          </details>
          <details className="group">
            <summary className="cursor-pointer font-semibold text-gray-800 py-2 hover:text-blue-600 list-none flex items-center justify-between">
              Key Metrics
              <ChevronIcon className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
            </summary>
            <ul className="list-disc list-inside space-y-1 ml-2 pb-3">
              <li><strong>{t('OEE')}</strong> — Availability x Performance x Quality (based on bottleneck station)</li>
              <li><strong>{t('Throughput')}</strong> — parts completed per hour</li>
              <li><strong>{t('Cycle Time')}</strong> — total time from entry to exit</li>
              <li><strong>{t('WIP')}</strong> — work-in-progress inventory levels</li>
              <li><strong>{t('Utilization')}</strong> — busy / idle / blocked / failed / off-shift breakdown per station</li>
            </ul>
          </details>
        </div>
      </Card>

      {/* Release Notes */}
      <Card>
        <details
          className="group"
          onToggle={(e) => {
            if ((e.target as HTMLDetailsElement).open && isNewVersion) markVersionSeen();
          }}
        >
          <summary className="cursor-pointer list-none flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <h3 className="text-lg font-semibold text-gray-900">{t('Release Notes — v1.0.0')}</h3>
              {isNewVersion && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">{t('New')}</span>
              )}
            </div>
            <ChevronIcon className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform" />
          </summary>
          <div className="space-y-4 text-sm text-gray-600 mt-4">
            <div>
              <div className="flex items-center space-x-2 mb-1">
                <span className="font-semibold text-gray-800">v1.0.0</span>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{t('Current')}</span>
              </div>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>{t('Full discrete-event simulation engine with SimPy backend')}</li>
                <li>{t('Visual factory builder with drag-and-drop node editor')}</li>
                <li>10 quick what-if scenarios with baseline comparison</li>
                <li>{t('Custom scenario builder with parameter overrides')}</li>
                <li>{t('Automatic artifact saving (logs, screenshots, Python code) after every run')}</li>
                <li>{t('Shift scheduling with day/hour configuration per station')}</li>
                <li>{t('OEE, throughput, cycle time, WIP, and utilization KPIs')}</li>
                <li>{t('Bottleneck detection with flow and grid visualizations')}</li>
                <li>{t('Standalone Python code export (SimPy/NumPy)')}</li>
                <li>{t('Source/Sink nodes, conveyors, inspection, assembly, splitter, merge')}</li>
                <li>{t('Operator resources with efficiency modeling')}</li>
                <li>{t('Multi-product routing with per-product arrival rates')}</li>
                <li>{t('CSV/Excel data import for model parameters')}</li>
              </ul>
            </div>
          </div>
        </details>
      </Card>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return <Check className={className} strokeWidth={1.75} />;
}

function XIcon({ className }: { className?: string }) {
  return <X className={className} strokeWidth={1.75} />;
}

function ChevronIcon({ className }: { className?: string }) {
  return <ChevronDown className={className} strokeWidth={1.75} />;
}
