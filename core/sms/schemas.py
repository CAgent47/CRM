from datetime import datetime
from typing import Literal

from pydantic import Field

from core.shared.schemas import OUT_CONFIG, Strict

MessageStatus = Literal["queued", "sent", "failed"]


class SmsSend(Strict):
    customer_id: int
    body: str = Field(min_length=1, max_length=1000)


class SmsOut(Strict):
    model_config = OUT_CONFIG
    message_id: int
    customer_id: int
    phone: str
    body: str
    message_status: MessageStatus
    provider_ref: str | None = None
    error_text: str | None = None
    created_at: datetime
    updated_at: datetime
