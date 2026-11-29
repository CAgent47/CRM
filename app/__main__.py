import argparse
import sys

from app import commands, launcher, paths
from core.config import load_settings


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app", description="A1 CRM")
    sub = parser.add_subparsers(dest="command")

    run = sub.add_parser("run", help="start the app (default)")
    run.add_argument("--mode", choices=("auto", "web", "desktop"), default="auto",
                     help="auto: desktop window on Windows, local web server elsewhere")
    run.add_argument("--host", default="127.0.0.1")
    run.add_argument("--port", type=int, default=8765)
    run.add_argument("--allow-host", action="append", default=[], help="extra Host header to accept (non-loopback use)")
    run.add_argument("--open", action="store_true", help="open the browser (web mode)")
    run.add_argument("--debug", action="store_true")

    sub.add_parser("migrate", help="apply database migrations")
    admin = sub.add_parser("create-admin", help="create an admin user (password from prompt or A1CRM_ADMIN_PASSWORD)")
    admin.add_argument("username")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv if argv is not None else sys.argv[1:] or ["run"])
    settings = load_settings(env_files=paths.env_files())
    if args.command == "migrate":
        applied = commands.migrate(settings)
        print("applied:", ", ".join(applied) if applied else "nothing (up to date)")
    elif args.command == "create-admin":
        user = commands.create_admin(settings, args.username)
        print(f"created admin '{user['username']}' (id {user['user_id']})")
    else:
        launcher.run(settings, mode=args.mode, host=args.host, port=args.port, extra_hosts=tuple(args.allow_host),
                     open_browser=args.open, debug=args.debug)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
