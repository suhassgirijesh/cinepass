export function formatShowDate(date) {
  if (!date) return "";
  const value = new Date(`${date}T00:00:00+05:30`);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(value);
}

export function formatShowDateLong(date) {
  if (!date) return "";
  const value = new Date(`${date}T00:00:00+05:30`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(value);
}

export function dateTimeInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

export function dateTimeInputToIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function showBookingStatus(show, now = Date.now()) {
  if (!show?.is_active) return "inactive";
  const opensAt = show.booking_opens_at ? new Date(show.booking_opens_at).getTime() : null;
  const closesAt = show.booking_closes_at ? new Date(show.booking_closes_at).getTime() : null;
  if (opensAt !== null && now < opensAt) return "upcoming";
  if (closesAt !== null && now >= closesAt) return "closed";
  return "open";
}

export function formatScheduleTime(value, includeDate = false) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    ...(includeDate ? { dateStyle: "medium" } : {}),
    timeStyle: "short",
  }).format(date);
}

export function toTimeInputValue(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return "";
  let hours = Number(match[1]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem) {
    if (hours === 12) hours = 0;
    if (meridiem === "PM") hours += 12;
  }
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
}

export function formatShowTime(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return value || "";
  let hours = Number(match[1]);
  const minutes = match[2];
  const meridiem = match[3]?.toUpperCase();
  if (meridiem) {
    if (hours === 12) hours = 0;
    if (meridiem === "PM") hours += 12;
  }
  return `${String(hours % 12 || 12).padStart(2, "0")}:${minutes} ${hours >= 12 ? "PM" : "AM"}`;
}
