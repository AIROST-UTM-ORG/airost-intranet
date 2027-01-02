import { render, screen } from "@testing-library/react";
import CardDateBadge from "../components/CardDateBadge";

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});

afterEach(() => jest.useRealTimers());

test.each([
  ["2026-12-27", "2026-12-28", "27 – 28 Dec", "Start: Sunday, 27 December 2026; Due: Monday, 28 December 2026"],
  ["2026-12-31", "2027-01-02", "31 Dec 2026 – 2 Jan 2027", "Start: Thursday, 31 December 2026; Due: Saturday, 2 January 2027"],
  ["2026-11-30", "2026-12-02", "30 Nov – 2 Dec", "Start: Monday, 30 November 2026; Due: Wednesday, 2 December 2026"],
  ["2026-12-27", "2026-12-27", "27 Dec 2026", "Start: Sunday, 27 December 2026; Due: Sunday, 27 December 2026"],
  ["2026-12-27T00:00:00.000Z", null, "Start: 27 Dec", "Start: Sunday, 27 December 2026"],
  [null, "2026-12-28", "Due: 28 Dec", "Due: Monday, 28 December 2026"],
])("renders %s and %s with full date information", (startDate, dueDate, label, fullDate) => {
  render(<CardDateBadge startDate={startDate} dueDate={dueDate} />);
  const badge = screen.getByText(label).closest('[tabindex="0"]');
  expect(badge).toHaveAccessibleDescription(fullDate);
});

test("omits the badge when neither date is available", () => {
  const { container } = render(<CardDateBadge startDate={null} dueDate={null} />);
  expect(container).toBeEmptyDOMElement();
});

test("highlights dates due today and overdue in Kuala Lumpur time", () => {
  jest.setSystemTime(new Date("2026-12-26T16:30:00Z"));
  const { rerender } = render(<CardDateBadge startDate="2026-12-24" dueDate="2026-12-27" />);
  expect(screen.getByText("Due today")).toHaveClass("truncate");
  expect(screen.getByText("Due today").parentElement).toHaveClass("text-amber-400");
  rerender(<CardDateBadge startDate="2026-12-24" dueDate="2026-12-25" />);
  const overdue = screen.getByText("Overdue: 25 Dec");
  expect(overdue.parentElement).toHaveClass("text-red-400");
  expect(overdue.closest('[tabindex="0"]')).toHaveAccessibleDescription(
    expect.stringContaining("Overdue: Friday, 25 December 2026")
  );
});

test("keeps completed tasks neutral after their due date", () => {
  render(<CardDateBadge startDate="2025-12-20" dueDate="2025-12-25" completed />);
  expect(screen.getByText("20 – 25 Dec").parentElement).toHaveClass("text-neutral-400");
  expect(screen.getByText(/Due: Thursday, 25 December 2025/)).toBeInTheDocument();
});
