import { A1Element, css, define, html } from "../core/element.js";

export class A1ToastHost extends A1Element {
  static styles = css`
    :host { position: fixed; inset-block-end: var(--space-4); inset-inline-end: var(--space-4); z-index: 1000;
      display: flex; flex-direction: column; gap: var(--space-2); width: min(24rem, calc(100vw - 2rem)); pointer-events: none; }
    .toast { pointer-events: auto; padding: var(--space-3) var(--space-4); border-radius: var(--radius-sm);
      background: var(--ink); color: #fff; box-shadow: var(--shadow-pop); border-inline-start: 4px solid var(--primary); }
    .success { border-inline-start-color: #3fcf8e; }
    .danger { border-inline-start-color: #ff7a6b; }
  `;
  template() { return html`<div role="status" aria-live="polite" id="list"></div>`; }

  show(message, tone = "info", ms = 4200) {
    const item = document.createElement("div");
    item.className = `toast ${tone}`;
    item.textContent = message;
    this.$("#list").append(item);
    setTimeout(() => item.remove(), ms);
  }
}
define("a1-toast-host", A1ToastHost);

export function toast(message, tone = "info") {
  let host = document.querySelector("a1-toast-host");
  if (!host) { host = document.createElement("a1-toast-host"); document.body.append(host); }
  host.show(message, tone);
}
