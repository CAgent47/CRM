// Display formatting. Storage and API are Gregorian/ASCII; the UI shows Persian digits and Jalali dates.
const numberFmt = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
const jalaliDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" });
const jalaliDateTime = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const EMPTY = "—";
const blank = (v) => v === null || v === undefined || v === "";

export const formatNumber = (v) => (blank(v) || Number.isNaN(Number(v)) ? EMPTY : numberFmt.format(Number(v)));
export const formatMoney = formatNumber;

export function formatDate(value) {
  if (blank(value)) return EMPTY;
  // Date-only strings are parsed at noon so time zones can never shift the day.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  return Number.isNaN(d.getTime()) ? EMPTY : jalaliDate.format(d);
}

export function formatDateTime(value) {
  const d = blank(value) ? null : new Date(value);
  return !d || Number.isNaN(d.getTime()) ? EMPTY : jalaliDateTime.format(d);
}

/** Estimated SMS segments: 160/153 chars for plain ASCII text, 70/67 once any non-ASCII char is present. */
export function smsSegments(text) {
  const length = [...text].length;
  if (length === 0) return { length, segments: 0, perSegment: 0 };
  const ascii = /^[\x00-\x7f]*$/.test(text);
  const [single, multi] = ascii ? [160, 153] : [70, 67];
  return { length, segments: length <= single ? 1 : Math.ceil(length / multi), perSegment: length <= single ? single : multi };
}
