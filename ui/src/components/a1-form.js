import { A1Element, css, define, html } from "../core/element.js";
import "./a1-input.js";
import "./a1-select.js";

/**
 * Renders inputs from a field list; the page owns data, the form owns controls.
 * field: { name, label, type?: text|tel|number|date|textarea|password|select, required?, options?, dir?, span?,
 *          hint?, step?, parse?: "int"|"bool", omitEmpty? }
 */
export class A1Form extends A1Element {
  static styles = css`
    :host { container-type: inline-size; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); }
    .span-2 { grid-column: 1 / -1; }
    @container (max-width: 420px) { .grid { grid-template-columns: 1fr; } }
  `;

  get fields() { return this._fields ?? []; }
  set fields(list) { this._fields = list; if (this._mounted) this.render(); }

  /** Replace all values (null/undefined clears). */
  set values(obj) { for (const el of this.controls()) el.value = obj?.[el.name] ?? ""; }

  controls() { return this.$$("[data-field]"); }

  template() {
    return html`<div class="grid">${this.fields.map((f) => {
      const span = f.span === 2 ? "span-2" : "";
      return f.type === "select"
        ? html`<a1-select data-field class="${span}" name="${f.name}" label="${f.label}" ${f.required ? "required" : ""}
            ${f.hint ? html`hint="${f.hint}"` : ""}></a1-select>`
        : html`<a1-input data-field class="${span}" name="${f.name}" label="${f.label}" type="${f.type ?? "text"}"
            ${f.required ? "required" : ""} ${f.dir ? html`dir="${f.dir}"` : ""} ${f.step ? html`step="${f.step}"` : ""}
            ${f.hint ? html`hint="${f.hint}"` : ""}></a1-input>`;
    })}</div>`;
  }

  rendered() {
    this.$$("a1-select[data-field]").forEach((el) => { el.options = this.fields.find((f) => f.name === el.name).options ?? []; });
  }

  mounted() {   // clear a field's error as soon as the user edits it
    this.addEventListener("a1-input", (e) => { const el = this.controls().find((c) => c.name === e.detail.name); if (el?.error) el.error = null; });
  }

  /** Marks empty required fields; returns true when the form can be submitted. */
  validate() {
    let first = null;
    for (const el of this.controls()) {
      const field = this.fields.find((f) => f.name === el.name);
      const missing = field.required && String(el.value).trim() === "";
      el.error = missing ? "این فیلد الزامی است." : null;
      if (missing && !first) first = el;
    }
    first?.focus();
    return !first;
  }

  setErrors(byField) {
    for (const el of this.controls()) el.error = byField[el.name] ?? null;
  }

  /** Typed payload. Create omits empty optional fields (server defaults apply); edit sends null to clear them. */
  collect(mode) {
    const out = {};
    for (const el of this.controls()) {
      const field = this.fields.find((f) => f.name === el.name);
      const raw = String(el.value).trim();
      if (raw === "") {
        if (mode === "edit" && !field.required && !field.omitEmpty) out[field.name] = null;
        continue;
      }
      out[field.name] = field.parse === "int" ? Number.parseInt(raw, 10) : field.parse === "bool" ? raw === "true" : raw;
    }
    return out;
  }
}
define("a1-form", A1Form);
