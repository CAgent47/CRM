// In-browser fake backend used while the UI is developed without the Python core.
// Deliberately thin: CRUD + the few rules the screens depend on (derived invoice status, error codes).
import { ApiError } from "../core/errors.js";
import { RESOURCES } from "./contract.js";

const BUSINESS = ["customers", "invoices", "payments", "checks", "sms"];
const PERMS = {  // mirrors core/permission_handler.py for the two demo accounts only
  operator: [...BUSINESS.flatMap((r) => [`${r}:read`, `${r}:write`]), "dashboard:read"],
};
PERMS.manager = [...PERMS.operator, ...BUSINESS.map((r) => `${r}:delete`)];
PERMS.admin = [...PERMS.manager, "users:read", "users:write", "users:delete"];

const money = (n) => Number(n).toFixed(2);
const now = () => new Date().toISOString();
const fail = (status, code, message, details) => { throw new ApiError({ status, code, message, details }); };

function seed() {
  const stamp = "2026-09-01T08:00:00Z";
  const withStamps = (rows) => rows.map((r) => ({ created_at: stamp, updated_at: stamp, ...r }));
  return {
    customers: withStamps([
      { customer_id: 1, first_name: "مریم", last_name: "احمدی", phone: "09121110001", customer_address: "تهران، خیابان ولیعصر", birth_date: "1990-03-21" },
      { customer_id: 2, first_name: "رضا", last_name: "کریمی", phone: "09121110002", customer_address: "اصفهان، چهارباغ", birth_date: "1985-07-02" },
      { customer_id: 3, first_name: "سارا", last_name: "موسوی", phone: "09351110003", customer_address: null, birth_date: null },
      { customer_id: 4, first_name: "علی", last_name: "نظری", phone: null, customer_address: "شیراز", birth_date: "1978-11-30" },
    ]),
    invoices: withStamps([
      { invoice_id: 1, customer_id: 1, invoice_date: "2026-09-10", total_amount: "12500000.00", invoice_status: "partially_paid" },
      { invoice_id: 2, customer_id: 2, invoice_date: "2026-09-18", total_amount: "4800000.00", invoice_status: "issued" },
      { invoice_id: 3, customer_id: 3, invoice_date: "2026-10-02", total_amount: "950000.00", invoice_status: "paid" },
      { invoice_id: 4, customer_id: 1, invoice_date: "2026-10-20", total_amount: "2200000.00", invoice_status: "draft" },
    ]),
    payments: withStamps([
      { payment_id: 1, invoice_id: 1, amount: "5000000.00", payment_date: "2026-09-12", payment_method: "transfer" },
      { payment_id: 2, invoice_id: 3, amount: "950000.00", payment_date: "2026-10-03", payment_method: "card" },
    ]),
    checks: withStamps([
      { check_id: 1, invoice_id: 1, check_number: 884201, check_amount: "7500000.00", check_status: "pending" },
      { check_id: 2, invoice_id: 2, check_number: 884202, check_amount: "2400000.00", check_status: "bounced" },
    ]),
    users: withStamps([
      { user_id: 1, username: "admin", user_role: "admin", is_active: true, password: "admin" },
      { user_id: 2, username: "oper", user_role: "operator", is_active: true, password: "oper" },
    ]),
    sms: withStamps([
      { message_id: 1, customer_id: 1, phone: "09121110001", body: "فاکتور شما صادر شد.", message_status: "sent", provider_ref: "console-1", error_text: null },
    ]),
  };
}

