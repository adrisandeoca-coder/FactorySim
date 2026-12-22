# Changelog

All notable changes to FactorySim will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-10-26

### Added
- **Simple mode** (on by default, switch in the sidebar) — a guided *Build → Run → Compare* workflow for production engineers. Expert tools (code editor, plugins, hierarchy, experiments, parameter sweep, data sync, orders, 3D world) move under a collapsible "Advanced tools" section; nothing is removed.
- **Plain-language results summary** — "Your line produced 408 parts in 8 hours — about 51 per hour", the bottleneck station and what to try, with a link straight to that station in the builder.
- **Essential-elements palette** in Simple mode: Source, Station, Buffer, Conveyor, Inspection, Assembly, Operator, Sink (one click each).
- **Guided empty dashboard** that tells a new user what to do next.
- **Engine verification suite** (`python/tests/test_verification.py`) against exact queueing results: M/M/1 time in system, two-station blocking throughput (B+2)/(B+3), seed reproducibility. See `VERIFICATION.md`.
- **`arrivals_throttled` warning** when arrivals are held back by a full first buffer (previously silent lost demand).
- **Self-contained Windows Python** bundled in the installer (`scripts/prepare-python-runtime.py`) — end users no longer need Python installed.
- **Self-contained Python on macOS and Linux too** — the Mac (Apple Silicon) and Linux installers now bundle a relocatable CPython (python-build-standalone) with the same pinned packages, so no installer needs Python on the user's computer.
- **Installer smoke test** (`scripts/smoke-test-runtime.py`) — starts the bundled engine exactly as the app does and runs the Simple Flow Line template; the Release workflow runs it on every installer before publishing.
- **3D animation checked on all 31 examples** — every example was run while measuring where objects touch.
  - Parts follow the conveyor they really used (they always took the first one) and queue behind each other instead of sliding through each other.
  - Parts now also move through palletizers, assemblies, inspections, splitters, merges and conveyors; the replay used to drop those events.
  - Conveyors go around machines and other conveyors, and share their last stretch where they join.
  - Forklifts, AGVs and people drive around the machines and back again instead of straight through them. Warehouse trucks have their own parking and dock places.
  - Large machines keep their distance, welders work through an opening in the screen, and the floor reaches past the longest lines.
