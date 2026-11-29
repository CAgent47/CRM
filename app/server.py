"""ASGI app assembly: API + static UI + local-server safety."""
import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.paths import UI_DIR
from core import error_handler
from core.api_handler import build_api_router
from core.config import Settings
from core.database.migrate import migrate
from core.database.pool import create_pool
from core.sms.provider import get_provider

VERSION = "0.1.0"

# Windows maps file types through the registry, which can serve .js as text/plain and break ES modules.
for _ext, _type in {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
                    ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml"}.items():
    mimetypes.add_type(_type, _ext)


def _host_only(header: str) -> str:
    host = header.strip().lower()
    if host.startswith("["):                      # [::1]:8765
        return host[1:].split("]", 1)[0]
    return host.rsplit(":", 1)[0] if host.count(":") == 1 else host


def create_app(settings: Settings, ui_dir: Path = UI_DIR) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.pool = None
        if settings.ui_api == "mock":          # UI uses in-browser fake data: no database needed
            yield
            return
        if settings.auto_migrate:
            migrate(settings.database_url)
        pool = create_pool(settings.database_url)
        pool.open(wait=True, timeout=15)
        app.state.pool = pool
        try:
            yield
        finally:
            pool.close()

    app = FastAPI(title="A1 CRM", version=VERSION, lifespan=lifespan, docs_url="/api/docs",
                  redoc_url=None, openapi_url="/api/openapi.json")
    app.state.settings = settings
    app.state.sms_provider = get_provider(settings.sms_provider)
    error_handler.install(app)

    @app.middleware("http")
    async def local_safety(request: Request, call_next):
        # Blocks DNS-rebinding: a page on another origin cannot reach this server under its own hostname.
        if _host_only(request.headers.get("host", "")) not in settings.allowed_hosts:
            return JSONResponse({"error": {"code": "bad_host", "message": "Host not allowed.", "details": {}}},
                                status_code=400)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "font-src 'self'; frame-ancestors 'none'")
        response.headers["Cache-Control"] = "no-store"
        return response

    app.include_router(build_api_router())

    @app.get("/runtime-config.json", include_in_schema=False)
    def runtime_config():
        return {"api": settings.ui_api, "version": VERSION}

    app.mount("/", StaticFiles(directory=ui_dir, html=True), name="ui")
    return app
