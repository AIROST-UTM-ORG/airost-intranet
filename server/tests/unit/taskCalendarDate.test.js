const { isCalendarDate, storedCalendarDate, todayInKualaLumpur } = require("../../src/features/projects/utils/calendarDate");
const { assertStartDateNotInPast, assertTaskDateRange } = require("../../src/features/projects/utils/assert");
const { validateUpdateTask } = require("../../src/features/projects/project.validation");
const { valuesAreEqual, generateChangeDescription } = require("../../src/features/projects/services/history.service");

describe("task calendar dates", () => {
  afterEach(() => jest.useRealTimers());

  test.each([
    ["2026-12-27T15:59:59.999Z", "2026-12-27"],
    ["2026-12-27T16:00:00.000Z", "2026-12-28"],
    ["2026-12-28T08:00:00.000Z", "2026-12-28"],
  ])("uses the Kuala Lumpur day at %s", (instant, expected) => {
    expect(todayInKualaLumpur(new Date(instant))).toBe(expected);
  });

  test("rejects yesterday after Kuala Lumpur midnight", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-27T17:00:00Z"));
    expect(() => assertStartDateNotInPast("2026-12-27")).toThrow();
    expect(() => assertStartDateNotInPast("2026-12-28")).not.toThrow();
    expect(() => assertStartDateNotInPast(new Date("2026-12-28T00:00:00Z"))).not.toThrow();
  });

  test.each(["2025-02-29", "2026-04-31", "2026-13-01", "2026-1-01", "2026-12-28T00:00:00Z", "", 123])(
    "rejects non-calendar input %s", (value) => {
      expect(isCalendarDate(value)).toBe(false);
      expect(() => validateUpdateTask({ body: { projectId: 1, tasks: { task_id: "t", startDate: value } } })).toThrow();
    },
  );

  test("compares stored dates and renders history as calendar days", () => {
    expect(isCalendarDate("2024-02-29")).toBe(true);
    const stored = new Date("2026-12-28T00:00:00Z");
    expect(storedCalendarDate(stored)).toBe("2026-12-28");
    expect(valuesAreEqual(stored, "2026-12-28", "startDate")).toBe(true);
    expect(generateChangeDescription("startDate", null, stored, "updated")).toBe("Start date set to 2026-12-28");
    expect(() => assertTaskDateRange([{ startDate: stored, dueDate: "2026-12-27" }])).toThrow();
  });
});
