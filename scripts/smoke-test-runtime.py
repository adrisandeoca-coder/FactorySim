"""
Smoke-test a packaged FactorySim: start the simulation server with the given
Python interpreter exactly as the desktop app does (electron/python-bridge.ts)
and run the bundled "Simple Flow Line" template end to end.

    python scripts/smoke-test-runtime.py <python-executable> <engine-dir> [template.json]

<engine-dir> is the folder holding the factorysim package, e.g.
release/linux-unpacked/resources/python. Exits non-zero if the server does
not start, the simulation errors, or nothing comes out of the line.

The script itself only uses the standard library, so any Python can run it.
"""

import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

TIMEOUT_S = 180


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    python_exe = sys.argv[1]
    if os.sep in python_exe or "/" in python_exe:  # a path, not a name on PATH
        python_exe = str(Path(python_exe).resolve())
    engine_dir = Path(sys.argv[2]).resolve()
    root = Path(__file__).resolve().parent.parent
    template = Path(sys.argv[3]) if len(sys.argv) > 3 else root / "resources" / "templates" / "flow-line.json"

    server = engine_dir / "factorysim" / "api" / "server.py"
    if not server.exists():
        print(f"FAIL: no simulation server at {server}")
        return 1

    # Same environment the app passes, minus anything from a developer shell
    env = {k: v for k, v in os.environ.items() if not k.startswith(("PYTHON", "VIRTUAL_ENV"))}
    env.update({"PYTHONPATH": str(engine_dir), "PYTHONUNBUFFERED": "1"})

    print(f"Interpreter: {python_exe}")

    # Every package the engine needs (and the Excel connector), from the
    # interpreter that ships, before starting the server
    probe = subprocess.run(
        [python_exe, "-c", "import sys, simpy, numpy, scipy, openpyxl; "
         "print(sys.version.split()[0], 'simpy', simpy.__version__, 'numpy', numpy.__version__, 'scipy', scipy.__version__)"],
        cwd=engine_dir, env=env, capture_output=True, text=True,
    )
    if probe.returncode != 0:
        print(f"FAIL: bundled Python is missing packages\n{probe.stderr.strip()[-800:]}")
        return 1
    print(f"Python {probe.stdout.strip()}")

    proc = subprocess.Popen(
        [python_exe, str(server)], cwd=engine_dir, env=env, text=True,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    stderr_lines: list = []
    threading.Thread(target=lambda: stderr_lines.extend(proc.stderr), daemon=True).start()
    deadline = time.time() + TIMEOUT_S

    def read_message():
        while time.time() < deadline:
            line = proc.stdout.readline()
            if not line:
                return None
            try:
                return json.loads(line)
            except json.JSONDecodeError:
                continue  # stray print from a library
        return None

    def fail(msg: str) -> int:
        proc.kill()
        print(f"FAIL: {msg}")
        if stderr_lines:
            print("--- server stderr (last 30 lines) ---")
            print("".join(stderr_lines[-30:]))
        return 1

    msg = read_message()
    if not msg or msg.get("type") != "ready":
        return fail(f"server did not report ready (got {msg!r})")
    print("Server ready")

    def call(req_id: int, method: str, params: dict):
        proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": req_id, "method": method, "params": params}) + "\n")
        proc.stdin.flush()
        while True:
            m = read_message()
            if m is None or m.get("id") == req_id:
                return m  # progress/event notifications carry no matching id

    model = json.loads(template.read_text(encoding="utf-8"))
    t0 = time.time()
    resp = call(2, "run_simulation", {"model": model, "options": {"duration": 28800, "seed": 42}})
    if resp is None:
        return fail("no reply to run_simulation (timeout or crash)")
    if "error" in resp:
        return fail(f"run_simulation error: {resp['error']}")

    result = resp.get("result") or {}
    kpis = result.get("kpis") or result.get("results", {}).get("kpis") or {}
    throughput = kpis.get("throughput")
    if isinstance(throughput, dict):
        total = throughput.get("total", throughput.get("totalProduced", 0))
    else:
        total = throughput or 0
    if not total:
        return fail(f"simulation produced nothing; result keys: {sorted(result)}; kpis: {json.dumps(kpis)[:500]}")

    print(f"OK: '{model.get('name')}' ran 8 h simulated in {time.time() - t0:.1f}s, throughput total = {total}")
    proc.stdin.close()
    proc.wait(timeout=10)
    return 0


if __name__ == "__main__":
    sys.exit(main())
