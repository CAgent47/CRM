import { api } from "../api/index.js";
import "../components/a1-stat.js";
import { toast } from "../components/a1-toast.js";
import { A1Element, css, define, html } from "../core/element.js";
import { messageFor } from "../core/errors.js";
import { formatMoney, formatNumber } from "../core/format.js";

export class A1DashboardPage extends A1Element {
  static styles = css`
    :host { container-type: inline-size; }
    h1 { margin: 0 0 var(--space-4); font-size: var(--fs-xl); color: var(--ink); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-4); }
    .hero { grid-column: 1 / -1; }
  `;

  template() {
    return html`<h1>داشبورد</h1>
      <div class="grid" id="grid" aria-busy="true"></div>`;
  }

  async rendered() {
    try {
      const s = await api.dashboard.summary();
      this.$("#grid").innerHTML = html`
        <a1-stat class="hero" label="مانده‌ی مطالبات (فاکتورهای باز)" value="${formatMoney(s.outstanding_amount)}" tone="warning"></a1-stat>
        <a1-stat label="مشتریان" value="${formatNumber(s.customers)}"></a1-stat>
        <a1-stat label="فاکتورهای باز" value="${formatNumber(s.open_invoices)}" tone="info"></a1-stat>
        <a1-stat label="چک‌های در انتظار" value="${formatNumber(s.pending_checks)}" tone="warning"></a1-stat>
        <a1-stat label="پیامک‌های ارسال‌شده" value="${formatNumber(s.sms_sent)}"></a1-stat>`.text;
    } catch (error) {
      toast(messageFor(error), "danger");
    } finally {
      this.$("#grid").setAttribute("aria-busy", "false");
    }
  }
}
define("a1-dashboard-page", A1DashboardPage);
