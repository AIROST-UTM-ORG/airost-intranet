import { useEffect, useRef, useState } from "react";

export default function CardDescription({ value, onTaskUpdate }) {
  const [details, setDetails] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const committed = useRef(false);

  useEffect(() => setDetails(value ?? ""), [value]);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    if (details === (value ?? "")) return;
    onTaskUpdate("description", details);
  };

  if (!isEditing) {
    return (
      <h3 className="py-4" onClick={() => {
        committed.current = false;
        setIsEditing(true);
      }}>
        {details}
      </h3>
    );
  }

  return (
    <input
      type="text"
      value={details}
      autoFocus
      onChange={(event) => setDetails(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        commit();
        setIsEditing(false);
      }}
      onBlur={() => {
        commit();
        setIsEditing(false);
      }}
      className="border focus:border-none focus:outline-none py-4 text-base bg-neutral-800 border-gray-300"
      style={{ color: "white" }}
    />
  );
}
