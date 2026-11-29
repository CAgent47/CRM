// The UI <-> core contract: resource names, REST paths and primary keys.
// Both adapters (http, mock) implement exactly this surface; pages never know which one is active.
export const RESOURCES = {
  customers: { path: "/customers", pk: "customer_id" },
  invoices: { path: "/invoices", pk: "invoice_id" },
  payments: { path: "/payments", pk: "payment_id" },
  checks: { path: "/checks", pk: "check_id" },
  users: { path: "/users", pk: "user_id" },
  sms: { path: "/sms", pk: "message_id" },
};

/*
 * api.<resource>.list({ q, limit, offset, ...filters }) -> { items, total, limit, offset }
 * api.<resource>.get(id) | create(body) | update(id, patch) | remove(id)
 * api.sms.send({ customer_id, body })
 * api.dashboard.summary()
 * api.auth.login(username, password) -> { token, user, permissions } | api.auth.me()
 * Failures throw ApiError (see core/errors.js).
 */
