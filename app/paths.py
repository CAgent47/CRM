"""Where bundled resources live (source tree vs PyInstaller bundle) and where user data goes."""
import os
import sys
from pathlib import Path

FROZEN = getattr(sys, "frozen", False)
ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
UI_DIR = ROOT / "ui"


def user_data_dir() -> Path:
    """Per-user writable folder (config, logs)."""
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
    path = base / "A1CRM"
    path.mkdir(parents=True, exist_ok=True)
    return path


def env_files() -> list[Path]:
    """Later files win. The working-directory .env overrides the per-user one."""
    return [user_data_dir() / "config.env", Path.cwd() / ".env"]
