import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { setAssignee } from "app/store";
import useFetchUsers from "../../../members/hooks/useFetchUsers";
import { BsPersonCircle } from "react-icons/bs";

export default function CardAsignee({ value, id, displayValue }) {
  const [assigneeValue, setAssigneeValue] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const dispatch = useDispatch();
  const users = useFetchUsers();

  useEffect(() => {
    setAssigneeValue(value ?? "");
  }, [value]);

  const commitAssignee = (nextValue = assigneeValue) => {
    dispatch(setAssignee({ id, assignee: nextValue }));
    setIsEditing(false);
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitAssignee();
  };

  if (isEditing) {
    return (
      <select
        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3"
        value={assigneeValue === "no_assignee" ? "" : assigneeValue}
        onChange={(event) => {
          const nextValue = event.target.value;
          setAssigneeValue(nextValue);
          commitAssignee(nextValue);
        }}
        onKeyDown={handleKeyDown}
      >
        <option value="">Unassigned</option>
        {users.data?.map((user) => (
          <option key={user._id} value={user._id}>
            {user.name}
          </option>
        ))}
      </select>
    );
  }

  const assigneeName =
    !assigneeValue || assigneeValue === "no_assignee"
      ? "Unassigned"
      : users.data?.find((user) => user._id === assigneeValue)?.name ||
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
