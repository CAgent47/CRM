import { A1Element, css, define, html } from "../core/element.js";

export class A1Button extends A1Element {
  static attrs = { variant: "primary", size: "md", type: "button" };
  static flags = ["disabled", "loading"];
  static styles = css`
    :host { display: inline-block; }
    :host([disabled]), :host([loading]) { pointer-events: none; }
    button {
      display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2);
      min-height: 2.5rem; padding-inline: var(--space-4); border-radius: var(--radius-sm);
      border: 1px solid transparent; font-weight: 600; font-size: var(--fs-md); cursor: pointer;
      transition: background-color .15s, border-color .15s, box-shadow .15s;
    }
    button.sm { min-height: 2rem; padding-inline: var(--space-3); font-size: var(--fs-sm); }
    .primary { background: var(--primary); color: #fff; }
    .primary:hover { background: var(--primary-strong); }
    .secondary { background: var(--surface); color: var(--ink); border-color: var(--border-strong); }
    .secondary:hover { background: var(--neutral-tint); }
    .danger { background: var(--danger); color: #fff; }
    .danger:hover { background: #8f1b11; }
    .ghost { background: transparent; color: var(--primary-strong); }
    .ghost:hover { background: var(--primary-tint); }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .spinner {
      width: 1em; height: 1em; border-radius: 50%; border: 2px solid currentColor;
      border-inline-end-color: transparent; animation: spin .7s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `;

  template() {
    const busy = this.disabled || this.loading;
    return html`<button type="${this.type}" class="${this.variant} ${this.size}" ${busy ? "disabled" : ""}>
      ${this.loading ? html`<span class="spinner" aria-hidden="true"></span>` : ""}<slot></slot></button>`;
  }
}
define("a1-button", A1Button);
