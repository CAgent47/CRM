# PyInstaller spec. Build ON the target OS (PyInstaller does not cross-compile):
#   Windows:  pyinstaller packaging/a1crm.spec --noconfirm --clean
# Set A1CRM_CONSOLE=1 to get a console window (useful when diagnosing a build).
import os
import sys
from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).parent
WINDOWS = sys.platform == "win32"

hiddenimports = collect_submodules("uvicorn") + ["psycopg_pool"]
if WINDOWS:  # pywebview (+ pythonnet/WebView2 backend) is only installed and used on Windows
    hiddenimports += collect_submodules("webview")

a = Analysis(
    [str(ROOT / "packaging" / "entry.py")],
    pathex=[str(ROOT)],
    datas=[
        (str(ROOT / "ui"), "ui"),
        (str(ROOT / "core" / "database" / "migrations"), "core/database/migrations"),
    ],
    hiddenimports=hiddenimports,
    # pywebview's other GUI backends would otherwise be dragged in and bloat the bundle.
    excludes=["tkinter", "PyQt5", "PyQt6", "PySide2", "PySide6", "qtpy", "gi", "cefpython3", "pytest", "httpx"],
)
pyz = PYZ(a.pure)
# A1CRM.exe     : windowed app (no console) - what users double-click.
# A1CRM-cli.exe : same code WITH a console, for `migrate` / `create-admin` / diagnosing problems.
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="A1CRM",
          console=bool(os.environ.get("A1CRM_CONSOLE")) or not WINDOWS)
exe_cli = EXE(pyz, a.scripts, [], exclude_binaries=True, name="A1CRM-cli", console=True)
coll = COLLECT(exe, exe_cli, a.binaries, a.datas, name="A1CRM")
