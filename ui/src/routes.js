// Navigation + which page element each route renders. Resource routes are generic and carry a definition key.
export const ROUTES = [
  { path: "dashboard", label: "داشبورد", icon: "dashboard", permission: "dashboard:read", page: "a1-dashboard-page" },
  { path: "customers", label: "مشتریان", icon: "customers", permission: "customers:read", resource: "customers" },
  { path: "invoices", label: "فاکتورها", icon: "invoices", permission: "invoices:read", resource: "invoices" },
  { path: "payments", label: "پرداخت‌ها", icon: "payments", permission: "payments:read", resource: "payments" },
  { path: "checks", label: "چک‌ها", icon: "checks", permission: "checks:read", resource: "checks" },
  { path: "sms", label: "پیامک", icon: "sms", permission: "sms:read", page: "a1-sms-page" },
  { path: "users", label: "کاربران", icon: "users", permission: "users:read", resource: "users" },
];
