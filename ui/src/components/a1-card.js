import { A1Element, css, define, html } from "../core/element.js";

export class A1Card extends A1Element {
  static styles = css`
    section { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
    header { padding: var(--space-4) var(--space-5); border-block-end: 1px solid var(--border); font-weight: 700; }
    header:not(:has(::slotted(*))) { display: none; }
    .body { padding: var(--space-5); }
  `;
  template() { return html`<section><header><slot name="header"></slot></header><div class="body"><slot></slot></div></section>`; }
}
define("a1-card", A1Card);
