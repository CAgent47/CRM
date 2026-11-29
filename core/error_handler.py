"""One error vocabulary for the whole API: {"error": {"code", "message", "details"}}."""
import logging

import psycopg.errors as pgerr
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger(__name__)


class AppError(Exception):
    status = 400
    code = "error"

    def __init__(self, message: str, *, code: str | None = None, details: dict | None = None):
        super().__init__(message)
        self.message = message
        self.code = code or self.code
        self.details = details or {}


class Invalid(AppError):
    status, code = 422, "invalid"


class Unauthorized(AppError):
    status, code = 401, "unauthorized"


class Forbidden(AppError):
    status, code = 403, "forbidden"


class NotFound(AppError):
    status, code = 404, "not_found"


class Unavailable(AppError):
    status, code = 503, "unavailable"


class Conflict(AppError):
    status, code = 409, "conflict"


def _body(code: str, message: str, details: dict | None = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details or {}}}


def _respond(status: int, code: str, message: str, details: dict | None = None) -> JSONResponse:
    return JSONResponse(status_code=status, content=_body(code, message, details))


def install(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return _respond(exc.status, exc.code, exc.message, exc.details)

    @app.exception_handler(pgerr.UniqueViolation)
    async def _unique(_: Request, exc: pgerr.UniqueViolation):
        return _respond(409, "duplicate", "A record with the same unique value already exists.",
                        {"constraint": exc.diag.constraint_name})

    @app.exception_handler(pgerr.ForeignKeyViolation)
    async def _fk(_: Request, exc: pgerr.ForeignKeyViolation):
        return _respond(422, "invalid_reference", "Referenced record does not exist.",
                        {"constraint": exc.diag.constraint_name})

    @app.exception_handler(pgerr.IntegrityError)  # check / not-null violations
    async def _integrity(_: Request, exc: pgerr.IntegrityError):
        return _respond(422, "invalid", "Value rejected by a database rule.",
                        {"constraint": exc.diag.constraint_name, "column": exc.diag.column_name})

    @app.exception_handler(pgerr.DataError)
    async def _data(_: Request, exc: pgerr.DataError):
        return _respond(422, "invalid", "Value has the wrong format or is out of range.")

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        fields = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
        return _respond(422, "validation_error", "Request validation failed.", {"fields": fields})

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return _respond(exc.status_code, code, str(exc.detail))

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):
        log.exception("Unhandled error", exc_info=exc)
        return _respond(500, "internal_error", "Unexpected server error.")
