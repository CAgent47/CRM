import { api } from "../api/index.js";
import "../components/a1-button.js";
import "../components/a1-data-table.js";
import { confirmDialog } from "../components/a1-dialog.js";
import "../components/a1-dialog.js";
import "../components/a1-form.js";
import "../components/a1-input.js";
import { toast } from "../components/a1-toast.js";
import { A1Element, css, define, html } from "../core/element.js";
import { ApiError, messageFor } from "../core/errors.js";
import { can } from "../core/session.js";
import { invalidate, labelOf, options, preload } from "../resources/refs.js";

const PAGE_SIZE = 20;

/** One generic list + create/edit/delete screen, driven entirely by a resource definition (see /resources). */
export class A1ResourcePage extends A1Element {
  static styles = css`
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3);
      margin-block-end: var(--space-4); }
    h1 { margin: 0; font-size: var(--fs-xl); color: var(--ink); }
    .tools { display: flex; flex: 1 1 22rem; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--space-3); }
    .search { flex: 0 1 16rem; min-width: 0; }
    .form-error { margin-block-start: var(--space-3); color: var(--danger); font-size: var(--fs-sm); }
  `;

  get def() { return this._def; }
  set def(value) { this._def = value; this._state = { q: "", offset: 0 }; if (this._mounted) this.render(); }

  has(op) { return this.def.operations.includes(op); }
  allowed(op) { return can(`${this.def.permission}:${op === "delete" ? "delete" : "write"}`); }

  template() {
    const d = this.def;
    if (!d) return html``;
    return html`
      <div class="head">
        <h1>${d.title}</h1>
        <div class="tools">
          ${d.search ? html`<a1-input class="search" type="search" label="جستجو" hide-label placeholder="جستجو…"></a1-input>` : ""}
          ${this.has("create") && this.allowed("create") ? html`<a1-button id="create">${d.createLabel}</a1-button>` : ""}
        </div>
      </div>
      <a1-data-table></a1-data-table>
      <a1-dialog>
        <a1-form></a1-form>
        <div class="form-error" role="alert" hidden></div>
        <div slot="footer"><a1-button id="save">ذخیره</a1-button><a1-button id="cancel" variant="secondary">انصراف</a1-button></div>
      </a1-dialog>`;
  }

  rendered() {
    const d = this.def;
    if (!d) return;
    const table = this.$("a1-data-table");
    table.columns = d.columns.map((c) => (c.ref ? { ...c, render: (row) => labelOf(c.ref, row[c.key]) } : c));
    table.limit = PAGE_SIZE;
    table.actions = [
      { id: "edit", label: "ویرایش", when: (r) => this.has("update") && this.allowed("update") && (d.canEdit?.(r) ?? true) },
      { id: "delete", label: "حذف", tone: "danger", when: (r) => this.has("delete") && this.allowed("delete") && (d.canDelete?.(r) ?? true) },
    ].filter((a) => (a.id === "edit" ? this.has("update") : this.has("delete")));

    table.addEventListener("row-action", (e) => (e.detail.action === "edit" ? this.openForm("edit", e.detail.row) : this.remove(e.detail.row)));
    table.addEventListener("page-change", (e) => { this._state.offset = e.detail.offset; this.load(); });
    this.$("#create")?.addEventListener("click", () => this.openForm("create"));
    this.$("#save").addEventListener("click", () => this.save());
    this.$("#cancel").addEventListener("click", () => this.$("a1-dialog").close());
    let timer;
    this.$(".search")?.addEventListener("a1-input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => { this._state.q = e.detail.value; this._state.offset = 0; this.load(); }, 250);
    });
    this.load();
  }

  async load() {
    const d = this.def, table = this.$("a1-data-table"), { q, offset } = this._state;
    table.loading = true;
    try {
      const page = await api[d.key].list({ q, limit: PAGE_SIZE, offset });
      await preload(page.items, d.columns);
      table.total = page.total;
      table.offset = page.offset;
      table.rows = page.items;
    } catch (error) {
      toast(messageFor(error), "danger");
    } finally {
      table.loading = false;
    }
  }

  async openForm(mode, row = null) {
    const d = this.def, form = this.$("a1-form"), dialog = this.$("a1-dialog");
    this._editing = { mode, row };
    dialog.heading = mode === "create" ? d.createLabel : `ویرایش ${d.singular}`;
    this.$(".form-error").hidden = true;
    try {
      form.fields = await Promise.all(d.fields.filter((f) => !f.modes || f.modes.includes(mode)).map(async (f) => ({
        ...f,
        required: Boolean(f.required) && (!f.requiredModes || f.requiredModes.includes(mode)),
        options: f.ref ? await options(f.ref) : typeof f.options === "function" ? f.options(mode, row) : f.options,
      })));
    } catch (error) {
      toast(messageFor(error), "danger");
      return;
    }
    form.values = mode === "edit" ? row : (d.defaults ?? {});
    form.setErrors({});
    dialog.open();
    form.controls()[0]?.focus();
  }

  async save() {
    const form = this.$("a1-form"), button = this.$("#save"), { mode, row } = this._editing, d = this.def;
    if (!form.validate()) return;
    button.loading = true;
    try {
      const payload = form.collect(mode);
      if (mode === "create") await api[d.key].create(payload); else await api[d.key].update(row[d.pk], payload);
      invalidate(d.key);
      this.$("a1-dialog").close();
      toast(mode === "create" ? `${d.singular} ثبت شد.` : `${d.singular} به‌روز شد.`, "success");
      await this.load();
    } catch (error) {
      if (error instanceof ApiError && error.code === "validation_error") form.setErrors(error.fieldErrors);
      const box = this.$(".form-error");
      box.textContent = messageFor(error);
      box.hidden = false;
    } finally {
      button.loading = false;
    }
  }

  async remove(row) {
    const d = this.def;
    if (!(await confirmDialog({ title: `حذف ${d.singular}`, message: `این ${d.singular} حذف شود؟ این کار قابل بازگشت نیست.`, confirmLabel: "حذف", danger: true }))) return;
    try {
      await api[d.key].remove(row[d.pk]);
      invalidate(d.key);
      toast(`${d.singular} حذف شد.`, "success");
      if (this.$("a1-data-table").rows.length === 1 && this._state.offset > 0) this._state.offset -= PAGE_SIZE;
      await this.load();
    } catch (error) {
      toast(messageFor(error), "danger");
    }
  }
}
define("a1-resource-page", A1ResourcePage);
