from datetime import date, datetime

from pydantic import Field, field_validator

from core.shared.schemas import OUT_CONFIG, Strict, partial
from core.shared.text import clean_phone


class CustomerFields(Strict):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20, pattern=r"^\+?[0-9]{7,15}$")
    customer_address: str | None = None
    birth_date: date | None = None

    @field_validator("phone", mode="before")
    @classmethod
    def _normalise_phone(cls, value):
        return clean_phone(value) if isinstance(value, str) else value


class CustomerCreate(CustomerFields):
    pass


CustomerUpdate = partial(CustomerFields, "CustomerUpdate")


class CustomerOut(CustomerFields):
    model_config = OUT_CONFIG
    customer_id: int
    created_at: datetime
    updated_at: datetime
