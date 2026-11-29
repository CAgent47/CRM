import { api } from "../api/index.js";
import "../components/a1-button.js";
import "../components/a1-input.js";
import { A1Element, css, define, html } from "../core/element.js";
import { messageFor } from "../core/errors.js";
import * as session from "../core/session.js";
import { icon } from "../components/icons.js";

export class A1LoginPage extends A1Element {
  static attrs = { notice: "" };
  static styles = css`
    :host { display: grid; place-items: center; min-height: 100vh; padding: var(--space-4);
      background: linear-gradient(160deg, var(--ink) 0 42%, var(--bg) 42%); }
    .card { width: min(24rem, 100%); background: var(--surface); border-radius: var(--radius); padding: var(--space-6);
      box-shadow: var(--shadow-pop); }
    .brand { display: flex; align-items: center; gap: var(--space-3); margin-block-end: var(--space-5); color: var(--ink);
      font-weight: 800; font-size: var(--fs-xl); }
    .mark { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 11px 11px 11px 2px;
      background: var(--primary); color: #fff; }
    .stack { display: grid; gap: var(--space-4); }
    .msg { font-size: var(--fs-sm); padding: var(--space-3); border-radius: var(--radius-sm); }
    .error { background: var(--danger-tint); color: var(--danger); }
    .hint { background: var(--info-tint); color: var(--info); }
  `;

  template() {
    return html`<div class="card">
      <div class="brand"><span class="mark">${icon("sms", 22)}</span>A1 CRM</div>
      <div class="stack">
        ${this.notice ? html`<div class="msg error" role="alert">${this.notice}</div>` : ""}
        <a1-input id="user" label="نام کاربری" dir="ltr" required></a1-input>
        <a1-input id="pass" label="گذرواژه" type="password" dir="ltr" required></a1-input>
        <div class="msg error" id="error" role="alert" hidden></div>
        <a1-button id="go">ورود</a1-button>
        ${api.mode === "mock" ? html`<div class="msg hint">حالت نمایشی (بدون بک‌اند): admin / admin  یا  oper / oper</div>` : ""}
      </div>
    </div>`;
  }

  rendered() {
    const submit = () => this.submit();
    this.$("#go").addEventListener("click", submit);
    this.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    this.$("#user").focus();
  }

  async submit() {
    const user = this.$("#user"), pass = this.$("#pass"), button = this.$("#go"), error = this.$("#error");
    error.hidden = true;
    user.error = user.value.trim() ? null : "نام کاربری را وارد کنید.";
    pass.error = pass.value ? null : "گذرواژه را وارد کنید.";
    if (user.error || pass.error) return;
    button.loading = true;
    try {
      session.save(await api.auth.login(user.value.trim(), pass.value));
      this.emit("a1-logged-in");
    } catch (e) {
      error.textContent = messageFor(e);
      error.hidden = false;
    } finally {
      button.loading = false;
    }
  }
}
define("a1-login-page", A1LoginPage);
