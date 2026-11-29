"""Starts the server and, on Windows, the desktop window. Everywhere else: web mode."""
import logging
import socket
import sys
import threading
import time
import webbrowser

import uvicorn

from app import logging_setup
from app.server import create_app
from core.config import LOOPBACK_HOSTS, Settings

TITLE = "A1 CRM"
log = logging.getLogger("a1crm.launcher")


def resolve_mode(mode: str) -> str:
    """'auto' = desktop window on Windows, local web server anywhere else."""
    return ("desktop" if sys.platform == "win32" else "web") if mode == "auto" else mode


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _make_server(settings: Settings, host: str, port: int) -> uvicorn.Server:
    config = uvicorn.Config(create_app(settings), host=host, port=port, log_config=None, access_log=False)
    return uvicorn.Server(config)


def _wait_started(server: uvicorn.Server, thread: threading.Thread, timeout: float = 30) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if server.started:
            return True
        if not thread.is_alive():
            return False
        time.sleep(0.05)
    return False


def _fatal(message: str) -> None:
    log.error(message)
    if sys.platform == "win32":  # a windowed exe has no console: show the error in a native dialog
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(0, message, TITLE, 0x10)
        except Exception:  # pragma: no cover
            pass
    raise SystemExit(message)


def run_web(settings: Settings, host: str, port: int, open_browser: bool) -> None:
    server = _make_server(settings, host, port)
    url = f"http://{'localhost' if host in LOOPBACK_HOSTS else host}:{port}/"
    if open_browser:
        def opener():
            while not server.started and not server.should_exit:
                time.sleep(0.1)
            if server.started:
                webbrowser.open(url)
        threading.Thread(target=opener, daemon=True).start()
    log.info("Web mode: open %s  (Ctrl+C to stop)", url)
    server.run()


def run_desktop(settings: Settings, debug: bool) -> None:
    try:
        import webview
    except ImportError:
        _fatal("Desktop mode needs pywebview:  pip install \".[desktop]\"  (Windows only). "
               "Use `--mode web` to run in a browser instead.")
    server = _make_server(settings, "127.0.0.1", free_port())
    thread = threading.Thread(target=server.run, name="uvicorn", daemon=True)
    thread.start()
    if not _wait_started(server, thread):
        _fatal("The A1 CRM server could not start. Check the database settings and the log file.")
    webview.create_window(TITLE, f"http://127.0.0.1:{server.config.port}/", width=1280, height=800,
                          min_size=(960, 600))
    try:
        webview.start(debug=debug)
    finally:
        server.should_exit = True
        thread.join(timeout=10)


def run(settings: Settings, *, mode: str = "auto", host: str = "127.0.0.1", port: int = 8765,
        extra_hosts: tuple[str, ...] = (), open_browser: bool = False, debug: bool = False) -> None:
    logging_setup.configure(debug)
    mode = resolve_mode(mode)
    if mode == "desktop":
        run_desktop(settings, debug)
    else:
        allowed = tuple(dict.fromkeys((*settings.allowed_hosts, *extra_hosts,
                                       *(() if host in LOOPBACK_HOSTS or host == "0.0.0.0" else (host,)))))
        if host not in LOOPBACK_HOSTS:
            log.warning("Listening on %s: the API is reachable from the network. Use only on trusted networks.", host)
        run_web(settings.with_overrides(allowed_hosts=allowed), host, port, open_browser)
