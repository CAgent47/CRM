import { A1Element, css, define, html } from "../core/element.js";

export class A1Badge extends A1Element {
  static attrs = { tone: "neutral" };
  static styles = css`
    :host { display: inline-block; }
    span { display: inline-block; padding: 0 var(--space-3); border-radius: 999px; font-size: var(--fs-sm);
      font-weight: 600; line-height: 1.6rem; white-space: nowrap; }
    .neutral { background: var(--neutral-tint); color: var(--muted); }
    .info { background: var(--info-tint); color: var(--info); }
    .success { background: var(--success-tint); color: var(--success); }
    .warning { background: var(--warning-tint); color: var(--warning); }
    .danger { background: var(--danger-tint); color: var(--danger); }
  `;
  template() { return html`<span class="${this.tone}"><slot></slot></span>`; }
}
define("a1-badge", A1Badge);
