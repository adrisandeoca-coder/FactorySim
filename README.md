# FactorySim

**Desktop Digital Twin for Manufacturing**

A SimPy-based discrete event simulation platform that stays synchronized with your real factory floor.

[![Latest release](https://img.shields.io/github/v/release/adrisandeoca-coder/FactorySim?label=download)](https://github.com/adrisandeoca-coder/FactorySim/releases/latest)
[![CI](https://github.com/adrisandeoca-coder/FactorySim/actions/workflows/ci.yml/badge.svg)](https://github.com/adrisandeoca-coder/FactorySim/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
[![Website](https://img.shields.io/badge/website-factorysim-informational)](https://adrisandeoca-coder.github.io/FactorySim/)

**[▶ Try it in your browser](https://adrisandeoca-coder.github.io/FactorySim/app/)** · **[⬇ Download the installer](https://github.com/adrisandeoca-coder/FactorySim/releases/latest)** · **[Website](https://adrisandeoca-coder.github.io/FactorySim/)** · **[Getting started](docs/getting-started.md)**

<p align="center">
  <img src="docs/screenshots/1-dashboard.png" alt="Dashboard — OEE, throughput, and bottleneck analysis" width="800"/>
</p>

## Try it in your browser

**[adrisandeoca-coder.github.io/FactorySim/app](https://adrisandeoca-coder.github.io/FactorySim/app/)** opens the Flow Line in 3D. Press **Run simulation** and the same SimPy engine runs inside the page (via [Pyodide](https://pyodide.org)), then the shift plays back in 3D with the results. Nothing to install, and no data leaves your browser. The first visit loads about 30 MB (Python, numpy, scipy); after that it is cached. Works best in desktop Chrome, Edge or Firefox.

Open an example directly: [U-Cell](https://adrisandeoca-coder.github.io/FactorySim/app/?example=u-cell) · [CNC Machine Shop](https://adrisandeoca-coder.github.io/FactorySim/app/?example=cnc-setup-heavy) · [Automotive Paint Shop](https://adrisandeoca-coder.github.io/FactorySim/app/?example=automotive-paint-shop) · [Beverage Bottling](https://adrisandeoca-coder.github.io/FactorySim/app/?example=food-bottling) · [High-bay Warehouse](https://adrisandeoca-coder.github.io/FactorySim/app/?example=asrs-dc).

**Share link** (Run & Results) turns any model into a link that opens in a browser. The whole model is inside the link, so nothing is uploaded; node scripts are left out for safety.

The desktop app adds what a browser can't do: saving models and runs to disk, Excel/CSV import, and live MQTT/OPC UA connections.

## Download and run

No Python, Node.js or command line needed. Each installer bundles its own Python simulation engine.

| Your computer | Download from the [latest release](https://github.com/adrisandeoca-coder/FactorySim/releases/latest) |
|---|---|
| Windows 10/11 (64-bit) | `FactorySim-Setup-<version>.exe` |
| Mac with Apple Silicon (M1 or newer) | `FactorySim-<version>-mac-arm64.dmg` |
| Linux (x64) | `FactorySim-<version>-linux-x86_64.AppImage` |

**First launch.** The installers are not code-signed yet, so your system will ask once:

- **Windows:** "Windows protected your PC" → **More info** → **Run anyway**.
- **macOS:** open the `.dmg`, drag FactorySim to Applications, then right-click it → **Open**. On recent macOS, use System Settings → Privacy & Security → **Open Anyway**.
- **Linux:** `chmod +x FactorySim-*.AppImage`, then run it.

Then open a template (Simple Flow Line is a good start), press **Run**, and read the plain-language summary of what your line produced and where the bottleneck is.

Intel Mac? There is no installer yet. [Build from source](#build-from-source-developers), or [open an issue](https://github.com/adrisandeoca-coder/FactorySim/issues) so we know you need one.

## Features

- **Visual Factory Builder**: Drag-and-drop interface to create factory models with stations, buffers, and connections
- **SimPy Simulation Engine**: Industry-standard discrete event simulation with configurable parameters
- **Predictive Dashboards**: Real-time OEE, throughput, bottleneck analysis, and KPI tracking
- **What-If Scenarios**: Compare production configurations and test changes without disrupting operations
- **Data Synchronization**: Connect to MES, ERP, IoT sensors, and import from CSV/Excel
- **Parameter Sweep**: Sensitivity analysis across parameter ranges with tornado, line, and heatmap visualizations
- **Plugin API**: Extend the simulation with custom Python plugins (lifecycle hooks, custom KPIs)
- **Python Code Access**: Full scripting environment for advanced users with Monaco editor
- **Role-Based Access**: Four user personas (Operator, Analyst, Engineer, Developer) with tailored interfaces

## Screenshots

| Dashboard | Factory Builder |
|:-:|:-:|
| ![Dashboard](docs/screenshots/1-dashboard.png) | ![Factory Builder](docs/screenshots/2-factory-builder.png) |

| Scenario Comparison | Order Management |
|:-:|:-:|
| ![Scenarios](docs/screenshots/3-scenarios.png) | ![Orders](docs/screenshots/4-orders.png) |

| Python Code Editor | Data Sync |
|:-:|:-:|
| ![Code Editor](docs/screenshots/5-code-editor.png) | ![Data Sync](docs/screenshots/6-data-sync.png) |

## Technology Stack

| Component | Technology |
|-----------|------------|
| Desktop Shell | Electron 28+ |
| Frontend | React 18, TypeScript 5 |
| State Management | Zustand |
| Factory Canvas | React Flow |
| Charts | Plotly.js, D3.js |
| Code Editor | Monaco Editor |
| Simulation | Python 3.11+, SimPy 4 |
| Database | SQLite (better-sqlite3) |
| Styling | Tailwind CSS |

## Build from source (developers)

Only needed to change FactorySim itself; to use it, [download the installer](#download-and-run).

### Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.11+
- **pip** (Python package manager)

### 1. Clone and enter the project

```bash
git clone https://github.com/adrisandeoca-coder/FactorySim.git
cd FactorySim
```

### 2. Install Node.js dependencies

```bash
npm install
```

### 3. Install Python dependencies

```bash
cd python
pip install -r requirements.txt
cd ..
```

### 4. Run in development mode

```bash
npm run dev
```

This will start both the React development server and Electron.

### 5. Build an installer

```bash
python scripts/prepare-python-runtime.py   # bundles Python for this OS (add --target win for Windows from any OS)
npm run build
npx electron-builder --publish never       # or: npm run package:win / package:mac / package:linux
```

The installer will be in the `release/` directory. To check that its bundled Python runs a simulation:

```bash
python scripts/smoke-test-runtime.py release/linux-unpacked/resources/python-runtime/bin/python3 release/linux-unpacked/resources/python
```

### Publishing a release

Push a version tag (for example `git tag v1.3.0 && git push origin v1.3.0`). The Release workflow builds the Windows, macOS and Linux installers, runs a simulation through each one's bundled Python, and publishes them on the Releases page.

## Project Structure

```
FactorySim/
├── electron/               # Electron main process
│   ├── main.ts            # Main entry point
│   ├── preload.ts         # IPC bridge
│   ├── python-bridge.ts   # Python subprocess management
│   └── database.ts        # SQLite database manager
├── src/                   # React frontend
│   ├── components/
│   │   ├── layout/        # App shell, sidebar, header
│   │   ├── factory-builder/  # Visual editor
│   │   ├── dashboards/    # KPI dashboards
│   │   ├── scenarios/     # Scenario management
│   │   ├── code-editor/   # Monaco editor
│   │   └── data-sync/     # Data connectors
│   ├── stores/            # Zustand state management
│   ├── types/             # TypeScript definitions
│   └── styles/            # Tailwind CSS
├── python/                # Python simulation engine
│   ├── factorysim/
│   │   ├── engine/        # SimPy core
│   │   ├── connectors/    # Data connectors
│   │   ├── kpi/           # KPI calculations
│   │   └── api/           # JSON-RPC server
│   └── tests/
├── data/                  # Local data storage
└── resources/             # Static assets
```

## Usage

### For Operators (Dashboard Users)
1. Open the Dashboard to view current KPIs
2. Run pre-built "What If" scenarios
3. Monitor delivery forecasts and bottlenecks

### For Analysts
1. Create custom scenarios in the Scenario Manager
2. Compare multiple scenarios side-by-side
3. Export reports for stakeholder meetings

### For Engineers
1. Use the Factory Builder to configure model parameters
2. Import data from CSV/Excel files
3. Validate model accuracy against real KPIs

### For Developers
1. Access the Code Editor for full SimPy scripting
2. Create custom modules and extend the simulation
3. Configure data connectors for MES/IoT integration

## Key Concepts

### Stations
Processing workstations with configurable:
- Cycle time (constant, normal, exponential, triangular, Weibull)
- Setup time between product types
- MTBF/MTTR for reliability modeling
- Scrap rate for quality

### Buffers
Inter-station queues with:
- Capacity limits
- Queue discipline (FIFO, LIFO, Priority)
- Blocking/starving behavior

### Products
Items flowing through the factory with:
- Routing (sequence of stations)
- Arrival rate (for source generation)
- Priority levels
- Due dates

### KPIs
- **OEE**: Availability × Performance × Quality
- **Throughput**: Units per hour
- **Cycle Time**: End-to-end production time
- **WIP**: Work in progress levels
- **Bottleneck Score**: Utilization-based constraint identification

## Data Connectors

| Connector | Protocol | Use Case |
|-----------|----------|----------|
| CSV/Excel | File Import | Historical data, manual parameters |
| MES | REST API | Production orders, cycle times |
| MQTT | IoT | Real-time sensor data |
| OPC-UA | Industrial | Machine status, PLC data |

## Configuration

### Simulation Defaults
Edit in Settings or programmatically:
- Duration: 8 hours (28800 seconds)
- Warmup period: 0 seconds
- Replications: 1
- Random seed: undefined (random)

### Database Location
- Windows: `%APPDATA%/factorysim/factorysim.db`
- macOS: `~/Library/Application Support/factorysim/factorysim.db`
- Linux: `~/.config/factorysim/factorysim.db`

## API Reference

### Python Simulation API

```python
from factorysim import Simulation, SimulationConfig

# Create simulation
config = SimulationConfig(
    duration=28800,  # 8 hours
    seed=42,
)

sim = Simulation(model_dict, config)
result = sim.run()

print(f"OEE: {result['kpis']['oee']['overall']:.1%}")
print(f"Throughput: {result['kpis']['throughput']['total']} units")
```

### JSON-RPC Methods

| Method | Description |
|--------|-------------|
| `run_simulation` | Run simulation with model and options |
| `validate_model` | Validate model structure |
| `stop_simulation` | Stop running simulation |
| `export_to_python` | Generate Python code from model |
| `import_csv` | Import data from CSV file |
| `calculate_kpis` | Calculate KPIs from results |
| `detect_bottlenecks` | Identify production bottlenecks |

## Documentation

Detailed documentation is available in the [`docs/`](docs/) folder:

- [Getting Started](docs/getting-started.md) — Installation and first model
- [Simulation Engine](docs/simulation-engine.md) — How the SimPy engine works
- [Parameter Sweep](docs/parameter-sweep.md) — Sensitivity analysis guide
- [Plugin Development](docs/plugin-development.md) — Creating custom plugins
- [Architecture](docs/architecture.md) — System design overview
- [FAQ](docs/faq.md) — Common questions and troubleshooting

## 3D machine credits

Eight machines in the 3D view are light versions of models by [FabKit](https://fabkit.dev), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They keep that licence; see [src/assets/fabkit](src/assets/fabkit/README.md) for the list and what was changed.

## License

This project is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see the [LICENSE](LICENSE) file for details.

### Commercial Licensing

If you want to use FactorySim in a proprietary product, embed it in commercial software, or use it internally without AGPL obligations, a commercial license is available. See [COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md) for details or contact [adrisandeoca@gmail.com](mailto:adrisandeoca@gmail.com).

## Support

- **Bug reports & feature requests**: [GitHub Issues](https://github.com/adrisandeoca-coder/FactorySim/issues)
- **Questions & discussions**: [GitHub Discussions](https://github.com/adrisandeoca-coder/FactorySim/discussions)

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.
