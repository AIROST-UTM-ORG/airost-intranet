import { useEffect, useState } from "react";
import useFetchUsers from "../../../members/hooks/useFetchUsers";
import { BsPersonCircle } from "react-icons/bs";

export default function CardAsignee({ value, displayValue, onTaskUpdate, projectMembers = [], membershipStatus = "ready", refreshMembers }) {
  const [assigneeValue, setAssigneeValue] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const users = useFetchUsers();
  const hasUnknownAssignee = Boolean(assigneeValue && assigneeValue !== "no_assignee" &&
    !projectMembers.some((member) => member._id === assigneeValue));

  useEffect(() => setAssigneeValue(value ?? ""), [value]);

  if (isEditing) {
    if (membershipStatus === "loading" || membershipStatus === "idle") {
      return (
        <span role="status" className="loading loading-spinner loading-sm text-neutral-400">
          <span className="sr-only">Loading project members…</span>
        </span>
      );
    }
    if (membershipStatus === "error") {
      return (
        <div role="alert">
          <span>Could not load project members.</span>{" "}
          <button type="button" onClick={refreshMembers}>Retry</button>{" "}
          <button type="button" onClick={() => setIsEditing(false)}>Cancel</button>
        </div>
      );
    }
    return (
      <select
        aria-label="Task assignee"
        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3"
        value={
          hasUnknownAssignee ? "__current_assignee__" :
            assigneeValue === "no_assignee" ? "" : assigneeValue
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
        {hasUnknownAssignee && (
          <option value="__current_assignee__" disabled>Current assignee (outside project)</option>
        )}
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
      onClick={() => {
        setIsEditing(true);
        refreshMembers?.();
      }}
    >
      <BsPersonCircle />
      {assigneeName}
    </p>
  );
}
