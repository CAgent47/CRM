"""Role -> permission matrix. Permissions are strings: '<resource>:<read|write|delete>'."""
from core.error_handler import Forbidden

ROLES = ("admin", "manager", "operator")
BUSINESS_RESOURCES = ("customers", "invoices", "payments", "checks", "sms")

_OPERATOR = {f"{r}:{a}" for r in BUSINESS_RESOURCES for a in ("read", "write")} | {"dashboard:read"}
_MANAGER = _OPERATOR | {f"{r}:delete" for r in BUSINESS_RESOURCES}
_ADMIN = _MANAGER | {f"users:{a}" for a in ("read", "write", "delete")}

PERMISSIONS: dict[str, frozenset[str]] = {
    "operator": frozenset(_OPERATOR),
    "manager": frozenset(_MANAGER),
    "admin": frozenset(_ADMIN),
}


def has_permission(role: str, permission: str) -> bool:
    return permission in PERMISSIONS.get(role, frozenset())


def ensure(role: str, permission: str) -> None:
    if not has_permission(role, permission):
        raise Forbidden("You do not have permission for this action.", details={"permission": permission})
