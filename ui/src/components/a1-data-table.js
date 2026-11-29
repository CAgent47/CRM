import { A1Element, css, define, html } from "../core/element.js";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "../core/format.js";
import "./a1-badge.js";

/**
 * columns: [{ key, label, type?: text|number|money|date|datetime|phone|badge, map?, render?(row) }]
 * actions: [{ id, label, tone?, when?(row) }]   rows: object[]
 * Emits: "row-action" { action, row }, "page-change" { offset }
 * Below 640px of *its own* width the table turns into stacked cards (container query, not viewport).
 */
export class A1DataTable extends A1Element {
  static attrs = { "empty-text": "موردی برای نمایش نیست.", total: "0", limit: "20", offset: "0" };
  static flags = ["loading"];
  static styles = css`
    :host { container-type: inline-size; }
    .wrap { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: start; font-size: var(--fs-sm); font-weight: 700; color: var(--muted); background: var(--bg);
      padding: var(--space-3) var(--space-4); white-space: nowrap; border-block-end: 1px solid var(--border); }
    td { padding: var(--space-3) var(--space-4); border-block-end: 1px solid var(--border); vertical-align: middle; }
    tbody tr:last-child td { border-block-end: 0; }
    tbody tr:hover td { background: #f8fafc; }
    .num { font-variant-numeric: tabular-nums; }
    .ltr { direction: ltr; unicode-bidi: plaintext; text-align: end; }
    .actions { white-space: nowrap; text-align: end; }
    .actions button { border: 0; background: transparent; cursor: pointer; padding: var(--space-1) var(--space-2);
      color: var(--primary-strong); font-weight: 600; font-size: var(--fs-sm); border-radius: var(--radius-sm); }
    .actions button:hover { background: var(--primary-tint); }
    .actions button.danger { color: var(--danger); }
    .actions button.danger:hover { background: var(--danger-tint); }
    .state { padding: var(--space-6); text-align: center; color: var(--muted); }
    .pager { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3);
      padding: var(--space-3) var(--space-4); border-block-start: 1px solid var(--border); font-size: var(--fs-sm); color: var(--muted); }
    .pager button { border: 1px solid var(--border-strong); background: var(--surface); border-radius: var(--radius-sm);
      padding: var(--space-1) var(--space-3); cursor: pointer; }
    .pager button:disabled { opacity: .45; cursor: not-allowed; }
    .skeleton td::after { content: ""; display: block; height: .9rem; border-radius: 4px; background: var(--neutral-tint); }

    @container (max-width: 640px) {
      table, tbody, tr, td { display: block; width: 100%; }
      thead { display: none; }
      tr { padding: var(--space-2) 0; border-block-end: 1px solid var(--border); }
      tbody tr:last-child { border-block-end: 0; }
      td { display: flex; justify-content: space-between; gap: var(--space-4); border: 0; padding: var(--space-1) var(--space-4); }
      td[data-label]::before { content: attr(data-label); color: var(--muted); font-size: var(--fs-sm); flex: none; }
      td.actions { justify-content: flex-end; }
      td.actions::before { content: none; }
    }
  `;

  get columns() { return this._columns ?? []; }
  set columns(v) { this._columns = v; if (this._mounted) this.render(); }
  get rows() { return this._rows ?? []; }
  set rows(v) { this._rows = v; if (this._mounted) this.render(); }
  get actions() { return this._actions ?? []; }
  set actions(v) { this._actions = v; if (this._mounted) this.render(); }

  cell(column, row) {
    const value = row[column.key];
    if (column.render) return column.render(row);
    switch (column.type) {
      case "money": return html`<span class="num">${formatMoney(value)}</span>`;
      case "number": return html`<span class="num">${formatNumber(value)}</span>`;
      case "date": return html`<span class="num">${formatDate(value)}</span>`;
      case "datetime": return html`<span class="num">${formatDateTime(value)}</span>`;
      case "phone": return value ? html`<span class="ltr">${value}</span>` : "—";
      case "badge": {
        const meta = column.map?.[value];
        return meta ? html`<a1-badge tone="${meta.tone}">${meta.label}</a1-badge>` : (value ?? "—");
      }
      default: return value === null || value === undefined || value === "" ? "—" : value;
    }
  }

  template() {
    const cols = this.columns;
    const hasActions = this.actions.length > 0;
    const total = Number(this.total), limit = Number(this.limit), offset = Number(this.offset);
    const body = this.loading && this.rows.length === 0
      ? [1, 2, 3].map(() => html`<tr class="skeleton">${cols.map(() => html`<td></td>`)}${hasActions ? html`<td></td>` : ""}</tr>`)
      : this.rows.map((row, index) => html`<tr>
          ${cols.map((c) => html`<td data-label="${c.label}">${this.cell(c, row)}</td>`)}
          ${hasActions ? html`<td class="actions">${this.actions.filter((a) => !a.when || a.when(row)).map((a) =>
            html`<button type="button" class="${a.tone ?? ""}" data-action="${a.id}" data-index="${index}">${a.label}</button>`)}</td>` : ""}
        </tr>`);
    const empty = !this.loading && this.rows.length === 0;
    return html`<div class="wrap" aria-busy="${this.loading ? "true" : "false"}">
      <table>
        <thead><tr>${cols.map((c) => html`<th scope="col">${c.label}</th>`)}${hasActions ? html`<th></th>` : ""}</tr></thead>
        <tbody>${body}</tbody>
      </table>
      ${empty ? html`<div class="state">${this["empty-text"]}</div>` : ""}
      ${total > limit ? html`<div class="pager">
        <span>${formatNumber(offset + 1)}–${formatNumber(Math.min(offset + limit, total))} از ${formatNumber(total)}</span>
        <span><button type="button" data-page="prev" ${offset === 0 ? "disabled" : ""}>قبلی</button>
        <button type="button" data-page="next" ${offset + limit >= total ? "disabled" : ""}>بعدی</button></span>
      </div>` : ""}
    </div>`;
  }

  rendered() {
    this.$("tbody").addEventListener("click", (e) => {
      const button = e.target.closest("button[data-action]");
      if (button) this.emit("row-action", { action: button.dataset.action, row: this.rows[Number(button.dataset.index)] });
    });
    this.$(".pager")?.addEventListener("click", (e) => {
      const dir = e.target.closest("button[data-page]")?.dataset.page;
      if (!dir) return;
      const limit = Number(this.limit), offset = Number(this.offset);
      this.emit("page-change", { offset: dir === "next" ? offset + limit : Math.max(0, offset - limit) });
    });
  }
}
define("a1-data-table", A1DataTable);
