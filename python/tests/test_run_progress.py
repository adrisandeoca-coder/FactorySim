"""Progress notifications must carry the caller's run ID, or the desktop app drops them."""

import json
from pathlib import Path

from factorysim.api.server import JsonRpcServer

TEMPLATE = Path(__file__).resolve().parents[2] / "resources" / "templates" / "flow-line.json"


def _run(extra):
    server = JsonRpcServer()
    sent = []
    server._send_response = sent.append
    model = json.loads(TEMPLATE.read_text(encoding="utf-8"))
    params = {"model": model, "options": {"duration": 3600, "seed": 1}, **extra}
    server.handle_request(json.dumps({"jsonrpc": "2.0", "id": 1, "method": "run_simulation", "params": params}))
    return [m["params"] for m in sent if m.get("method") == "progress"]


def test_progress_uses_the_callers_run_id():
    progress = _run({"run_id": "desktop-run-1"})
    assert progress
    assert {p["runId"] for p in progress} == {"desktop-run-1"}


def test_run_id_is_generated_when_not_given():
    ids = {p["runId"] for p in _run({"run_id": None})}
    assert len(ids) == 1 and ids.pop()
