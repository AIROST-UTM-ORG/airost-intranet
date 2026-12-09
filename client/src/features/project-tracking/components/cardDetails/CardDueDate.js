import { useEffect, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import moment from "moment";

const pickerValue = (value) => ({
  startDate: value ?? null,
  endDate: value ?? null,
});

export default function CardDueDate({ value, id, onTaskUpdate }) {
  const [dueDate, setDueDate] = useState(() => pickerValue(value));
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => setDueDate(pickerValue(value)), [value]);

  if (isEditing) {
    return (
      <Datepicker
        asSingle
        useRange={false}
        value={dueDate}
        id={id}
        onChange={(nextDate) => {
          setDueDate(nextDate);
          onTaskUpdate("dueDate", nextDate.startDate);
          setIsEditing(false);
        }}
        inputClassName="text-xs w-full bg-neutral-800 text-white focus:outline-none"
        calendarContainerClassName="mt-2 z-50 shadow-lg rounded-lg border bg-white"
        containerClassName="relative"
        popoverDirection="down"
      />
    );
  }

  return (
    <p
      className="text-xs w-min text-neutral-100 rounded-lg p-1 bg-neutral-900 text-neutral-400"
      onClick={() => setIsEditing(true)}
    >
      {moment(dueDate.startDate).format("DD/MM/YYYY")}
    </p>
  );
}
