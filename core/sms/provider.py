"""SMS gateway abstraction. Real gateways implement SmsProvider and register in PROVIDERS."""
import logging
import uuid
from dataclasses import dataclass
from typing import Callable, Protocol

log = logging.getLogger("a1crm.sms")


@dataclass(frozen=True)
class SendResult:
    ok: bool
    reference: str | None = None
    error: str | None = None


class SmsProvider(Protocol):
    def send(self, phone: str, text: str) -> SendResult: ...


class ConsoleProvider:
    """Development provider: logs instead of sending."""

    def send(self, phone: str, text: str) -> SendResult:
        log.info("SMS to ***%s (%d chars)", phone[-4:], len(text))
        return SendResult(ok=True, reference=f"console-{uuid.uuid4().hex[:12]}")


PROVIDERS: dict[str, Callable[[], SmsProvider]] = {"console": ConsoleProvider}


def get_provider(name: str) -> SmsProvider:
    try:
        return PROVIDERS[name]()
    except KeyError:
        raise ValueError(f"Unknown SMS provider '{name}'. Available: {', '.join(PROVIDERS)}") from None
