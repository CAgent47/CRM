"""The UI repeats a few fixed value sets (labels, tones). Fail loudly when they drift from the backend."""
import re
import typing
from pathlib import Path

from core.checks.schemas import CheckStatus
from core.invoices.schemas import InvoiceStatus
from core.payments.schemas import PaymentMethod
from core.permission_handler import ROLES
from core.sms.schemas import MessageStatus

ENUMS = Path(__file__).resolve().parent.parent / "ui" / "src" / "resources" / "enums.js"


def ui_keys(name: str) -> set[str]:
    block = re.search(rf"export const {name} = \{{(.*?)^\}};", ENUMS.read_text(encoding="utf-8"), re.S | re.M).group(1)
    return set(re.findall(r"^\s{2}(\w+):", block, re.M))


def test_ui_enums_match_backend():
    expected = {
        "INVOICE_STATUS": typing.get_args(InvoiceStatus),
        "PAYMENT_METHOD": typing.get_args(PaymentMethod),
        "CHECK_STATUS": typing.get_args(CheckStatus),
        "ROLE": ROLES,
        "MESSAGE_STATUS": typing.get_args(MessageStatus),
    }
    for name, values in expected.items():
        assert ui_keys(name) == set(values), name


def test_ui_resources_use_existing_api_paths(client, admin):
    contract = (Path(__file__).resolve().parent.parent / "ui" / "src" / "api" / "contract.js").read_text(encoding="utf-8")
    for path in re.findall(r'path: "(/\w+)"', contract):
        assert client.get(f"/api{path}", headers=admin).status_code == 200, path
