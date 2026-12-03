#!/usr/bin/env python3
"""One-click launcher for EPL Forecast Lab (KHDL Team 5).

Starts FastAPI Backend (port 8005) and Next.js Frontend (port 3005),
waits for healthz, opens http://localhost:3005, and shuts down cleanly on Ctrl+C.
"""
from __future__ import annotations

import argparse
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

DASHBOARD_DIR = Path(__file__).resolve().parent
REPO_ROOT = DASHBOARD_DIR.parent
FRONTEND_DIR = DASHBOARD_DIR / "frontend"
BACKEND_HEALTH_URL = "http://127.0.0.1:8005/api/v1/healthz"
FRONTEND_URL = "http://localhost:3005"


def _npm_command() -> str:
    return "npm.cmd" if os.name == "nt" else "npm"


def _ensure_data_ready() -> None:
    required = [
        REPO_ROOT / "clean" / "matches.csv",
        REPO_ROOT / "clean" / "master_features.csv",
        REPO_ROOT / "clean" / "modeling_outputs" / "final_models.joblib",
        REPO_ROOT / "clean" / "modeling_outputs" / "predictions_test.csv",
    ]
    missing = [str(p.relative_to(REPO_ROOT)) for p in required if not p.is_file()]
    if missing:
        print(f"[launcher] Thiếu dữ liệu pipeline ({', '.join(missing)}) — đang chạy run_pipeline.py...")
        subprocess.run(
            [sys.executable, "run_pipeline.py", "--skip-eda"],
            cwd=str(REPO_ROOT),
            check=True,
        )


def _ensure_backend_deps() -> None:
    dep_groups = (
        (
            ("pandas", "numpy", "scipy", "sklearn", "joblib", "networkx", "matplotlib"),
            REPO_ROOT / "requirements.txt",
        ),
        (
            ("fastapi", "uvicorn", "pydantic"),
            DASHBOARD_DIR / "backend" / "requirements.txt",
        ),
    )
    for modules, req_file in dep_groups:
        missing: list[str] = []
        for mod in modules:
            try:
                __import__(mod)
            except ImportError:
                missing.append(mod)
        if missing:
            rel_req = req_file.relative_to(REPO_ROOT).as_posix()
            print(f"[launcher] Thiếu thư viện Python ({', '.join(missing)}) — đang cài {rel_req}...")
            subprocess.run(
                [sys.executable, "-m", "pip", "install", "-r", str(req_file)],
                cwd=str(REPO_ROOT),
                check=True,
            )


def _ensure_frontend_deps() -> None:
    if not (FRONTEND_DIR / "node_modules").is_dir():
        if shutil.which(_npm_command()) is None:
            raise RuntimeError("Không tìm thấy Node.js / npm (>= 20). Hãy cài Node.js trước.")
        print("[launcher] Chưa có frontend/node_modules — đang chạy npm install...")
        subprocess.run([_npm_command(), "install"], cwd=str(FRONTEND_DIR), check=True)


def _wait_http_ok(url: str, label: str, timeout: float = 45.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if 200 <= resp.status < 400:
                    print(f"[launcher] {label} sẵn sàng ({url})")
                    return True
        except Exception:
            time.sleep(0.5)
    return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Launch EPL Forecast Lab (KHDL Team 5)")
    parser.add_argument("--dev", action="store_true", help="Force Next.js dev mode")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser")
    args = parser.parse_args()

    _ensure_backend_deps()
    _ensure_data_ready()
    _ensure_frontend_deps()

    next_bin = FRONTEND_DIR / "node_modules" / "next" / "dist" / "bin" / "next"
    if not next_bin.is_file():
        raise RuntimeError(f"Không tìm thấy Next.js CLI tại {next_bin}.")

    use_dev = args.dev or not (FRONTEND_DIR / ".next" / "BUILD_ID").is_file()
    next_mode = "dev" if use_dev else "start"

    env_api = os.environ.copy()
    env_api["PYTHONPATH"] = str(REPO_ROOT)

    env_web = os.environ.copy()
    env_web["API_INTERNAL_URL"] = "http://127.0.0.1:8005"

    print("[launcher] Khởi động FastAPI Backend (http://127.0.0.1:8005)...")
    api_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "dashboard.backend.app.main:app", "--host", "127.0.0.1", "--port", "8005"],
        cwd=str(REPO_ROOT),
        env=env_api,
    )

    print(f"[launcher] Khởi động Next.js Frontend ({next_mode}, {FRONTEND_URL})...")
    web_proc = subprocess.Popen(
        ["node", str(next_bin), next_mode, "-p", "3005"],
        cwd=str(FRONTEND_DIR),
        env=env_web,
    )

    def _shutdown(*_args: object) -> None:
        for p in (web_proc, api_proc):
            if p.poll() is None:
                p.terminate()

    signal.signal(signal.SIGINT, _shutdown)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _shutdown)

    try:
        _wait_http_ok(BACKEND_HEALTH_URL, "FastAPI Backend", timeout=30.0)
        if _wait_http_ok(FRONTEND_URL, "Next.js Frontend", timeout=45.0) and not args.no_browser:
            webbrowser.open(FRONTEND_URL)
        print(f"[launcher] Đang chạy tại {FRONTEND_URL} — nhấn Ctrl+C để dừng.")
        while api_proc.poll() is None and web_proc.poll() is None:
            time.sleep(1.0)
        return 0
    except KeyboardInterrupt:
        print("\n[launcher] Đang dừng các server...")
        return 0
    finally:
        _shutdown()
        for p in (web_proc, api_proc):
            try:
                p.wait(timeout=5)
            except Exception:
                p.kill()


if __name__ == "__main__":
    raise SystemExit(main())
