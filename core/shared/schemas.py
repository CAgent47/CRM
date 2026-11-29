import copy
from decimal import Decimal
from typing import Annotated, Generic, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field, create_model

T = TypeVar("T")

OUT_CONFIG = ConfigDict(extra="ignore")  # rows carry extra columns (password_hash, created_by...)

Money = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


def partial(model: type[BaseModel], name: str | None = None) -> type[BaseModel]:
    """Same model with every field optional (PATCH body). Constraints and validators are kept."""
    fields = {}
    for n, f in model.model_fields.items():
        info = copy.copy(f)  # keeps constraints (metadata); only the default changes
        info.default, info.default_factory = None, None
        fields[n] = (Optional[f.annotation], info)
    return create_model(name or f"{model.__name__}Patch", __base__=model, **fields)
