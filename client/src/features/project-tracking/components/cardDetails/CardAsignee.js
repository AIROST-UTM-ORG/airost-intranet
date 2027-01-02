import { useEffect, useRef, useState } from "react";
import useFetchUsers from "../../../members/hooks/useFetchUsers";
import { BsPersonCircle } from "react-icons/bs";

export default function CardAsignee({ value, displayValue, onTaskUpdate, projectMembers = [], membershipStatus = "ready", refreshMembers }) {
  const [assigneeValue, setAssigneeValue] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const users = useFetchUsers();
  const hasUnknownAssignee = Boolean(assigneeValue && assigneeValue !== "no_assignee" &&
    !projectMembers.some((member) => member._id === assigneeValue));

  useEffect(() => {
    setAssigneeValue(value ?? "");
    setError("");
  }, [value]);

  const saveAssignee = async (nextValue) => {
    if (saving.current) return;
    if (nextValue && (membershipStatus !== "ready" || !projectMembers.some(member => member._id === nextValue))) {
      setError("Please select a verified project member or Unassigned.");
      return;
    }
    saving.current = true;
    setIsSaving(true);
    setError("");
    try {
      await onTaskUpdate("assignee", nextValue || null);
      setAssigneeValue(nextValue);
      setIsEditing(false);
    } catch (requestError) {
      setError(requestError?.normalizedMessage || requestError?.response?.data?.error?.message ||
        requestError?.response?.data?.message || "Could not save the assignee. Please try again.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  if (isEditing) {
    return (
      <div className="flex flex-col gap-1" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && !saving.current) {
          setError("");
          setIsEditing(false);
        }
      }}>
      <select
        aria-label="Task assignee"
        disabled={isSaving}
        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3"
        value={
          hasUnknownAssignee ? "__current_assignee__" :
            assigneeValue === "no_assignee" ? "" : assigneeValue
        }
        onChange={(event) => {
          saveAssignee(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !saving.current) {
            setError("");
            setIsEditing(false);
          }
        }}
      >
        {hasUnknownAssignee && (
          <option value="__current_assignee__" disabled>
            {membershipStatus === "ready" ? "Current assignee (outside project)" : "Current assignee"}
          </option>
        )}
        <option value="">Unassigned</option>
        {projectMembers.map((member) => (
          <option key={member._id} value={member._id} disabled={membershipStatus !== "ready"}>
            {member.name}
          </option>
        ))}
      </select>
      {(membershipStatus === "loading" || membershipStatus === "idle") && (
        <span role="status" className="loading loading-spinner loading-sm text-neutral-400">
          <span className="sr-only">Loading project members…</span>
        </span>
      )}
      {membershipStatus === "error" && (
        <div role="alert" className="text-xs text-red-400">
          Could not load project members.{" "}
          <button type="button" onClick={refreshMembers}>Retry</button>
        </div>
      )}
      {isSaving && (
        <span role="status" className="loading loading-spinner loading-sm text-neutral-400">
          <span className="sr-only">Saving assignee…</span>
        </span>
      )}
      {error && <span role="alert" className="text-xs text-red-400">{error}</span>}
      </div>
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
