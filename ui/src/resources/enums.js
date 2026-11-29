// Labels/tones for the fixed value sets. Keys MUST equal the backend values:
// tests/test_ui_contract.py fails when they drift apart.
export const INVOICE_STATUS = {
  draft: { label: "پیش‌نویس", tone: "neutral" },
  issued: { label: "صادر شده", tone: "info" },
  partially_paid: { label: "پرداخت ناقص", tone: "warning" },
  paid: { label: "پرداخت شده", tone: "success" },
  cancelled: { label: "لغو شده", tone: "danger" },
};

export const PAYMENT_METHOD = {
  cash: { label: "نقد", tone: "neutral" },
  card: { label: "کارت", tone: "neutral" },
  transfer: { label: "انتقال بانکی", tone: "neutral" },
  check: { label: "چک", tone: "neutral" },
};

export const CHECK_STATUS = {
  pending: { label: "در انتظار", tone: "warning" },
  cleared: { label: "وصول شده", tone: "success" },
  bounced: { label: "برگشتی", tone: "danger" },
  cancelled: { label: "لغو شده", tone: "neutral" },
};

export const ROLE = {
  admin: { label: "مدیر سیستم", tone: "info" },
  manager: { label: "مدیر", tone: "info" },
  operator: { label: "اپراتور", tone: "neutral" },
};

export const MESSAGE_STATUS = {
  queued: { label: "در صف", tone: "warning" },
  sent: { label: "ارسال شد", tone: "success" },
  failed: { label: "ناموفق", tone: "danger" },
};

export const toOptions = (map, only) =>
  Object.entries(map).filter(([value]) => !only || only.includes(value)).map(([value, { label }]) => ({ value, label }));
