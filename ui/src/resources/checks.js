import { CHECK_STATUS, toOptions } from "./enums.js";

export default {
  key: "checks", pk: "check_id", permission: "checks",
  title: "چک‌ها", singular: "چک", createLabel: "چک جدید",
  operations: ["create", "update", "delete"],
  columns: [
    { key: "check_number", label: "شماره چک", type: "phone" },
    { key: "invoice_id", label: "فاکتور", ref: "invoices" },
    { key: "check_amount", label: "مبلغ", type: "money" },
    { key: "check_status", label: "وضعیت", type: "badge", map: CHECK_STATUS },
  ],
  fields: [
    { name: "invoice_id", label: "فاکتور", type: "select", ref: "invoices", parse: "int", required: true },
    { name: "check_number", label: "شماره چک", type: "number", dir: "ltr", required: true },
    { name: "check_amount", label: "مبلغ", type: "number", step: "0.01", dir: "ltr", required: true },
    { name: "check_status", label: "وضعیت", type: "select", required: true, modes: ["edit"],
      options: () => toOptions(CHECK_STATUS), hint: "چک وصول‌شده یا برگشتی دیگر تغییر نمی‌کند." },
  ],
  canEdit: (r) => r.check_status === "pending",
  canDelete: (r) => !["cleared", "bounced"].includes(r.check_status),
};
