import { useEffect, useState } from "react";
import useFetchUsers from "../../../members/hooks/useFetchUsers";
import { BsPersonCircle } from "react-icons/bs";

export default function CardAsignee({ value, displayValue, onTaskUpdate, projectMembers = [] }) {
  const [assigneeValue, setAssigneeValue] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const users = useFetchUsers();

  useEffect(() => setAssigneeValue(value ?? ""), [value]);

  if (isEditing) {
    return (
      <select
        aria-label="Task assignee"
        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3"
        value={
          assigneeValue === "no_assignee" ||
          !projectMembers.some((member) => member._id === assigneeValue)
            ? ""
            : assigneeValue
        }
        onChange={(event) => {
          const nextValue = event.target.value;
          setAssigneeValue(nextValue);
          onTaskUpdate("assignee", nextValue || null);
          setIsEditing(false);
        }}
        onBlur={() => setIsEditing(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsEditing(false);
        }}
      >
        <option value="">Unassigned</option>
        {projectMembers.map((member) => (
          <option key={member._id} value={member._id}>
            {member.name}
          </option>
        ))}
      </select>
    );
  }

  const assigneeName =
    !assigneeValue || assigneeValue === "no_assignee"
      ? "Unassigned"
      : projectMembers.find((member) => member._id === assigneeValue)?.name ||
        users.data?.find((user) => user._id === assigneeValue)?.name ||
        (assigneeValue === value ? displayValue : "") ||
        assigneeValue;

  return (
    <p
      className="text-xs text-neutral-400 flex flex-row gap-1 items-center"
      onClick={() => setIsEditing(true)}
    >
      <BsPersonCircle />
      {assigneeName}
    </p>
  );
}
