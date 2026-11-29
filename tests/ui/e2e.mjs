// Drives the real UI in a real Chromium. Works against both UI modes:
//   A1_E2E_API=mock (default; demo accounts admin/admin, oper/oper)
//   A1_E2E_API=http (needs A1_E2E_USER / A1_E2E_PASS of an admin, and an empty-ish database)
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.env.A1_BASE ?? "http://localhost:8765";
const MODE = process.env.A1_E2E_API ?? "mock";
const ADMIN = [process.env.A1_E2E_USER ?? "admin", process.env.A1_E2E_PASS ?? "admin"];
const OPER = MODE === "mock" ? ["oper", "oper"] : ["oper", "oper-password1"];
const SHOTS = process.env.A1_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

async function executablePath() {
  if (process.env.CHROME_PATH) return { path: process.env.CHROME_PATH, args: [] };
  const { default: chromium } = await import("@sparticuz/chromium");
  return { path: await chromium.executablePath(), args: chromium.args };
}

async function seedHttp() {
  // Same data the mock ships with (invoice 2 = 4,800,000 issued), created through the real API.
  const call = async (method, path, body, token) => {
    const r = await fetch(`${BASE}/api${path}`, { method, body: body && JSON.stringify(body),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    const data = r.status === 204 ? null : await r.json();
    if (!r.ok) throw new Error(`seed ${method} ${path} -> ${r.status} ${JSON.stringify(data)}`);
    return data;
  };
  const { token } = await call("POST", "/auth/login", { username: ADMIN[0], password: ADMIN[1] });
  const maryam = await call("POST", "/customers", { first_name: "مریم", last_name: "احمدی", phone: "09121110001" }, token);
  const reza = await call("POST", "/customers", { first_name: "رضا", last_name: "کریمی", phone: "09121110002" }, token);
  await call("POST", "/invoices", { customer_id: maryam.customer_id, total_amount: "12500000", invoice_status: "issued" }, token);
  await call("POST", "/invoices", { customer_id: reza.customer_id, total_amount: "4800000", invoice_status: "issued" }, token);
  await call("POST", "/users", { username: OPER[0], password: OPER[1], user_role: "operator" }, token);
}
if (MODE === "http") await seedHttp();

const { path, args } = await executablePath();
const browser = await puppeteer.launch({ executablePath: path, args: [...args, "--no-sandbox"], headless: "shell" });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });

const problems = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
// Expected 4xx responses (wrong password, duplicate, overpayment...) make Chromium log "Failed to load resource";
// those are part of the scenarios, so only other console errors (and any 5xx) count as problems.
page.on("console", (m) => {
  if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) problems.push(`console.error: ${m.text()}`);
});
page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()}`));
await page.evaluateOnNewDocument(() => {
  // __q("a1-login-page", "#user", ".control") walks light DOM first (slotted pages), then shadow roots.
  const within = (root, sel) => root.querySelector(sel) ?? root.shadowRoot?.querySelector(sel) ?? null;
  window.__q = (...sels) => sels.reduce((root, s) => (root ? within(root, s) : null), document);
  window.__qa = (...sels) => {
    const last = sels.pop();
    const root = sels.length ? window.__q(...sels) : document;
    return root ? [...new Set([...root.querySelectorAll(last), ...(root.shadowRoot?.querySelectorAll(last) ?? [])])] : [];
  };
});

let passed = 0;
const check = (cond, label) => { if (!cond) throw new Error(`FAILED: ${label}`); passed++; console.log(`  ok  ${label}`); };
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const wait = (fn, ...a) => page.waitForFunction(fn, { timeout: 8000 }, ...a);
const exists = (...p) => page.evaluate((p) => !!window.__q(...p), p);
const text = (...p) => page.evaluate((p) => window.__q(...p)?.textContent?.trim() ?? null, p);
const click = (...p) => page.evaluate((p) => window.__q(...p).click(), p);
// ASCII is typed key by key; Persian text is inserted directly (key-by-key typing of RTL text is unreliable in headless Chromium).
const type = async (p, value) => {
  await page.evaluate((p) => { const el = window.__q(...p); el.focus(); el.select?.(); }, p);
  if (/^[\x00-\x7f]*$/.test(value)) { await page.keyboard.type(value); return; }
  await page.evaluate((p, v) => { const el = window.__q(...p); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true, composed: true })); }, p, value);
};
const rows = () => page.evaluate(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").map((r) => r.innerText.replace(/\s+/g, " ").trim()));
const go = async (route) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, route); await wait((r) => location.hash === `#/${r}`, route); await page.evaluate(() => new Promise((r) => setTimeout(r, 400))); };
const resource = (...rest) => ["a1-app-shell", "a1-resource-page", ...rest];
const toastText = () => page.evaluate(() => window.__qa("a1-toast-host", ".toast").map((t) => t.textContent));

