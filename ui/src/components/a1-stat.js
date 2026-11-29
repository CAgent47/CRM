import { A1Element, css, define, html } from "../core/element.js";

export class A1Stat extends A1Element {
  static attrs = { label: "", value: "", tone: "neutral" };
  static styles = css`
    div { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
      padding: var(--space-4) var(--space-5); border-inline-start: 4px solid var(--border-strong); }
    .info { border-inline-start-color: var(--primary); }
    .warning { border-inline-start-color: var(--warning); }
    .danger { border-inline-start-color: var(--danger); }
    small { display: block; color: var(--muted); font-size: var(--fs-sm); }
    strong { display: block; font-size: var(--fs-xl); line-height: 1.5; font-variant-numeric: tabular-nums; }
  `;
  template() { return html`<div class="${this.tone}"><small>${this.label}</small><strong>${this.value}</strong></div>`; }
}
define("a1-stat", A1Stat);