export function createMockApi({ latency = 150 } = {}) {
  const db = seed();
  const nextId = Object.fromEntries(Object.entries(db).map(([k, rows]) => [k, rows.length + 1]));
  const wait = () => new Promise((resolve) => setTimeout(resolve, latency));
  const pkOf = (name) => RESOURCES[name].pk;
  const find = (name, id) => db[name].find((r) => String(r[pkOf(name)]) === String(id));
  const required = (name, id) => find(name, id) ?? fail(404, "not_found", `${name} ${id} not found`);

  const paidOf = (invoiceId) => db.payments.filter((p) => p.invoice_id === invoiceId).reduce((s, p) => s + Number(p.amount), 0);
  const view = (name, row) => {
    if (name === "invoices") {
      const paid = paidOf(row.invoice_id);
      return { ...row, paid_amount: money(paid), remaining_amount: money(Number(row.total_amount) - paid) };
    }
    if (name === "users") { const { password, ...safe } = row; return safe; }
    return row;
  };
  const refreshInvoice = (id) => {
    const inv = find("invoices", id);
    if (!inv || ["draft", "cancelled"].includes(inv.invoice_status)) return;
    const paid = paidOf(id), total = Number(inv.total_amount);
    inv.invoice_status = paid > 0 && paid >= total ? "paid" : paid > 0 ? "partially_paid" : "issued";
  };

  function list(name, { q, limit = 50, offset = 0, ...filters } = {}) {
    let rows = db[name].map((r) => view(name, r));
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== "" && value !== null) rows = rows.filter((r) => String(r[key]) === String(value));
    }
    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter((r) => Object.values(r).some((v) => typeof v === "string" && v.toLowerCase().includes(needle)));
    }
    rows = [...rows].sort((a, b) => b[pkOf(name)] - a[pkOf(name)]);
    return { items: rows.slice(offset, offset + limit), total: rows.length, limit, offset };
  }

  const rules = {
    customers: {
      // the real API normalises phones (Persian digits -> ASCII, separators removed); mimic that
      normalise(row) {
        const digits = "۰۱۲۳۴۵۶۷۸۹";
        const phone = row.phone == null ? null : String(row.phone).replace(/[۰-۹]/g, (d) => digits.indexOf(d)).replace(/[\s\-().]/g, "");
        return { ...row, phone: phone || null };
      },
      validate(row, ignoreId) {
        if (row.phone && db.customers.some((c) => c.phone === row.phone && c.customer_id !== ignoreId)) fail(409, "duplicate", "duplicate phone");
      },
      beforeDelete(row) { if (db.invoices.some((i) => i.customer_id === row.customer_id)) fail(409, "in_use", "in use"); },
    },
    invoices: {
      validate(row) { if (!find("customers", row.customer_id)) fail(422, "invalid_reference", "no such customer"); },
      beforeDelete(row) { if (db.payments.some((p) => p.invoice_id === row.invoice_id)) fail(409, "in_use", "in use"); },
    },
    payments: {
      validate(row) {
        const inv = find("invoices", row.invoice_id) ?? fail(422, "invalid_reference", "no such invoice");
        if (!["issued", "partially_paid"].includes(inv.invoice_status)) fail(409, "invoice_not_payable", "not payable");
        if (Number(row.amount) > Number(inv.total_amount) - paidOf(inv.invoice_id)) fail(409, "overpayment", "overpayment");
      },
      afterChange(row) { refreshInvoice(row.invoice_id); },
    },
    checks: {
      validate(row) { if (!find("invoices", row.invoice_id)) fail(422, "invalid_reference", "no such invoice"); },
      beforeUpdate(row) { if (row.check_status !== "pending") fail(409, "check_final", "final"); },
    },
    users: {
      normalise(row) { return { ...row, username: String(row.username ?? "").toLowerCase() }; },
    },
  };

  const api = { mode: "mock" };
  for (const name of Object.keys(RESOURCES)) {
    const rule = rules[name] ?? {};
    api[name] = {
      async list(params) { await wait(); return list(name, params); },
      async get(id) { await wait(); return view(name, required(name, id)); },
      async create(body) {
        await wait();
        let row = { ...body };
        if (name === "invoices") row.invoice_status ??= "draft";
        if (name === "checks") row.check_status = "pending";
        if (name === "payments") row.payment_date ??= now().slice(0, 10);
        row = rule.normalise ? rule.normalise(row) : row;
        rule.validate?.(row);
        row = { [pkOf(name)]: nextId[name]++, ...row, created_at: now(), updated_at: now() };
        db[name].push(row);
        rule.afterChange?.(row);
        return view(name, row);
      },
      async update(id, patch) {
        await wait();
        const row = required(name, id);
        rule.beforeUpdate?.(row);
        const next = rule.normalise ? rule.normalise({ ...row, ...patch }) : { ...row, ...patch };
        rule.validate?.(next, row[pkOf(name)]);
        Object.assign(row, next, { updated_at: now() });
        rule.afterChange?.(row);
        return view(name, row);
      },
      async remove(id) {
        await wait();
        const row = required(name, id);
        rule.beforeDelete?.(row);
        db[name].splice(db[name].indexOf(row), 1);
        rule.afterChange?.(row);
        return null;
      },
    };
  }
  delete api.payments.update;   // payments are immutable, like the real API

  api.sms.send = async ({ customer_id, body }) => {
    await wait();
    const customer = required("customers", customer_id);
    if (!customer.phone) fail(422, "customer_has_no_phone", "no phone");
    const row = { message_id: nextId.sms++, customer_id, phone: customer.phone, body, message_status: "sent",
      provider_ref: `mock-${nextId.sms}`, error_text: null, created_at: now(), updated_at: now() };
    db.sms.push(row);
    return row;
  };
  api.dashboard = {
    async summary() {
      await wait();
      const open = db.invoices.filter((i) => ["issued", "partially_paid"].includes(i.invoice_status));
      return {
        customers: db.customers.length,
        open_invoices: open.length,
        outstanding_amount: money(open.reduce((s, i) => s + Number(i.total_amount) - paidOf(i.invoice_id), 0)),
        pending_checks: db.checks.filter((c) => c.check_status === "pending").length,
        sms_sent: db.sms.filter((m) => m.message_status === "sent").length,
      };
    },
  };
  api.auth = {
    async login(username, password) {
      await wait();
      const user = db.users.find((u) => u.username === String(username).toLowerCase() && u.password === password && u.is_active);
      if (!user) fail(401, "invalid_credentials", "bad credentials");
      return { token: `mock-${user.user_id}`, user: view("users", user), permissions: PERMS[user.user_role] };
    },
    async me() { fail(401, "invalid_token", "mock sessions are not resumable"); },
  };
  return api;
}
