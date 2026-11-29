from psycopg import Connection

from core.customers.repository import CustomerRepository
from core.error_handler import Invalid
from core.shared.usecases import CrudUseCases
from core.sms.provider import SmsProvider
from core.sms.repository import SmsRepository


class SmsUseCases(CrudUseCases):
    repo = SmsRepository

    def send(self, conn: Connection, data: dict, *, provider: SmsProvider, user_id: int | None) -> dict:
        customer = CustomerRepository.require(conn, data["customer_id"])
        if not customer["phone"]:
            raise Invalid("This customer has no phone number.", code="customer_has_no_phone")
        message = self.repo.create(conn, {"customer_id": customer["customer_id"], "phone": customer["phone"],
                                          "body": data["body"], "created_by": user_id})
        result = provider.send(customer["phone"], data["body"])
        return self.repo.update(conn, message["message_id"], {
            "message_status": "sent" if result.ok else "failed",
            "provider_ref": result.reference,
            "error_text": result.error,
        })


sms = SmsUseCases()
