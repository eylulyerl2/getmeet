// Helpers for dates and times.
// The API always uses ISO strings in UTC; the user always sees local time.

// "2026-12-03" + "10:00" (local time) -> "2026-12-03T07:00:00.000Z"
export function toIso(date, time) {
  return new Date(date + "T" + time).toISOString();
}

function pad(number) {
  return String(number).padStart(2, "0");
}

// ISO string -> "2026-12-03" in local time (for <input type="date">)
export function toDateInput(iso) {
  const d = new Date(iso);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

// ISO string -> "10:00" in local time (for <input type="time">)
export function toTimeInput(iso) {
  const d = new Date(iso);
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

// ISO string -> "Thu, 3 Dec 2026"
export function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Two ISO strings -> "10:00 - 11:00"
export function formatTimeRange(startIso, endIso) {
  return toTimeInput(startIso) + " - " + toTimeInput(endIso);
}