from datetime import datetime
from typing import Literal

from pydantic import Field

from core.shared.schemas import OUT_CONFIG, Money, Strict, partial

CheckStatus = Literal["pending", "cleared", "bounced", "cancelled"]


class CheckFields(Strict):
    invoice_id: int
    check_number: int = Field(gt=0)
    check_amount: Money = Field(gt=0)


class CheckCreate(CheckFields):
    pass  # always starts as 'pending'


class _CheckEdit(CheckFields):
    check_status: CheckStatus = "pending"


CheckUpdate = partial(_CheckEdit, "CheckUpdate")


class CheckOut(CheckFields):
    model_config = OUT_CONFIG
    check_id: int
    check_status: CheckStatus
    created_at: datetime
    updated_at: datetime
