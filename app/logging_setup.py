import logging
import logging.handlers
import sys

from app.paths import FROZEN, user_data_dir


def configure(debug: bool = False) -> None:
    """Works for console runs and for windowed PyInstaller builds (where sys.stdout/stderr are None)."""
    handlers: list[logging.Handler] = []
    if FROZEN or sys.stderr is None:
        log_file = user_data_dir() / "a1crm.log"
        handlers.append(logging.handlers.RotatingFileHandler(log_file, maxBytes=1_000_000, backupCount=3,
                                                             encoding="utf-8"))
        sys.stdout = sys.stdout or open(log_file, "a", encoding="utf-8")
        sys.stderr = sys.stderr or sys.stdout
    if sys.stderr is not None and not FROZEN:
        handlers.append(logging.StreamHandler(sys.stderr))
    logging.basicConfig(level=logging.DEBUG if debug else logging.INFO, handlers=handlers, force=True,
                        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")
