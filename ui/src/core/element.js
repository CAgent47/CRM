// Base class + tiny html helper shared by every component.
// Each component renders into its own shadow root, so its CSS cannot leak out or be overridden by
// page styles; the only inputs are attributes/properties and the design tokens (CSS variables).

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

class Safe { constructor(text) { this.text = text; } toString() { return this.text; } }
/** Mark a string as already-safe HTML. */
export const raw = (text) => new Safe(text);

/** Tagged template: interpolated values are escaped unless they come from html``/raw(). */
export function html(strings, ...values) {
  const part = (v) => (v instanceof Safe ? v.text : Array.isArray(v) ? v.map(part).join("")
    : v === null || v === undefined || v === false ? "" : esc(v));
  return new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ""), ""));
}

export const css = (strings, ...values) => String.raw({ raw: strings }, ...values);

export const BASE_CSS = css`
  :host { display: block; font: inherit; color: inherit; }
  :host([hidden]) { display: none !important; }
  *, *::before, *::after { box-sizing: border-box; }
  button, input, select, textarea { font: inherit; color: inherit; }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  [hidden] { display: none !important; }
`;

const sheetCache = new Map();
function adopt(root, texts) {
  const canAdopt = typeof CSSStyleSheet === "function" && "adoptedStyleSheets" in root
    && typeof CSSStyleSheet.prototype.replaceSync === "function";
  if (canAdopt) {
    root.adoptedStyleSheets = texts.map((text) => {
      if (!sheetCache.has(text)) { const s = new CSSStyleSheet(); s.replaceSync(text); sheetCache.set(text, s); }
      return sheetCache.get(text);
    });
  } else {                                       // older engines / test DOMs
    for (const text of texts) { const el = document.createElement("style"); el.textContent = text; root.append(el); }
  }
}

export class A1Element extends HTMLElement {
  /** CSS for this component (appended after BASE_CSS). */
  static styles = "";
  /** Observed attributes with defaults: { variant: "primary" }. Exposed as reflecting properties. */
  static attrs = {};
  /** Boolean attributes: ["disabled"]. */
  static flags = [];

  static get observedAttributes() { return [...Object.keys(this.attrs), ...this.flags]; }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    adopt(this.shadowRoot, [BASE_CSS, this.constructor.styles]);
  }

  connectedCallback() { if (!this._mounted) { this._mounted = true; this.render(); this.mounted?.(); } }
  attributeChangedCallback(_name, oldValue, newValue) { if (this._mounted && oldValue !== newValue) this.render(); }

  template() { return html``; }
  render() {
    // Keep adopted/injected <style> nodes, replace everything else.
    for (const node of [...this.shadowRoot.children]) if (node.localName !== "style") node.remove();
    const tpl = document.createElement("template");
    tpl.innerHTML = this.template().text;
    this.shadowRoot.append(tpl.content);
    this.rendered?.();
  }

  $(selector) { return this.shadowRoot.querySelector(selector); }
  $$(selector) { return [...this.shadowRoot.querySelectorAll(selector)]; }
  emit(name, detail) { this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true })); }
}

/** Register a component and generate reflecting accessors for its attrs/flags. */
export function define(tag, cls) {
  for (const [name, fallback] of Object.entries(cls.attrs)) {
    if (!Object.getOwnPropertyDescriptor(cls.prototype, name)) {
      Object.defineProperty(cls.prototype, name, {
        get() { return this.getAttribute(name) ?? fallback; },
        set(v) { v === null || v === undefined ? this.removeAttribute(name) : this.setAttribute(name, v); },
      });
    }
  }
  for (const name of cls.flags) {
    Object.defineProperty(cls.prototype, name, {
      get() { return this.hasAttribute(name); },
      set(v) { this.toggleAttribute(name, Boolean(v)); },
    });
  }
  if (!customElements.get(tag)) customElements.define(tag, cls);
  return cls;
}
