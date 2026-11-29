import { A1Element, css, define, html } from "../core/element.js";

export class A1Select extends A1Element {
  static attrs = { label: "", name: "", placeholder: "", hint: "", error: "" };
  static flags = ["required", "disabled"];
  static styles = css`
    .label { display: block; margin-block-end: var(--space-1); font-size: var(--fs-sm); font-weight: 600; color: var(--ink); }
    .req { color: var(--danger); margin-inline-start: 2px; }
    select { width: 100%; min-height: 2.5rem; padding: var(--space-2) var(--space-3); background: var(--surface);
      border: 1px solid var(--border-strong); border-radius: var(--radius-sm); }
    select:focus-visible { outline: 2px solid var(--focus); outline-offset: 0; border-color: var(--focus); }
    select[aria-invalid="true"] { border-color: var(--danger); }
    select:disabled { background: var(--neutral-tint); color: var(--muted); }
    .note { margin-block-start: var(--space-1); font-size: var(--fs-sm); color: var(--muted); }
    .note.error { color: var(--danger); }
  `;

  get options() { return this._options ?? []; }
  set options(list) { this._options = list ?? []; if (this._mounted) this.render(); }
  get value() { const el = this.$("select"); return el ? el.value : (this._value ?? ""); }
  set value(v) { this._value = v === null || v === undefined ? "" : String(v); const el = this.$("select"); if (el) el.value = this._value; }
  focus() { this.$("select")?.focus(); }

  render() { if (this._mounted) this._value = this.value; super.render(); }

  template() {
    return html`<label>
      <span class="label">${this.label}${this.required ? html`<span class="req">*</span>` : ""}</span>
      <select ${this.name ? html`name="${this.name}"` : ""} ${this.required ? "required" : ""} ${this.disabled ? "disabled" : ""}
        aria-invalid="${this.error ? "true" : "false"}">
        <option value="">${this.placeholder || "انتخاب کنید…"}</option>
        ${this.options.map((o) => html`<option value="${o.value}">${o.label}</option>`)}
      </select>
      ${this.error ? html`<div class="note error" role="alert">${this.error}</div>`
        : this.hint ? html`<div class="note">${this.hint}</div>` : ""}
    </label>`;
  }

  rendered() {
    const el = this.$("select");
    el.value = this._value ?? "";
    el.addEventListener("change", () => { this._value = el.value; this.emit("a1-input", { name: this.name, value: el.value }); });
  }
}
define("a1-select", A1Select);
