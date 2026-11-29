import { A1Element, css, define, html } from "../core/element.js";

export class A1Input extends A1Element {
  static attrs = { label: "", name: "", type: "text", placeholder: "", hint: "", error: "", dir: "", step: "", min: "", maxlength: "" };
  static flags = ["required", "disabled", "readonly", "hide-label"];
  static styles = css`
    label { display: block; }
    .label { display: block; margin-block-end: var(--space-1); font-size: var(--fs-sm); font-weight: 600; color: var(--ink); }
    .label[hidden] { display: none; }
    .req { color: var(--danger); margin-inline-start: 2px; }
    .control { width: 100%; min-height: 2.5rem; padding: var(--space-2) var(--space-3); background: var(--surface);
      border: 1px solid var(--border-strong); border-radius: var(--radius-sm); text-align: start; }
    textarea.control { min-height: 5.5rem; resize: vertical; line-height: 1.7; }
    .control:hover { border-color: var(--muted); }
    .control:focus-visible { outline: 2px solid var(--focus); outline-offset: 0; border-color: var(--focus); }
    .control[aria-invalid="true"] { border-color: var(--danger); }
    .control:disabled { background: var(--neutral-tint); color: var(--muted); }
    .note { margin-block-start: var(--space-1); font-size: var(--fs-sm); color: var(--muted); }
    .note.error { color: var(--danger); }
  `;

  get value() { const el = this.$(".control"); return el ? el.value : (this._value ?? ""); }
  set value(v) { this._value = v ?? ""; const el = this.$(".control"); if (el) el.value = this._value; }
  focus() { this.$(".control")?.focus(); }

  render() { if (this._mounted) this._value = this.value; super.render(); }

  template() {
    const common = html`class="control" part="control" ${this.name ? html`name="${this.name}"` : ""}
      placeholder="${this.placeholder}" ${this.dir ? html`dir="${this.dir}"` : ""}
      ${this.required ? "required" : ""} ${this.disabled ? "disabled" : ""} ${this.readonly ? "readonly" : ""}
      ${this.maxlength ? html`maxlength="${this.maxlength}"` : ""}
      aria-label="${this.label}" aria-invalid="${this.error ? "true" : "false"}"`;
    const control = this.type === "textarea"
      ? html`<textarea ${common}></textarea>`
      : html`<input type="${this.type}" ${common} ${this.step ? html`step="${this.step}"` : ""}
          ${this.min ? html`min="${this.min}"` : ""} autocomplete="off">`;
    return html`<label>
      <span class="label" ${this.hasAttribute("hide-label") || !this.label ? "hidden" : ""}>${this.label}${this.required ? html`<span class="req">*</span>` : ""}</span>
      ${control}
      ${this.error ? html`<div class="note error" role="alert">${this.error}</div>`
        : this.hint ? html`<div class="note">${this.hint}</div>` : ""}
    </label>`;
  }

  rendered() {
    const el = this.$(".control");
    el.value = this._value ?? "";
    el.addEventListener("input", () => {
      this._value = el.value;
      this.emit("a1-input", { name: this.name, value: el.value });
    });
  }
}
define("a1-input", A1Input);
