from core.database.repository import Repository


class SmsRepository(Repository):
    table = "sms_messages"
    pk = "message_id"
    columns = ("customer_id", "phone", "body", "message_status", "provider_ref", "error_text", "created_by")
    filter_columns = ("customer_id", "message_status")
    search_expr = "body"
    label = "message"
