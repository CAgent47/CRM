"""Password hashing and stateless signed login tokens (HMAC-SHA256)."""
import base64
import hashlib
import hmac
import json

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from psycopg import Connection

from core.time_handler import utc_now
from core.users.repository import UserRepository

_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("timing-equaliser")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def authenticate(conn: Connection, username: str, password: str) -> dict | None:
    """Returns the user row or None. Does the same work whether or not the user exists."""
    user = UserRepository.by_username(conn, username)
    stored = user["password_hash"] if user else _DUMMY_HASH
    try:
        _hasher.verify(stored, password)
    except (VerificationError, InvalidHashError):
        return None
    if not user or not user["is_active"]:
        return None
    if _hasher.check_needs_rehash(stored):
        UserRepository.update(conn, user["user_id"], {"password_hash": hash_password(password)})
    return user


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _sign(payload: str, secret: str) -> str:
    return _b64(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest())


def issue_token(user_id: int, secret: str, ttl_seconds: int) -> str:
    body = _b64(json.dumps({"uid": user_id, "exp": int(utc_now().timestamp()) + ttl_seconds},
                           separators=(",", ":")).encode())
    return f"{body}.{_sign(body, secret)}"


def read_token(token: str, secret: str) -> int | None:
    """User id if the token is authentic and unexpired, else None."""
    try:
        body, signature = token.split(".", 1)
        if not hmac.compare_digest(signature, _sign(body, secret)):
            return None
        claims = json.loads(_unb64(body))
        return int(claims["uid"]) if claims["exp"] > utc_now().timestamp() else None
    except (ValueError, KeyError, TypeError):
        return None
