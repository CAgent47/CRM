"""PyInstaller entry point (no arguments = run: desktop window on Windows, web server elsewhere)."""
from app.__main__ import main

raise SystemExit(main())
