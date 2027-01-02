import React, { useId } from "react";
import { BsCalendar3 } from "react-icons/bs";
import { calendarDate, formatCalendarDate, todayInKualaLumpur } from "./calendarDate";

const CardDateBadge = ({ startDate, dueDate, today = todayInKualaLumpur(), completed = false }) => {
  const tooltipId = useId();
  const start = calendarDate(startDate);
  const due = calendarDate(dueDate);
  if (!start && !due) return null;

  const dueState = completed ? "completed" : due && due < today ? "overdue" : due === today ? "today" : "upcoming";
  const formatDay = (date, pattern) => formatCalendarDate(date, pattern);
  let label;
  if (dueState === "today") {
    label = "Due today";
  } else if (dueState === "overdue") {
    label = `Overdue: ${formatDay(due, "d MMM")}`;
  } else if (start && due) {
    if (start === due) {
      label = formatDay(start, "d MMM yyyy");
    } else if (start.slice(0, 7) === due.slice(0, 7)) {
      label = `${formatDay(start, "d")} – ${formatDay(due, "d MMM")}`;
    } else {
      const sameYear = start.slice(0, 4) === due.slice(0, 4);
      label = `${formatDay(start, sameYear ? "d MMM" : "d MMM yyyy")} – ${formatDay(due, sameYear ? "d MMM" : "d MMM yyyy")}`;
    }
  } else {
    label = start ? `Start: ${formatDay(start, "d MMM")}` : `Due: ${formatDay(due, "d MMM")}`;
  }

  const fullDates = [
    start && `Start: ${formatDay(start, "EEEE, d MMMM yyyy")}`,
    due && `${dueState === "overdue" ? "Overdue" : "Due"}: ${formatDay(due, "EEEE, d MMMM yyyy")}`,
  ].filter(Boolean).join("; ");

  return (
    <span className="group relative inline-flex min-w-0 max-w-full" tabIndex={0} aria-describedby={tooltipId}>
      <span className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-neutral-900 p-1 text-xs ${dueState === "overdue" ? "text-red-400" : dueState === "today" ? "text-amber-400" : "text-neutral-400"}`}>
        <BsCalendar3 className="shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span id={tooltipId} role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-20 mb-1 hidden w-max max-w-[min(18rem,75vw)] rounded bg-neutral-950 px-2 py-1 text-xs text-neutral-100 shadow-lg group-hover:block group-focus:block">
        {fullDates}
      </span>
    </span>
  );
};

export default CardDateBadge;
