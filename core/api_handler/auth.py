from fastapi import APIRouter, Depends, Request

from core.api_handler.deps import current_user, tx
from core.error_handler import Unauthorized
from core.permission_handler import PERMISSIONS
from core.users.auth import authenticate, issue_token
from core.users.schemas import LoginRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _profile(user: dict) -> dict:
    return {"user": UserOut.model_validate(user).model_dump(mode="json"),
            "permissions": sorted(PERMISSIONS[user["user_role"]])}


@router.post("/login")
def login(body: LoginRequest, request: Request) -> dict:
    settings = request.app.state.settings
    with tx(request) as conn:
        user = authenticate(conn, body.username, body.password)
    if user is None:
        raise Unauthorized("Invalid username or password.", code="invalid_credentials")
    return {
        "token": issue_token(user["user_id"], settings.secret_key, settings.token_ttl_seconds),
        "expires_in": settings.token_ttl_seconds,
        **_profile(user),
    }


@router.get("/me")
def me(user: dict = Depends(current_user)) -> dict:
    return _profile(user)