- **Share link** — turns any model into a link that opens in a browser. The whole model is inside the link, so nothing is uploaded. Links are checked when opened, and node scripts are left out.
- **Examples on Run & Results** — all ready-made lines open from the ribbon, and on phones from the top bar (phones could only see the Flow Line). `?example=u-cell` links straight to one.
- **The browser app remembers your model** — a refresh or a later visit carries on where you stopped, and opening someone's link first saves your own edited model under File, Open.
- **Website** — opens five examples directly, and the *Download Free* button in the menu is readable again.
- **Fixed: notices** — two notices at once covered each other, and on phones they covered the Run button.
- **Fixed: old results after an edit** — running again after changing arrivals, operators, warehouses, products or the start time could show the previous result as *cached*. Every setting now counts, and results clear when any of them changes.
- **Detailed machines** — milling, turning, press, washer, oven, grinding, packaging and inspection stations use light versions of [FabKit](https://fabkit.dev) machines (CC BY 4.0). Their spindles, rams and tables move while the station works. Each loads only when a model uses it.
- **Machines match station names** — a *Grinder* is a grinding machine, a *Rinser* a washer, a *Reflow Oven* an oven, and *Pick & Place* a robot. Buffers named after a process are no longer drawn as machines, and a line that ends in a *Warehouse* no longer gets a building on top of it.
- **New 3D look and motion** — the camera fits any line to any screen, glides in, and sways gently during a replay (off with *reduce motion*, or once you move the view). Warmer light, sharper shadows, crisp names that no longer overlap, and a floor ring marks the bottleneck instead of tinting the machine red. Slow devices draw fewer pixels.
- **One replay player** on computer and phone — a timeline you can drag, play, restart, speed, 2D/3D and fullscreen, with live figures above the line. It replaces four overlapping panels.
- **Replay fixes** — Restart no longer jumps back to the old position, Pause freezes parts and people too, a finished replay can be played again, and warehouse models start their replay by themselves. In 2D the view fits the window and the moving parts follow the line.
- **Faster first load in the browser** — the code needed up front is about a ninth of its former size. Other tabs, the flow chart and the Excel/PowerPoint exporters load when first used; a short notice replaces the blank page. The browser build no longer takes the run-folder screenshots only the desktop app can save (so it has no Timelapse export).
- **Run progress on desktop** — progress updates were dropped because the app and the engine used different run IDs. They now share one, and live events are no longer streamed one by one, which flooded the window on long runs.
- **Honest engine status** — the browser status bar shows *Engine starting…* until the engine is really ready.
- **Release tags** — the Release workflow also builds for tags without a leading `v` (a release tagged `1.3` had no installers).
- **Phone-friendly** — on screens under 768 px the app shows a slim top bar and the Run & Results page only: the line in 3D framed to fit the screen, a thumb-reach Run bar (run length, Run, Replay 3D), a simple play/pause strip over the 3D replay and results stacked below. The 3D camera now frames the whole line for any screen shape. Desktop layout is unchanged.
- **Run it in the browser** — `npm run build:web` builds the full UI with the SimPy engine running in the page (Pyodide in a web worker, `src/web/`); GitHub Pages publishes it at `/FactorySim/app/`, opening on the Flow Line in 3D. The landing page leads with *Try It in Your Browser*.
- **3D first** — the builder opens in the 3D view, the Run page shows the line in 3D before you run it, and every run now plays back in 3D with the final results beside it (it used to start only in expert mode). The station-states panel starts collapsed so it does not cover the line.
- **Clear startup error** — if the engine cannot start, the app says why (missing interpreter or package) and how to fix it, immediately instead of after a 30-second timeout.

### Fixed
- **Release workflow published only the Windows installer** — macOS builds failed on a missing `icon.icns`, and the Windows installer built in CI had no bundled Python. All three installers are now built, tested and published from a version tag; pull requests that touch packaging build and test them without publishing.
- **macOS app reported as "damaged"** on Apple Silicon when unsigned — it is now ad-hoc signed, so the normal right-click → Open prompt applies.
- **Multi-replication results were inflated**: in-flight products of replication *k* were counted as completions of replication *k+1*. Replications are now also reproducible run-to-run.
- **Throughput and cycle time counted parts created after warm-up instead of parts leaving after warm-up**, undercounting throughput in congested lines.
- **Long runs hung** (O(n²) cycle-time statistics); a 100,000 s run went from >10 min to ~17 s.
- **Replication seeds overlapped** between adjacent seeds; `seed = 0` silently became 42.
- **Throughput card always showed "+12%"** (hard-coded value).
- Bottleneck panel captions contradicted their own thresholds.
- OEE, throughput and waterfall charts overflowed their cards; unreadable loss labels; "−-0.0%" labels.
- Builder toolbar wrapped into four rows; dashboard header controls wrapped and clipped.
- `npm run build` failed on 8 TypeScript errors; one frontend test suite never ran (circular import between logger and app store).
- Installer shipped the developer's Python venv (worked only on PCs with the same Python at the same path), twice; installer size 319 MB → 196 MB.

### Changed
- Bundled IBM Plex fonts locally (no Google Fonts request; works offline).
- One colour palette across tokens and Tailwind classes; readable sidebar contrast.
- Five export buttons merged into one Export menu; run settings grouped.
- Packaging config consolidated into `electron-builder.yml`; Windows installer builds from any OS.

## [1.1.0] - 2026-03-06

### Added
- **Parameter Sweep / Sensitivity Analysis** — define parameter ranges on any station, buffer, or source property and batch-run simulations across the grid. Supports one-at-a-time (OAT) and full grid modes. Visualize results with tornado charts, line charts, heatmaps, and data tables.
- **Plugin API for Custom Logic** — extend the simulation engine with Python plugins that hook into lifecycle events (`pre_run`, `post_run`, `on_event`, `custom_kpi`). Plugin manager UI for discovery, enable/disable, and log viewing. Example plugin included.
- **Expanded Documentation** — comprehensive `docs/` folder covering getting started, simulation engine internals, parameter sweep guide, plugin development guide, architecture overview, and FAQ.
- **GitHub Actions Release Workflow** — automated CI/CD pipeline for building and publishing Windows (.exe), macOS (.dmg), and Linux (.AppImage/.deb) installers on tag push.
- **Enhanced Issue Templates** — added model info section to bug report template.

## [1.0.0] - 2026-03-03

### Added
- **Visual Factory Builder** — drag-and-drop interface with stations, buffers, sources, sinks, and connections
- **SimPy Simulation Engine** — discrete event simulation with configurable cycle times, distributions, batch processing, shift schedules, and failure modes
- **Predictive Dashboards** — OEE breakdown, throughput tracking, bottleneck heatmap, utilization charts, WIP trends, and quality/scrap analysis
- **Live Simulation View** — real-time animated factory floor with station states, buffer levels, and product flow visualization
- **What-If Scenarios** — 10 pre-built quick scenarios (machine failure, demand increase, add shift, reduce batch, quality drop, slower cycle, bigger buffers, supply disruption, preventive maintenance, speed boost) plus custom scenario builder with parameter overrides
- **Scenario Comparison** — side-by-side KPI comparison with radar charts and delta analysis
- **Order Management** — production order tracking with auto-generation, priority scheduling, due date predictions, and WIP order support
- **Product Types & Routing** — multi-product support with per-product cycle times and custom routing paths
- **Resource/Operator Modeling** — shared operators with capacity constraints and utilization tracking
- **Extra Nodes** — source, sink, and depalletizer nodes for complex material flow
- **Python Code Export** — full SimPy model code generation with Monaco editor
- **Data Sync** — Excel/CSV import and export with template generation
- **Run Artifacts** — automatic saving of model snapshots, screenshots, KPI summaries, and event logs per simulation run
- **Settings** — configurable simulation duration, warm-up period, random seed, and trace mode
- **Colorblind-accessible utilization chart** with distinct SVG patterns per category
- **Context-aware quick scenarios** — scenarios sorted by relevance to current model
- **Near-full buffer indicators** — amber badge at 90%+ capacity across all zoom levels
- **Warm-up period annotation** on the simulation progress bar
- **Model diff view** in code editor — structural comparison against last run
- **Relative timestamps** in data sync connector display
