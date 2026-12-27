import { format, isValid, parseISO } from "date-fns";

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kuala_Lumpur",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const todayInKualaLumpur = (now = new Date()) => {
  const parts = Object.fromEntries(formatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

// Stored task dates represent UTC calendar dates, including legacy ISO responses.
export const calendarDate = (value) => {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  const day = text.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const parsed = new Date(day + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : null;
};

export const pickerDate = (value) => {
  const day = calendarDate(value);
  if (!day) return undefined;
  const date = parseISO(day);
  return isValid(date) ? date : undefined;
};

export const formatCalendarDate = (value, pattern) => {
  const date = pickerDate(value);
  return date ? format(date, pattern) : "";
};
