import { api } from "../api/index.js";
import "../components/a1-button.js";
import "../components/a1-card.js";
import "../components/a1-input.js";
import "../components/a1-select.js";
import { toast } from "../components/a1-toast.js";
import { A1Element, css, define, html } from "../core/element.js";
import { messageFor } from "../core/errors.js";
import { formatNumber, smsSegments } from "../core/format.js";
import { DEFS } from "../resources/index.js";
import "./a1-resource-page.js";

export class A1SmsPage extends A1Element {
  static styles = css`
    h1 { margin: 0 0 var(--space-4); font-size: var(--fs-xl); color: var(--ink); }
    .stack { display: grid; gap: var(--space-4); }
    .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; }
    .count { font-size: var(--fs-sm); color: var(--muted); }
    .gap { height: var(--space-6); }
  `;

  template() {
    return html`<h1>ارسال پیامک</h1>
      <a1-card><div class="stack">
        <a1-select id="customer" label="گیرنده" required></a1-select>
        <a1-input id="body" type="textarea" label="متن پیام" required maxlength="1000"></a1-input>
        <div class="row"><span class="count" id="count"></span><a1-button id="send">ارسال</a1-button></div>
      </div></a1-card>
      <div class="gap"></div>
      <a1-resource-page id="history"></a1-resource-page>`;
  }

  async rendered() {
    this.$("#history").def = DEFS.sms;
    const body = this.$("#body");
    const count = () => {
      const { length, segments, perSegment } = smsSegments(body.value);
      this.$("#count").textContent = length ? `${formatNumber(length)} نویسه · حدود ${formatNumber(segments)} پیامک (هر پیامک ${formatNumber(perSegment)} نویسه)` : "";
    };
    body.addEventListener("a1-input", count);
    this.$("#send").addEventListener("click", () => this.send());
    try {
      const { items } = await api.customers.list({ limit: 200 });
      this.$("#customer").options = items.filter((c) => c.phone)
        .map((c) => ({ value: String(c.customer_id), label: `${DEFS.customers.label(c)} — ${c.phone}` }));
    } catch (error) {
      toast(messageFor(error), "danger");
    }
  }

  async send() {
    const customer = this.$("#customer"), body = this.$("#body"), button = this.$("#send");
    customer.error = customer.value ? null : "گیرنده را انتخاب کنید.";
    body.error = body.value.trim() ? null : "متن پیام را بنویسید.";
    if (customer.error || body.error) return;
    button.loading = true;
    try {
      const message = await api.sms.send({ customer_id: Number(customer.value), body: body.value.trim() });
      toast(message.message_status === "sent" ? "پیامک ارسال شد." : "ارسال ناموفق بود.", message.message_status === "sent" ? "success" : "danger");
      body.value = "";
      this.$("#count").textContent = "";
      this.$("#history").load();
    } catch (error) {
      toast(messageFor(error), "danger");
    } finally {
      button.loading = false;
    }
  }
}
define("a1-sms-page", A1SmsPage);
