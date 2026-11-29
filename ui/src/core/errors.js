// Backend error codes -> user-facing Persian messages. Unknown codes fall back to the server message.
const MESSAGES = {
  invalid_credentials: "نام کاربری یا گذرواژه درست نیست.",
  invalid_token: "نشست شما منقضی شده است. دوباره وارد شوید.",
  forbidden: "اجازه‌ی انجام این کار را ندارید.",
  duplicate: "این مقدار قبلاً ثبت شده است (مثلاً شماره تلفن تکراری).",
  in_use: "این مورد در بخش‌های دیگر استفاده شده و حذف نمی‌شود.",
  invalid_reference: "مورد انتخاب‌شده وجود ندارد.",
  overpayment: "مبلغ پرداخت از مانده‌ی فاکتور بیشتر است.",
  invoice_not_payable: "فقط فاکتورهای صادرشده یا نیمه‌پرداخت‌شده پرداخت می‌پذیرند.",
  invoice_cancelled: "فاکتور لغوشده قابل ویرایش نیست.",
  total_below_paid: "مبلغ کل نمی‌تواند از مبلغ پرداخت‌شده کمتر باشد.",
  has_payments: "فاکتوری که پرداخت دارد پیش‌نویس یا لغو نمی‌شود.",
  status_is_derived: "این وضعیت به‌صورت خودکار از روی پرداخت‌ها تعیین می‌شود.",
  check_final: "چکِ وصول‌شده یا برگشتی دیگر تغییر نمی‌کند.",
  last_admin: "دست‌کم یک مدیر فعال باید باقی بماند.",
  customer_has_no_phone: "این مشتری شماره تلفن ندارد.",
  backend_disabled: "بک‌اند در حالت نمایشی غیرفعال است.",
  network: "ارتباط با برنامه برقرار نشد.",
};

export class ApiError extends Error {
  constructor({ code = "error", message = "", details = {}, status = 0 } = {}) {
    super(message);
    this.code = code; this.details = details; this.status = status;
  }
  get fieldErrors() {
    return Object.fromEntries((this.details.fields ?? []).map((f) => [f.field, f.message]));
  }
}

export const messageFor = (error) =>
  MESSAGES[error?.code] ?? (error?.code === "validation_error" ? "برخی فیلدها معتبر نیستند." : error?.message || "خطای ناشناخته.");
