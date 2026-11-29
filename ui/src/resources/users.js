import { ROLE, toOptions } from "./enums.js";

export default {
  key: "users", pk: "user_id", permission: "users",
  title: "کاربران", singular: "کاربر", createLabel: "کاربر جدید",
  operations: ["create", "update", "delete"], search: true,
  columns: [
    { key: "username", label: "نام کاربری", type: "phone" },
    { key: "user_role", label: "نقش", type: "badge", map: ROLE },
    { key: "is_active", label: "وضعیت", render: (r) => (r.is_active ? "فعال" : "غیرفعال") },
  ],
  fields: [
    { name: "username", label: "نام کاربری", dir: "ltr", required: true, hint: "حروف انگلیسی، عدد، نقطه و خط تیره (حداقل ۳ نویسه)" },
    { name: "password", label: "گذرواژه", type: "password", dir: "ltr", required: true, omitEmpty: true,
      requiredModes: ["create"], hint: "حداقل ۸ نویسه. هنگام ویرایش، خالی بگذارید تا تغییر نکند." },
    { name: "user_role", label: "نقش", type: "select", required: true, options: () => toOptions(ROLE) },
    { name: "is_active", label: "وضعیت", type: "select", parse: "bool", required: true,
      options: () => [{ value: "true", label: "فعال" }, { value: "false", label: "غیرفعال" }] },
  ],
  defaults: { user_role: "operator", is_active: "true" },
};
