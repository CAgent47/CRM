// Pure-logic checks (no browser): node --test tests/ui/unit.mjs
import assert from "node:assert/strict";
import test from "node:test";

import { createMockApi } from "../../ui/src/api/mock.js";
import { formatDate, formatMoney, smsSegments } from "../../ui/src/core/format.js";
import { parseHash } from "../../ui/src/core/router.js";

test("router parses hashes", () => {
  assert.equal(parseHash(""), "dashboard");
  assert.equal(parseHash("#/customers"), "customers");
  assert.equal(parseHash("#/invoices?x=1"), "invoices");
});

test("formatting uses Persian digits and the Jalali calendar", () => {
  assert.equal(formatMoney("1250000.00"), "۱٬۲۵۰٬۰۰۰");
  assert.equal(formatMoney(null), "—");
  assert.equal(formatDate("2026-11-29"), "۱۴۰۵/۰۹/۰۸");
  assert.equal(formatDate(""), "—");
});

test("SMS segment estimate", () => {
  assert.deepEqual(smsSegments(""), { length: 0, segments: 0, perSegment: 0 });
  assert.equal(smsSegments("a".repeat(160)).segments, 1);
  assert.equal(smsSegments("a".repeat(161)).segments, 2);
  assert.equal(smsSegments("س".repeat(70)).segments, 1);
  assert.equal(smsSegments("س".repeat(71)).segments, 2);
});

test("mock api mirrors the real error codes", async () => {
  const api = createMockApi({ latency: 0 });
  await assert.rejects(api.payments.create({ invoice_id: 2, amount: "99999999", payment_method: "cash" }), { code: "overpayment" });
  await api.payments.create({ invoice_id: 2, amount: "4800000", payment_method: "cash" });
  assert.equal((await api.invoices.get(2)).invoice_status, "paid");
  await assert.rejects(api.payments.create({ invoice_id: 2, amount: "1", payment_method: "cash" }), { code: "invoice_not_payable" });
  await assert.rejects(api.customers.remove(1), { code: "in_use" });
  await assert.rejects(api.customers.create({ first_name: "a", last_name: "b", phone: "۰۹۱۲۱۱۱۰۰۰۱" }), { code: "duplicate" });
  await assert.rejects(api.checks.update(2, { check_amount: "5" }), { code: "check_final" });
  await assert.rejects(api.auth.login("admin", "nope"), { code: "invalid_credentials" });
  assert.equal(api.payments.update, undefined);
});
