from datetime import date, datetime
from typing import Literal

from pydantic import Field

from core.shared.schemas import OUT_CONFIG, Money, Strict
from core.time_handler import today

PaymentMethod = Literal["cash", "card", "transfer", "check"]


class PaymentCreate(Strict):
    invoice_id: int
    amount: Money = Field(gt=0)
    payment_date: date = Field(default_factory=today)
    payment_method: PaymentMethod


class PaymentOut(PaymentCreate):
    model_config = OUT_CONFIG
    payment_id: int
    created_at: datetime
    updated_at: datetime
