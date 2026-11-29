import sys
import types
import urllib.request

import pytest

from app import launcher
from app.__main__ import build_parser
from core.config import Settings, load_settings


def test_mode_resolution(monkeypatch):
    monkeypatch.setattr(sys, "platform", "win32")
    assert launcher.resolve_mode("auto") == "desktop"
    monkeypatch.setattr(sys, "platform", "linux")
    assert launcher.resolve_mode("auto") == "web"
    assert launcher.resolve_mode("desktop") == "desktop"


def test_desktop_mode_serves_the_ui_inside_a_window_then_shuts_down(monkeypatch):
    """pywebview itself only runs on Windows; a fake stands in to prove the server/window choreography."""
    seen = {}

    def create_window(title, url, **kwargs):
        seen["url"], seen["title"] = url, title

    def start(debug=False):
        seen["html"] = urllib.request.urlopen(seen["url"], timeout=5).read().decode()
        seen["config"] = urllib.request.urlopen(seen["url"] + "runtime-config.json", timeout=5).read().decode()

    monkeypatch.setitem(sys.modules, "webview", types.SimpleNamespace(create_window=create_window, start=start))
    launcher.run_desktop(Settings(ui_api="mock"), debug=False)
    assert seen["url"].startswith("http://127.0.0.1:") and "A1 CRM" in seen["html"] and '"mock"' in seen["config"]
    with pytest.raises(OSError):                       # server was stopped when the window closed
        urllib.request.urlopen(seen["url"], timeout=2)


def test_desktop_mode_without_pywebview_explains_itself(monkeypatch):
    monkeypatch.setitem(sys.modules, "webview", None)
    with pytest.raises(SystemExit) as exc:
        launcher.run_desktop(Settings(ui_api="mock"), debug=False)
    assert "pywebview" in str(exc.value)


def test_settings_precedence(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("A1CRM_UI_API=http\nA1CRM_DATABASE_URL='postgresql://x/y'\n# comment\n")
    assert load_settings({}, [env_file]).ui_api == "http"
    assert load_settings({"A1CRM_UI_API": "mock"}, [env_file]).ui_api == "mock"   # real env wins
    assert load_settings({}, [env_file]).database_url == "postgresql://x/y"
    with pytest.raises(ValueError):
        load_settings({"A1CRM_UI_API": "nope"})


def test_cli_parses_defaults():
    args = build_parser().parse_args(["run"])
    assert (args.mode, args.host, args.port) == ("auto", "127.0.0.1", 8765)


def test_web_mode_does_not_import_webview():
    import subprocess
    code = "import sys, app.launcher; assert 'webview' not in sys.modules"
    assert subprocess.run([sys.executable, "-c", code], check=False).returncode == 0