async function login(user, pass) {
  await wait(() => window.__q("a1-login-page", "#user", ".control"));
  await type(["a1-login-page", "#user", ".control"], user);
  await type(["a1-login-page", "#pass", ".control"], pass);
  await click("a1-login-page", "#go", "button");
}

try {
  await page.goto(`${BASE}/?api=${MODE}`, { waitUntil: "networkidle0" });
  console.log(`E2E (${MODE}) against ${BASE}`);

  console.log("login");
  await wait(() => window.__q("a1-login-page", "#go"));
  await shot("01-login");
  await login(ADMIN[0], "wrong-password");
  await wait(() => !window.__q("a1-login-page", "#error")?.hidden);
  check((await text("a1-login-page", "#error")).includes("نام کاربری یا گذرواژه"), "wrong password shows a Persian error");
  await page.reload({ waitUntil: "networkidle0" });
  await login(...ADMIN);
  await wait(() => window.__q("a1-app-shell", "a1-dashboard-page", "a1-stat"));
  await wait(() => window.__qa("a1-app-shell", "a1-dashboard-page", "a1-stat").length === 5);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  await shot("02-dashboard");
  check(await exists("a1-app-shell", "nav a[href='#/users']"), "admin sees the Users menu item");

  console.log("customers");
  await go("customers");
  await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length > 0);
  const initial = (await rows()).length;
  await shot("03-customers");
  await click(...resource("#create", "button"));
  await wait(() => window.__q(...["a1-app-shell", "a1-resource-page", "a1-dialog", "dialog"])?.open);
  await click(...resource("#save", "button"));
  check((await page.evaluate(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-form", "a1-input[error]").length)) === 2, "empty form marks the two required fields");
  await shot("04-customer-form-errors");
  await type(resource("a1-form", "[name=first_name]", ".control"), "نرگس");
  await type(resource("a1-form", "[name=last_name]", ".control"), "صادقی");
  await type(resource("a1-form", "[name=phone]", ".control"), "۰۹۱۲۹۹۹۸۸۷۷");
  await click(...resource("#save", "button"));
  await wait((n) => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length === n + 1, initial);
  check((await rows())[0].includes("نرگس"), "created customer appears first");
  check((await toastText()).some((t) => t.includes("ثبت شد")), "success toast shown");

  await click(...resource("#create", "button"));
  await wait(() => window.__q("a1-app-shell", "a1-resource-page", "a1-dialog", "dialog")?.open);
  await type(resource("a1-form", "[name=first_name]", ".control"), "تکراری");
  await type(resource("a1-form", "[name=last_name]", ".control"), "تکراری");
  await type(resource("a1-form", "[name=phone]", ".control"), "09129998877");
  await click(...resource("#save", "button"));
  await wait(() => !window.__q("a1-app-shell", "a1-resource-page", ".form-error")?.hidden);
  check((await text(...resource(".form-error"))).includes("تکراری"), "duplicate phone is reported in the form");
  await shot("05-duplicate-phone");
  await click(...resource("#cancel", "button"));

  await type(resource(".search", ".control"), "کریمی");
  await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length === 1);
  check((await rows())[0].includes("رضا"), "search narrows the list");
  await page.evaluate(() => { const c = window.__q("a1-app-shell", "a1-resource-page", ".search", ".control"); c.value = ""; c.dispatchEvent(new Event("input")); });
  await wait((n) => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length === n + 1, initial);

  console.log("delete rules");
  const target = await page.evaluate(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").findIndex((r) => r.innerText.includes("احمدی") || r.innerText.includes("Rezaei")));
  {
    await page.evaluate((i) => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr")[i].querySelector("button[data-action=delete]").click(), target);
    await wait(() => window.__q("a1-dialog", "dialog")?.open);
    await shot("06-confirm-delete");
    await page.evaluate(() => document.querySelector("a1-dialog #ok").click());
    await wait(() => document.querySelector("a1-toast-host") && window.__qa("a1-toast-host", ".toast").some((t) => t.textContent.includes("حذف نمی")));
    check(true, "customer with invoices cannot be deleted (in_use message)");
  }

  console.log("invoices & payments");
  await go("invoices");
  await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length > 0);
  await shot("07-invoices");
  {
    await go("payments");
    await click(...resource("#create", "button"));
    await wait(() => window.__q("a1-app-shell", "a1-resource-page", "a1-dialog", "dialog")?.open);
    await page.evaluate(() => { const s = window.__q("a1-app-shell", "a1-resource-page", "a1-form", "[name=invoice_id]"); s.value = "2"; });
    await type(resource("a1-form", "[name=amount]", ".control"), "99999999");
    await page.evaluate(() => { window.__q("a1-app-shell", "a1-resource-page", "a1-form", "[name=payment_method]").value = "cash"; });
    await click(...resource("#save", "button"));
    await wait(() => !window.__q("a1-app-shell", "a1-resource-page", ".form-error")?.hidden);
    check((await text(...resource(".form-error"))).includes("بیشتر"), "overpayment is rejected with a clear message");
    await page.evaluate(() => { window.__q("a1-app-shell", "a1-resource-page", "a1-form", "[name=amount]", ".control").value = ""; });
    await type(resource("a1-form", "[name=amount]", ".control"), "4800000");
    await click(...resource("#save", "button"));
    await wait(() => window.__q("a1-app-shell", "a1-resource-page", "a1-dialog", "dialog")?.open === false);
    await go("invoices");
    await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length > 0);
    check((await rows()).some((r) => r.includes("پرداخت شده") && r.includes("۴٬۸۰۰٬۰۰۰")), "full payment flips the invoice to 'paid'");
  }

  console.log("sms");
  await go("sms");
  await wait(() => window.__q("a1-app-shell", "a1-sms-page", "#customer", "select option:nth-child(2)"));
  await page.evaluate(() => { const s = window.__q("a1-app-shell", "a1-sms-page", "#customer"); s.value = s.options[0].value; });
  await type(["a1-app-shell", "a1-sms-page", "#body", ".control"], "سلام، این یک پیام آزمایشی است.");
  check((await text("a1-app-shell", "a1-sms-page", "#count")).includes("پیامک"), "segment counter is shown");
  const before = await page.evaluate(() => window.__qa("a1-app-shell", "a1-sms-page", "a1-resource-page", "a1-data-table", "tbody tr").length);
  await click("a1-app-shell", "a1-sms-page", "#send", "button");
  await wait((n) => window.__qa("a1-app-shell", "a1-sms-page", "a1-resource-page", "a1-data-table", "tbody tr").length === n + 1, before);
  check(true, "sent message appears in the history table");
  await shot("08-sms");

  console.log("responsive");
  await page.setViewport({ width: 390, height: 844 });
  await go("customers");
  await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length > 0);
  const layout = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    theadHidden: getComputedStyle(window.__q("a1-app-shell", "a1-resource-page", "a1-data-table", "thead")).display === "none",
  }));
  check(!layout.overflowX, "no horizontal page overflow at 390px");
  check(layout.theadHidden, "table switches to stacked cards in a narrow container");
  await shot("09-customers-mobile");
  await click("a1-app-shell", "#menu");
  await page.evaluate(() => new Promise((r) => setTimeout(r, 350)));
  await shot("10-menu-mobile");
  await page.setViewport({ width: 1280, height: 800 });

  console.log("permissions & logout");
  await page.evaluate(() => window.__q("a1-app-shell", "#logout").click());
  await wait(() => window.__q("a1-login-page", "#go"));
  check(true, "logout returns to the login screen");
  {
    await login(...OPER);
    await wait(() => window.__q("a1-app-shell", "nav"));
    check(!(await exists("a1-app-shell", "nav a[href='#/users']")), "operator has no Users menu item");
    await go("customers");
    await wait(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "tbody tr").length > 0);
    const deletes = await page.evaluate(() => window.__qa("a1-app-shell", "a1-resource-page", "a1-data-table", "button[data-action=delete]").length);
    check(deletes === 0, "operator sees no delete buttons");
  }

  check(problems.length === 0, `no console/page errors${problems.length ? ": " + problems.join(" | ") : ""}`);
  console.log(`\nE2E OK (${passed} checks)`);
} catch (error) {
  await shot("failure").catch(() => {});
  console.error(String(error.stack ?? error));
  if (problems.length) console.error("Collected problems:\n - " + problems.join("\n - "));
  process.exitCode = 1;
} finally {
  await browser.close();
}
