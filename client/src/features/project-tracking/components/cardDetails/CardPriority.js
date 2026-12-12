import { useEffect, useState } from "react";
import consts from "../../../../consts/consts";

export default function CardPriority({ value, onTaskUpdate }) {
  const [priority, setPriority] = useState(value || "low");
  const [isEditing, setIsEditing] = useState(false);
  const priorityConsts = consts.priorityConsts;

  useEffect(() => setPriority(value || "low"), [value]);

  if (isEditing) {
    return (
      <select
        aria-label="Task priority"
        className={`select select-bordered select-xs w-full max-w-xs col-span-3 ${priorityConsts[priority]?.bgColor || "bg-gray-500"}`}
        value={priority}
        onChange={(event) => {
          const nextPriority = event.target.value;
          setPriority(nextPriority);
          onTaskUpdate("priority", nextPriority);
          setIsEditing(false);
        }}
        onBlur={() => setIsEditing(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsEditing(false);
        }}
      >
        <option className="bg-neutral-800" value="low">Low</option>
        <option className="bg-neutral-800" value="medium">Medium</option>
        <option className="bg-neutral-800" value="high">High</option>
      </select>
    );
  }

  return (
    <p
      className={`text-xs w-min text-neutral-100 rounded-lg p-1 ${priorityConsts[priority]?.bgColor || "bg-gray-500"}`}
      onClick={() => setIsEditing(true)}
    >
      {priorityConsts[priority]?.text}
    </p>
  );
}
