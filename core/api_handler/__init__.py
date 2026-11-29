"""HTTP surface of the core. The UI talks only to this."""
from fastapi import APIRouter, Depends, Request

from core import dashboard
from core.api_handler import auth
from core.api_handler.crud import crud_router
from core.api_handler.deps import require, tx
from core.checks.schemas import CheckCreate, CheckOut, CheckUpdate
from core.checks.usecases import checks
from core.customers.schemas import CustomerCreate, CustomerOut, CustomerUpdate
from core.customers.usecases import customers
from core.invoices.schemas import InvoiceCreate, InvoiceOut, InvoiceUpdate
from core.invoices.usecases import invoices
from core.payments.schemas import PaymentCreate, PaymentOut
from core.payments.usecases import payments
from core.sms.schemas import SmsOut, SmsSend
from core.sms.usecases import sms
from core.users.schemas import UserCreate, UserOut, UserUpdate
from core.users.usecases import users


def build_api_router() -> APIRouter:
    api = APIRouter(prefix="/api")
    api.include_router(auth.router)
    api.include_router(crud_router(resource="customers", usecases=customers, out=CustomerOut,
                                   create=CustomerCreate, update=CustomerUpdate))
    api.include_router(crud_router(resource="invoices", usecases=invoices, out=InvoiceOut,
                                   create=InvoiceCreate, update=InvoiceUpdate,
                                   filters=("customer_id", "invoice_status")))
    api.include_router(crud_router(resource="payments", usecases=payments, out=PaymentOut, create=PaymentCreate,
                                   filters=("invoice_id", "payment_method"),
                                   operations=("list", "get", "create", "delete")))
    api.include_router(crud_router(resource="checks", usecases=checks, out=CheckOut, create=CheckCreate,
                                   update=CheckUpdate, filters=("invoice_id", "check_status")))
    api.include_router(crud_router(resource="users", usecases=users, out=UserOut, create=UserCreate,
                                   update=UserUpdate, filters=("user_role", "is_active")))

    sms_router = crud_router(resource="sms", usecases=sms, out=SmsOut,
                             filters=("customer_id", "message_status"), operations=("list", "get"))

    @sms_router.post("/send", response_model=SmsOut, status_code=201)
    def send_sms(body: SmsSend, request: Request, user: dict = Depends(require("sms:write"))):
        with tx(request) as conn:
            return sms.send(conn, body.model_dump(), provider=request.app.state.sms_provider,
                            user_id=user["user_id"])

    api.include_router(sms_router)

    @api.get("/dashboard", response_model=dashboard.DashboardSummary, tags=["dashboard"],
             dependencies=[Depends(require("dashboard:read"))])
    def dashboard_summary(request: Request):
        with tx(request) as conn:
            return dashboard.summary(conn)

    @api.get("/health", tags=["meta"])
    def health(request: Request):
        with tx(request) as conn:
            conn.execute("SELECT 1")
        return {"status": "ok"}

    return api
