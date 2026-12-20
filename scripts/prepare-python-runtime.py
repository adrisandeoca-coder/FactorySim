"""
Build the self-contained Python runtime that ships inside the installers.

Creates  python-runtime/  in the repo root, so end users need no Python of
their own. Run before packaging:

    python scripts/prepare-python-runtime.py              # for this OS
    python scripts/prepare-python-runtime.py --target win # Windows, from any OS

Windows (--target win):
  - official CPython embeddable distribution (no installer, no registry)
  - engine dependencies installed into python-runtime/Lib/site-packages
  - python312._pth that also puts ../python (the engine) on sys.path
  Works on Windows, macOS or Linux (it downloads Windows wheels explicitly).

macOS and Linux (--target mac / linux, built on that OS):
  - relocatable CPython from astral-sh/python-build-standalone
    (the build uv and rye use), unpacked to python-runtime/
  - the same pinned engine dependencies installed with its own pip
  The app finds the engine through PYTHONPATH (electron/python-bridge.ts).
  Set FACTORYSIM_PBS_URL to use a specific install_only tarball; otherwise
  the newest 3.12 build is looked up (GITHUB_TOKEN is used if set).
"""

import argparse
import io
import json
import os
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

PY_VERSION = "3.12.7"
PY_TAG = "312"
EMBED_URL = f"https://www.python.org/ftp/python/{PY_VERSION}/python-{PY_VERSION}-embed-amd64.zip"

# Pinned to the versions the engine's test suite was verified against.
WHEELS = [
    "simpy==4.1.2",
    "numpy==2.5.4",
    "scipy==1.18.1",
    # Optional connectors (Excel import, MQTT, OPC UA) — imported on demand
    "openpyxl==3.1.5",
    "et-xmlfile==2.0.0",
    "paho-mqtt==2.1.0",
    "lxml",
    "python-dateutil",
    "pytz",
    "six",
]
SDIST_PURE = ["opcua==0.98.13"]  # pure Python, published as source only

PTH = (
    f"python{PY_TAG}.zip\r\n"
    ".\r\n"
    "Lib\\site-packages\r\n"
    "..\\python\r\n"
    "\r\n"
    "# site: needed so packages installed in Lib\\site-packages work normally\r\n"
    "import site\r\n"
)


PBS_API = "https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest"


def build_windows(out: Path) -> None:
    site = out / "Lib" / "site-packages"
    out.mkdir()

    print(f"Downloading {EMBED_URL}")
    with urllib.request.urlopen(EMBED_URL) as r:
        zipfile.ZipFile(io.BytesIO(r.read())).extractall(out)

    pip = [sys.executable, "-m", "pip", "install", "--quiet", "--target", str(site)]
    print("Installing Windows wheels:", ", ".join(WHEELS))
    subprocess.check_call(pip + [
        "--platform", "win_amd64", "--python-version", PY_VERSION.rsplit(".", 1)[0],
        "--implementation", "cp", "--only-binary=:all:", "--no-deps", *WHEELS,
    ])
    print("Installing pure-Python packages:", ", ".join(SDIST_PURE))
    subprocess.check_call(pip + ["--no-deps", *SDIST_PURE])

    # Trim: console scripts, bytecode caches, and the scipy/numpy test suites
    shutil.rmtree(site / "bin", ignore_errors=True)
    for whl in site.glob("*.whl"):  # pip occasionally leaves the downloaded wheel behind
        whl.unlink()
    for p in list(site.rglob("__pycache__")):
        shutil.rmtree(p, ignore_errors=True)
    for pkg in ("scipy", "numpy"):
        for p in list((site / pkg).rglob("tests")):
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)

    (out / f"python{PY_TAG}._pth").write_bytes(PTH.encode())


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "factorysim-build"})
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req) as r:
        return r.read()


def _pbs_url(triple: str) -> str:
    override = os.environ.get("FACTORYSIM_PBS_URL")
    if override:
        return override
    release = json.loads(_get(PBS_API))
    minor = PY_VERSION.rsplit(".", 1)[0]  # "3.12"
    names = {a["name"]: a["browser_download_url"] for a in release["assets"]}
    for suffix in ("install_only_stripped.tar.gz", "install_only.tar.gz"):
        for name, url in sorted(names.items(), reverse=True):
            if name.startswith(f"cpython-{minor}.") and name.endswith(f"-{triple}-{suffix}"):
                return url
    raise SystemExit(f"No CPython {minor} build for {triple} in {release.get('tag_name')}")


def build_unix(out: Path, target: str) -> None:
    arch = platform.machine().lower()
    arch = {"arm64": "aarch64", "amd64": "x86_64"}.get(arch, arch)
    triple = f"{arch}-apple-darwin" if target == "mac" else f"{arch}-unknown-linux-gnu"
    url = _pbs_url(triple)
    print(f"Downloading {url}")
    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(fileobj=io.BytesIO(_get(url)), mode="r:gz") as tf:
            tf.extractall(tmp, filter="data") if sys.version_info >= (3, 12) else tf.extractall(tmp)
        shutil.move(str(Path(tmp) / "python"), str(out))

    py = out / "bin" / "python3"
    pip = [str(py), "-m", "pip", "install", "--quiet", "--no-cache-dir",
           "--disable-pip-version-check", "--no-deps"]
    print("Installing packages:", ", ".join(WHEELS + SDIST_PURE))
    subprocess.check_call(pip + ["--only-binary=:all:", *WHEELS])
    subprocess.check_call(pip + SDIST_PURE)

    lib = next((out / "lib").glob("python3.*"))
    site = lib / "site-packages"
    # Trim: the standard library's own test suite, IDLE, and the
    # scipy/numpy test suites (about a third of the download)
    for p in ("test", "idlelib", "lib2to3"):
        shutil.rmtree(lib / p, ignore_errors=True)
    for pkg in ("scipy", "numpy"):
        for p in list((site / pkg).rglob("tests")):
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
    for p in list(out.rglob("__pycache__")):
        shutil.rmtree(p, ignore_errors=True)

    subprocess.check_call([str(py), "-c", "import simpy, numpy, scipy, openpyxl"])


def main() -> None:
    host = {"win32": "win", "darwin": "mac"}.get(sys.platform, "linux")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", choices=["win", "mac", "linux"], default=host)
    target = ap.parse_args().target
    if target != "win" and target != host:
        raise SystemExit(f"--target {target} must be built on {target} (this is {host})")

    root = Path(__file__).resolve().parent.parent
    out = root / "python-runtime"
    if out.exists():
        shutil.rmtree(out)

    if target == "win":
        build_windows(out)
    else:
        build_unix(out, target)

    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
    print(f"Done: {out} for {target} ({size:.0f} MB)")


if __name__ == "__main__":
    main()
