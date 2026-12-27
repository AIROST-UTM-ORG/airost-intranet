import { useEffect, useRef, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import { FiCalendar } from "react-icons/fi";
import { calendarDate, formatCalendarDate, pickerDate, todayInKualaLumpur } from "../calendarDate";

const pickerValue = (value) => ({
  startDate: calendarDate(value),
  endDate: calendarDate(value),
});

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
  const [saveFailed, setSaveFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    setDateValue(pickerValue(value));
    setError("");
    setSaveFailed(false);
  }, [value]);

  const formatted = formatCalendarDate(dateValue.startDate, "d MMM yyyy");

  const effectiveMinDate = pickerDate(disallowPast ? todayInKualaLumpur() : minDate);

  const saveDate = async (nextValue) => {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setError("");
    setSaveFailed(false);
    setDateValue(pickerValue(nextValue));
    try {
      await onTaskUpdate(field, nextValue);
      setIsEditing(false);
    } catch (requestError) {
      setSaveFailed(true);
      setError(requestError?.response?.data?.error?.message ||
        requestError?.response?.data?.message || "Could not save the date. Please try again.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-xs text-neutral-400">{label}</span>}
      {isEditing ? (
        <div
          className="w-52"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !saving.current) {
              setError("");
              setDateValue(pickerValue(value));
              setIsEditing(false);
            }
          }}
        >
          <div className="flex items-center gap-1">
            <div className={`flex-1 min-w-0 ${isSaving ? "pointer-events-none opacity-60" : ""}`} aria-busy={isSaving}>
              <Datepicker
                asSingle
                useRange={false}
                value={dateValue}
                id={id}
                placeholder={placeholder}
                minDate={effectiveMinDate}
                maxDate={pickerDate(maxDate)}
                onChange={(nextDate) => {
                  if (saving.current) return;
                  setSaveFailed(false);
                  const nextValue = calendarDate(nextDate?.startDate);
                  const min = disallowPast ? todayInKualaLumpur() : calendarDate(minDate);
                  const max = calendarDate(maxDate);

                  if (disallowPast && nextValue && nextValue < min) {
                    setError("Start date cannot be in the past.");
                    return;
                  }
                  if (nextValue && min && nextValue < min) {
                    setError("Due date cannot be before start date.");
                    return;
                  }
                  if (nextValue && max && nextValue > max) {
                    setError("Start date cannot be after due date.");
                    return;
                  }

                  saveDate(nextValue);
                }}
                inputClassName="text-xs w-full bg-neutral-800 text-white border border-neutral-600 rounded pl-2.5 pr-8 py-1 focus:outline-none focus:border-violet-400"
                containerClassName="relative task-datepicker"
                popoverDirection="down"
              />
            </div>
            <button
              type="button"
              aria-label="Cancel date edit"
              disabled={isSaving}
              onClick={() => {
                setError("");
                setDateValue(pickerValue(value));
                setIsEditing(false);
              }}
              className="text-xs text-neutral-400 hover:text-neutral-200 px-1"
            >
              ×
            </button>
          </div>
          {isSaving && <p role="status" className="text-xs text-neutral-400 mt-1">Saving date…</p>}
          {error && <p role="alert" className="text-xs text-red-400 mt-1">{error}</p>}
          {saveFailed && (
            <button type="button" className="text-xs text-violet-300 underline"
              onClick={() => saveDate(dateValue.startDate)}>
              Retry save
            </button>
          )}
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
