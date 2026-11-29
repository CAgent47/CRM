import { A1Element, css, define, html } from "../core/element.js";

export class A1Dialog extends A1Element {
  static attrs = { heading: "" };
  static styles = css`
    dialog { width: min(34rem, calc(100vw - 2rem)); max-height: calc(100vh - 2rem); padding: 0; border: 0;
      border-radius: var(--radius); background: var(--surface); color: var(--text); box-shadow: var(--shadow-pop); }
    dialog::backdrop { background: rgb(20 33 77 / .45); }
    header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3);
      padding: var(--space-4) var(--space-5); border-block-end: 1px solid var(--border); }
    h2 { margin: 0; font-size: var(--fs-lg); }
    .close { border: 0; background: transparent; font-size: 1.5rem; line-height: 1; cursor: pointer; color: var(--muted);
      border-radius: var(--radius-sm); padding: 0 var(--space-2); }
    .close:hover { background: var(--neutral-tint); }
    .body { padding: var(--space-5); overflow: auto; max-height: calc(100vh - 12rem); }
    footer { display: flex; gap: var(--space-3); padding: var(--space-4) var(--space-5); border-block-start: 1px solid var(--border);
      background: var(--bg); border-end-start-radius: var(--radius); border-end-end-radius: var(--radius); }
    footer:not(:has(::slotted(*))) { display: none; }
  `;

  attributeChangedCallback(name, oldValue, newValue) {
    if (name === "heading" && this._mounted) { const h = this.$("h2"); if (h) h.textContent = newValue ?? ""; }
  }

  get isOpen() { return Boolean(this.$("dialog")?.open); }
  open() { const d = this.$("dialog"); typeof d.showModal === "function" ? d.showModal() : d.setAttribute("open", ""); }
  close() { const d = this.$("dialog"); typeof d.close === "function" ? d.close() : d.removeAttribute("open"); }

  template() {
    return html`<dialog aria-labelledby="title">
      <header><h2 id="title">${this.heading}</h2><button class="close" type="button" aria-label="بستن">×</button></header>
      <div class="body"><slot></slot></div>
      <footer><slot name="footer"></slot></footer>
    </dialog>`;
  }

  rendered() {
    const dialog = this.$("dialog");
    this.$(".close").addEventListener("click", () => this.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) this.close(); });   // backdrop click
    dialog.addEventListener("close", () => this.emit("a1-close"));
  }
}
define("a1-dialog", A1Dialog);

/** Promise-based confirmation, e.g. before deleting. Resolves true/false. */
export function confirmDialog({ title = "تأیید", message, confirmLabel = "تأیید", danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("a1-dialog");
    dialog.heading = title;
    dialog.innerHTML = `<p style="margin:0;line-height:1.9"></p>
      <div slot="footer"><a1-button id="ok"></a1-button><a1-button id="no" variant="secondary">انصراف</a1-button></div>`;
    dialog.querySelector("p").textContent = message;
    const ok = dialog.querySelector("#ok");
    ok.textContent = confirmLabel;
    ok.variant = danger ? "danger" : "primary";
    let answer = false;
    ok.addEventListener("click", () => { answer = true; dialog.close(); });
    dialog.querySelector("#no").addEventListener("click", () => dialog.close());
    dialog.addEventListener("a1-close", () => { dialog.remove(); resolve(answer); });
    document.body.append(dialog);
    queueMicrotask(() => dialog.open());
  });
}
