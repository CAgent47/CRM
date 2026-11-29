import { A1Element, css, define, html } from "../core/element.js";
import { icon } from "./icons.js";
import "./a1-button.js";

/** properties: items [{ path, label, icon }], active (path), username. Emits "logout". Page goes in the default slot. */
export class A1AppShell extends A1Element {
  static styles = css`
    :host { display: block; min-height: 100vh; }
    .shell { display: grid; grid-template-columns: 15rem minmax(0, 1fr); min-height: 100vh; }
    aside { background: var(--ink); color: #dfe5f7; display: flex; flex-direction: column; padding: var(--space-4) var(--space-3);
      position: sticky; top: 0; height: 100vh; }
    .brand { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3) var(--space-5);
      color: #fff; font-weight: 800; font-size: var(--fs-lg); }
    .mark { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 9px 9px 9px 2px; background: var(--primary); }
    nav { display: flex; flex-direction: column; gap: 2px; flex: 1; overflow: auto; }
    nav a { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3);
      color: inherit; text-decoration: none; border-radius: var(--radius-sm); font-weight: 500; }
    nav a:hover { background: var(--ink-soft); }
    nav a[aria-current="page"] { background: var(--primary); color: #fff; font-weight: 700; }
    .me { border-block-start: 1px solid var(--ink-soft); padding: var(--space-3) var(--space-2) 0; display: flex;
      align-items: center; justify-content: space-between; gap: var(--space-2); font-size: var(--fs-sm); }
    .me button { display: inline-flex; border: 0; background: transparent; color: inherit; cursor: pointer; padding: var(--space-2);
      border-radius: var(--radius-sm); }
    .me button:hover { background: var(--ink-soft); }
    .content { min-width: 0; display: flex; flex-direction: column; }
    .top { display: none; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--ink); color: #fff; }
    .top button { display: inline-flex; border: 0; background: transparent; color: inherit; cursor: pointer; padding: var(--space-1); }
    main { padding: var(--space-5); max-width: 78rem; width: 100%; }
    .scrim { display: none; }

    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      .top { display: flex; }
      aside { position: fixed; inset-block: 0; inset-inline-start: 0; width: 15rem; z-index: 20;
        transform: translateX(100%); transition: transform .2s; }
      :host-context([dir="ltr"]) aside { transform: translateX(-100%); }
      .shell.open aside { transform: none; }
      .shell.open .scrim { display: block; position: fixed; inset: 0; background: rgb(20 33 77 / .45); z-index: 10; }
      main { padding: var(--space-4); }
    }
  `;

  get items() { return this._items ?? []; }
  set items(v) { this._items = v; if (this._mounted) this.render(); }
  get active() { return this._active ?? ""; }
  set active(v) { this._active = v; if (this._mounted) this.render(); }
  get username() { return this._username ?? ""; }
  set username(v) { this._username = v; if (this._mounted) this.render(); }

  template() {
    const current = this.items.find((i) => i.path === this.active);
    return html`<div class="shell" id="shell">
      <div class="scrim" id="scrim"></div>
      <aside>
        <div class="brand"><span class="mark">${icon("sms", 18)}</span><span>A1 CRM</span></div>
        <nav aria-label="منوی اصلی">${this.items.map((i) => html`<a href="#/${i.path}" ${i.path === this.active ? html`aria-current="page"` : ""}>${icon(i.icon)}<span>${i.label}</span></a>`)}</nav>
        <div class="me"><span>${this.username}</span><button type="button" id="logout" aria-label="خروج" title="خروج">${icon("logout", 18)}</button></div>
      </aside>
      <div class="content">
        <div class="top"><button type="button" id="menu" aria-label="منو">${icon("menu", 24)}</button><strong>${current?.label ?? "A1 CRM"}</strong></div>
        <main><slot></slot></main>
      </div>
    </div>`;
  }

  rendered() {
    const shell = this.$("#shell");
    const toggle = (open) => shell.classList.toggle("open", open);
    this.$("#menu").addEventListener("click", () => toggle(true));
    this.$("#scrim").addEventListener("click", () => toggle(false));
    this.$("nav").addEventListener("click", () => toggle(false));
    this.$("#logout").addEventListener("click", () => this.emit("logout"));
  }
}
define("a1-app-shell", A1AppShell);
