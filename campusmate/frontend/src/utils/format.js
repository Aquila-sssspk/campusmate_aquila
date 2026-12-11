import { TIMEZONE } from "../constants/options";

// All timestamps come from the API in UTC/ISO form and are displayed in Asia/Bangkok.
const BKK_OFFSET = "+07:00"; // Thailand has no daylight saving time.

export function formatDate(value) {
  if (!value) return "No date";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TIMEZONE,
  });
}

export function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TIMEZONE,
  });
}

/** Relative description such as "in 3 days" / "2 hours ago". */
export function relativeTime(value, now = Date.now()) {
  if (!value) return "";
  const diff = new Date(value).getTime() - now;
  const abs = Math.abs(diff);
  const units = [
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
  ];
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return diff >= 0 ? "in less than a minute" : "just now";
}

/** ISO (UTC) -> "YYYY-MM-DDTHH:mm" in Bangkok time, for <input type="datetime-local">. */
export function toBangkokInput(iso) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** "YYYY-MM-DDTHH:mm" entered as Bangkok time -> ISO string with offset (or null). */
export function fromBangkokInput(local) {
  if (!local) return null;
  return `${local}:00${BKK_OFFSET}`;
}

export function formatLongToday() {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIMEZONE,
  });
}

export function initials(name = "") {
  return name.trim().charAt(0).toUpperCase() || "?";
}
