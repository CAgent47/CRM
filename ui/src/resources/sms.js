import { MESSAGE_STATUS } from "./enums.js";

// Read-only history; sending is done by pages/a1-sms-page.js.
export default {
  key: "sms", pk: "message_id", permission: "sms",
  title: "تاریخچه‌ی پیامک‌ها", singular: "پیامک",
  operations: [], search: true,
  columns: [
    { key: "created_at", label: "زمان", type: "datetime" },
    { key: "customer_id", label: "مشتری", ref: "customers" },
    { key: "phone", label: "شماره", type: "phone" },
    { key: "body", label: "متن" },
    { key: "message_status", label: "وضعیت", type: "badge", map: MESSAGE_STATUS },
  ],
  fields: [],
};
