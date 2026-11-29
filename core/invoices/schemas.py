from datetime import date, datetime
from typing import Literal

from pydantic import Field

from core.shared.schemas import OUT_CONFIG, Money, Strict, partial
from core.time_handler import today

InvoiceStatus = Literal["draft", "issued", "partially_paid", "paid", "cancelled"]
DERIVED_STATUSES = ("partially_paid", "paid")  # set by payments, never by hand


class InvoiceFields(Strict):
    customer_id: int
    invoice_date: date = Field(default_factory=today)
    total_amount: Money = Field(ge=0)


class InvoiceCreate(InvoiceFields):
    invoice_status: Literal["draft", "issued"] = "draft"


class _InvoiceEdit(InvoiceFields):
    invoice_status: InvoiceStatus = "draft"


InvoiceUpdate = partial(_InvoiceEdit, "InvoiceUpdate")


class InvoiceOut(InvoiceFields):
    model_config = OUT_CONFIG
    invoice_id: int
    invoice_status: InvoiceStatus
    paid_amount: Money
    remaining_amount: Money
    created_at: datetime
    updated_at: datetime
