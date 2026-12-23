"""
Desktop launcher entry point for packaged Stem Studio (macOS .app / Windows .exe).

- Dispatches `--run-worker` invocations directly to `app.worker.main()` so PyInstaller
  subprocesses execute Demucs separation cleanly.
- Starts the FastAPI/Uvicorn server on localhost (reusing port 7860 if already running).
- Opens the Logic-style studio UI automatically in the student's default browser.
"""

import multiprocessing
import os
import signal
import socket
import sys
import threading
import time
import urllib.request
import webbrowser


def run_worker_if_requested() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--run-worker":
        sys.argv = [sys.argv[0]] + sys.argv[2:]
        from app.worker import main as worker_main

        worker_main()
        sys.exit(0)


def is_stem_studio_running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/info", timeout=0.6) as resp:
            return resp.status == 200
    except Exception:
        return False


def pick_port(preferred: int = 7860) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            s.bind(("127.0.0.1", 0))
            return int(s.getsockname()[1])


def wait_for_server(port: int, timeout: float = 25.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if is_stem_studio_running(port):
            return True
        time.sleep(0.25)
    return False


def main() -> None:
    multiprocessing.freeze_support()
    run_worker_if_requested()

    # In macOS .app / Windows --windowed bundles, stdout/stderr can be None.
    # Redirect to devnull so third-party libraries never crash on print/isatty.
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")

    # If Stem Studio is already running on 7860, just pop open the browser tab and exit.
    if is_stem_studio_running(7860):
        webbrowser.open("http://127.0.0.1:7860")
        return

    port = pick_port(7860)
    url = f"http://127.0.0.1:{port}"

    import uvicorn
    from app.main import app as fastapi_app

    config = uvicorn.Config(
        fastapi_app,
        host="127.0.0.1",
        port=port,
        log_config=None,
        access_log=False,
    )
    server = uvicorn.Server(config)

    def _handle_signal(_signum, _frame):
        server.should_exit = True

    signal.signal(signal.SIGTERM, _handle_signal)
    signal.signal(signal.SIGINT, _handle_signal)

    def _open_when_ready():
        if wait_for_server(port, timeout=30.0):
            webbrowser.open(url)

    threading.Thread(target=_open_when_ready, daemon=True).start()
    server.run()


if __name__ == "__main__":
    main()
