import { PAYMENT_METHOD, toOptions } from "./enums.js";

export default {
  key: "payments", pk: "payment_id", permission: "payments",
  title: "پرداخت‌ها", singular: "پرداخت", createLabel: "ثبت پرداخت",
  operations: ["create", "delete"],   // payments are immutable: delete and re-create
  columns: [
    { key: "payment_id", label: "شماره", type: "number" },
    { key: "invoice_id", label: "فاکتور", ref: "invoices" },
    { key: "amount", label: "مبلغ", type: "money" },
    { key: "payment_date", label: "تاریخ", type: "date" },
    { key: "payment_method", label: "روش", type: "badge", map: PAYMENT_METHOD },
  ],
  fields: [
    { name: "invoice_id", label: "فاکتور", type: "select", ref: "invoices", parse: "int", required: true,
      hint: "فقط فاکتور صادرشده یا نیمه‌پرداخت‌شده پرداخت می‌پذیرد." },
    { name: "amount", label: "مبلغ", type: "number", step: "0.01", dir: "ltr", required: true },
    { name: "payment_date", label: "تاریخ پرداخت", type: "date" },
    { name: "payment_method", label: "روش پرداخت", type: "select", required: true, options: () => toOptions(PAYMENT_METHOD) },
  ],
};
