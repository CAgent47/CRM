from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator

from core.shared.schemas import OUT_CONFIG, Strict, partial

Role = Literal["admin", "manager", "operator"]


class UserFields(Strict):
    username: str = Field(min_length=3, max_length=100, pattern=r"^[A-Za-z0-9_.-]+$")
    user_role: Role = "operator"
    is_active: bool = True

    @field_validator("username")
    @classmethod
    def _lower(cls, value: str) -> str:
        return value.lower()


class UserCreate(UserFields):
    password: str = Field(min_length=8, max_length=200)


UserUpdate = partial(UserCreate, "UserUpdate")


class UserOut(UserFields):
    model_config = OUT_CONFIG
    user_id: int
    created_at: datetime
    updated_at: datetime


class LoginRequest(Strict):
    username: str
    password: str
