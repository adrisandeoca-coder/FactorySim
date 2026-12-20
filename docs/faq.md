# FAQ

## General

**Q: What simulation engine does FactorySim use?**
SimPy 4, a process-based discrete event simulation framework for Python.

**Q: Do I need to install Python?**
No, not if you use an installer from the [Releases page](https://github.com/adrisandeoca-coder/FactorySim/releases/latest). The simulation engine runs on Python, but every installer (Windows, macOS, Linux) ships its own self-contained copy. You only need Python 3.11+ to build FactorySim from source.

**Q: Where is my data stored?**
Models and scenarios are stored in an SQLite database at:
- Windows: `%APPDATA%/factorysim/factorysim.db`
- macOS: `~/Library/Application Support/factorysim/factorysim.db`
- Linux: `~/.config/factorysim/factorysim.db`

Simulation run artifacts (screenshots, event logs) are saved to a `runs/` subfolder in the same directory.

## Simulation

**Q: Why is my simulation producing zero throughput?**
Common causes:
- No Source node connected to the line
- No Sink node to collect finished products
- Products have no routing defined
- All stations are blocked due to full buffers (increase buffer capacity)

**Q: What does OEE measure?**
OEE = Availability x Performance x Quality. It measures how effectively a station is used. 100% means the station is always running at ideal speed with no defects.

**Q: How do replications work?**
Each replication runs the simulation with a different random seed. The results show confidence intervals for KPIs. More replications = narrower confidence intervals.

## Troubleshooting

**Q: The app won't start / "Simulation engine failed to start"**
- Installed app: reinstall the latest release; the bundled Python lives in the `python-runtime` folder next to the app's resources and may have been removed by antivirus software
- Development checkout: ensure Python 3.11+ is installed and accessible
- Check that `python/venv` exists with dependencies installed
- On Windows, try running `python/venv/Scripts/activate` then `pip install -r python/requirements.txt`

**Q: Changes to electron/ files aren't reflected**
Run `npx tsc -p tsconfig.electron.json` and restart the app. Vite hot-reload only covers `src/` files.

**Q: Hot reload isn't working reliably**
This is a known issue with Vite in Electron. After making changes, restart the full app with `npm run dev` to ensure the latest code is loaded.
