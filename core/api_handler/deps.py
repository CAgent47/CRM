from fastapi import Depends, Request

from core.error_handler import Unauthorized, Unavailable
from core.permission_handler import ensure
from core.users.auth import read_token
from core.users.repository import UserRepository


def tx(request: Request):
    """`with tx(request) as conn:` -> one transaction, committed before the response is built."""
    pool = request.app.state.pool
    if pool is None:
        raise Unavailable("The API is disabled while the UI runs in mock mode (set A1CRM_UI_API=http).",
                          code="backend_disabled")
    return pool.connection()


def current_user(request: Request) -> dict:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise Unauthorized("Login required.")
    user_id = read_token(token, request.app.state.settings.secret_key)
    if user_id is None:
        raise Unauthorized("Session is invalid or expired.", code="invalid_token")
    with tx(request) as conn:
        user = UserRepository.get(conn, user_id)
    if user is None or not user["is_active"]:
        raise Unauthorized("Account is disabled or no longer exists.", code="invalid_token")
    return user


def require(permission: str):
    def dependency(user: dict = Depends(current_user)) -> dict:
        ensure(user["user_role"], permission)
        return user

    return dependency
