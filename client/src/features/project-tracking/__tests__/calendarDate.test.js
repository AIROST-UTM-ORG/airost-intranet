import { calendarDate, formatCalendarDate, pickerDate, todayInKualaLumpur } from "../components/calendarDate";
import { format } from "date-fns";

test.each([
  ["2026-12-27T15:59:59.999Z", "2026-12-27"],
  ["2026-12-27T16:00:00.000Z", "2026-12-28"],
])("uses the Kuala Lumpur day at %s", (instant, expected) => {
  expect(todayInKualaLumpur(new Date(instant))).toBe(expected);
});

test("preserves the calendar day of legacy UTC dates in the picker and display", () => {
  const value = "2026-12-28T00:00:00.000Z";
  expect(calendarDate(value)).toBe("2026-12-28");
  expect(format(pickerDate(value), "yyyy-MM-dd")).toBe("2026-12-28");
  expect(formatCalendarDate(value, "dd/MM/yyyy")).toBe("28/12/2026");
  expect(calendarDate("2026-02-30")).toBeNull();
});
