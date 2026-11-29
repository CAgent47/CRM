export default {
  key: "customers", pk: "customer_id", permission: "customers",
  title: "مشتریان", singular: "مشتری", createLabel: "مشتری جدید",
  operations: ["create", "update", "delete"], search: true,
  label: (r) => `${r.first_name} ${r.last_name}`,
  columns: [
    { key: "name", label: "نام و نام خانوادگی", render: (r) => `${r.first_name} ${r.last_name}` },
    { key: "phone", label: "تلفن", type: "phone" },
    { key: "birth_date", label: "تاریخ تولد", type: "date" },
    { key: "customer_address", label: "نشانی" },
  ],
  fields: [
    { name: "first_name", label: "نام", required: true },
    { name: "last_name", label: "نام خانوادگی", required: true },
    { name: "phone", label: "تلفن همراه", type: "tel", dir: "ltr", hint: "مثال: 09121234567" },
    { name: "birth_date", label: "تاریخ تولد", type: "date" },
    { name: "customer_address", label: "نشانی", type: "textarea", span: 2 },
  ],
};
