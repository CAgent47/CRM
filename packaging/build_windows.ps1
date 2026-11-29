# Run on Windows, from the project root:  powershell -ExecutionPolicy Bypass -File packaging\build_windows.ps1
# Needs Python 3.12/3.13 from python.org. PyInstaller cannot cross-compile, so this must run on Windows.
$ErrorActionPreference = "Stop"
if (-not (Test-Path .venv)) { py -3 -m venv .venv }
. .\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-windows.txt
pyinstaller packaging\a1crm.spec --noconfirm --clean
Write-Host "Built: dist\A1CRM\A1CRM.exe (the app) and A1CRM-cli.exe (migrate / create-admin). Ship the whole dist\A1CRM folder."
Write-Host "Diagnose a build with a console:  `$env:A1CRM_CONSOLE=1; pyinstaller packaging\a1crm.spec --noconfirm --clean"
