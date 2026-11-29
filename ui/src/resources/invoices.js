import { INVOICE_STATUS, toOptions } from "./enums.js";
import { formatMoney } from "../core/format.js";

export default {
  key: "invoices", pk: "invoice_id", permission: "invoices",
  title: "فاکتورها", singular: "فاکتور", createLabel: "فاکتور جدید",
  operations: ["create", "update", "delete"],
  label: (r) => `فاکتور ${formatMoney(r.invoice_id)} (مانده ${formatMoney(r.remaining_amount)})`,
  columns: [
    { key: "invoice_id", label: "شماره", type: "number" },
    { key: "customer_id", label: "مشتری", ref: "customers" },
    { key: "invoice_date", label: "تاریخ", type: "date" },
    { key: "total_amount", label: "مبلغ کل", type: "money" },
    { key: "paid_amount", label: "پرداخت‌شده", type: "money" },
    { key: "remaining_amount", label: "مانده", type: "money" },
    { key: "invoice_status", label: "وضعیت", type: "badge", map: INVOICE_STATUS },
  ],
  fields: [
    { name: "customer_id", label: "مشتری", type: "select", ref: "customers", parse: "int", required: true },
    { name: "invoice_date", label: "تاریخ فاکتور", type: "date" },
    { name: "total_amount", label: "مبلغ کل", type: "number", step: "0.01", dir: "ltr", required: true },
    {
      name: "invoice_status", label: "وضعیت", type: "select", required: true,
      hint: "پرداخت ناقص/کامل به‌صورت خودکار از روی پرداخت‌ها تعیین می‌شود.",
      options: (mode, row) => toOptions(INVOICE_STATUS, mode === "create" ? ["draft", "issued"]
        : ["draft", "issued", "cancelled", ...(["partially_paid", "paid"].includes(row?.invoice_status) ? [row.invoice_status] : [])]),
    },
  ],
  defaults: { invoice_status: "draft" },
  canEdit: (r) => r.invoice_status !== "cancelled",
};
