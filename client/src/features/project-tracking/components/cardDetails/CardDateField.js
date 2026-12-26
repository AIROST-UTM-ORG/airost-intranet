import { useEffect, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import { FiCalendar } from "react-icons/fi";
import { format, isValid, parseISO, startOfDay, startOfToday } from "date-fns";

const pickerValue = (value) => ({
  startDate: value ?? null,
  endDate: value ?? null,
});

const formatDateValue = (value) => {
  if (!value) return "";
  const parsed = typeof value === "string" ? parseISO(value) : new Date(value);
  return isValid(parsed) ? format(parsed, "d MMM yyyy") : "";
};

const toDateOrUndefined = (value) => {
  if (!value) return undefined;
  const parsed = typeof value === "string" ? parseISO(value) : new Date(value);
  return isValid(parsed) ? parsed : undefined;
};

export default function CardDateField({
  field,
  label,
  icon,
  value,
  id,
  onTaskUpdate,
  emptyText = "Set date",
  placeholder = "YYYY-MM-DD",
  minDate,
  maxDate,
  disallowPast = false,
}) {
  const [dateValue, setDateValue] = useState(() => pickerValue(value));
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDateValue(pickerValue(value));
    setError("");
  }, [value]);

  const formatted = formatDateValue(dateValue.startDate);

  const effectiveMinDate = disallowPast ? startOfToday() : toDateOrUndefined(minDate);

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-xs text-neutral-400">{label}</span>}
      {isEditing ? (
        <div
          className="w-52"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setError("");
              setIsEditing(false);
            }
          }}
        >
          <div className="flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <Datepicker
                asSingle
                useRange={false}
                value={dateValue}
                id={id}
                placeholder={placeholder}
                minDate={effectiveMinDate}
                maxDate={toDateOrUndefined(maxDate)}
                onChange={(nextDate) => {
                  const nextValue = nextDate?.startDate ?? null;
                  const parsedNext = toDateOrUndefined(nextValue);
                  const parsedMin = effectiveMinDate;
                  const parsedMax = toDateOrUndefined(maxDate);

                  if (disallowPast && parsedNext && startOfDay(parsedNext) < startOfToday()) {
                    setError("Start date cannot be in the past.");
                    return;
                  }
                  if (parsedNext && parsedMin && startOfDay(parsedNext) < startOfDay(parsedMin)) {
                    setError("Due date cannot be before start date.");
                    return;
                  }
                  if (parsedNext && parsedMax && startOfDay(parsedNext) > startOfDay(parsedMax)) {
                    setError("Start date cannot be after due date.");
                    return;
                  }

                  setError("");
                  setDateValue(pickerValue(nextValue));
                  onTaskUpdate(field, nextValue);
                  setIsEditing(false);
                }}
                inputClassName="text-xs w-full bg-neutral-800 text-white border border-neutral-600 rounded pl-2.5 pr-8 py-1 focus:outline-none focus:border-violet-400"
                containerClassName="relative task-datepicker"
                popoverDirection="down"
              />
            </div>
            <button
              type="button"
              aria-label="Cancel date edit"
              onClick={() => {
                setError("");
                setIsEditing(false);
              }}
              className="text-xs text-neutral-400 hover:text-neutral-200 px-1"
            >
              ×
            </button>
          </div>
          {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          className="flex items-center gap-2 text-sm text-left rounded px-1.5 py-0.5 -ml-1.5 hover:bg-neutral-700/50 transition-colors cursor-pointer"
        >
          {icon || <FiCalendar className="text-neutral-400 text-sm shrink-0" />}
          <span className={formatted ? "text-neutral-200" : "text-neutral-500"}>
            {formatted || emptyText}
          </span>
        </button>
      )}
    </div>
  );
}
