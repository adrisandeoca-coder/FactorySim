"""
Package the simulation engine for the browser build.

Writes web-public/engine.zip: the factorysim package plus SimPy (pure
Python), which src/web/engine.worker.ts unpacks into Pyodide. numpy and
scipy come from Pyodide's own package set, so they are not included.

    python scripts/build-web-engine.py

Run before `npm run build:web` (the npm script does both).
"""

import io
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

SIMPY = "simpy==4.1.2"  # same pin as python/requirements.txt

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web-public" / "engine.zip"


def main() -> None:
    OUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zf:
        pkg = ROOT / "python" / "factorysim"
        n = 0
        for f in sorted(pkg.rglob("*.py")):
            if "__pycache__" in f.parts or "tests" in f.parts:
                continue
            zf.write(f, f.relative_to(pkg.parent).as_posix())
            n += 1

        with tempfile.TemporaryDirectory() as tmp:
            subprocess.check_call([sys.executable, "-m", "pip", "download", "--quiet", "--no-deps",
                                   "--only-binary=:all:", "--dest", tmp, SIMPY])
            wheel = next(Path(tmp).glob("simpy-*.whl"))
            with zipfile.ZipFile(wheel) as wz:
                for name in wz.namelist():
                    if name.startswith("simpy/") and name.endswith(".py"):
                        zf.writestr(name, wz.read(name))

    print(f"Wrote {OUT.relative_to(ROOT)} ({n} engine files + {SIMPY}, {OUT.stat().st_size / 1e3:.0f} kB)")


if __name__ == "__main__":
    main()
