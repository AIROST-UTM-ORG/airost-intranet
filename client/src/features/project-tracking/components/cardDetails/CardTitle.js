import { useEffect, useRef, useState } from "react";

export default function CardTitle({ value, id, onTaskUpdate }) {
  const [details, setDetails] = useState(value ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const committed = useRef(false);

  useEffect(() => setDetails(value ?? ""), [value]);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    if (details === (value ?? "")) return;
    onTaskUpdate("title", details);
  };

  if (!isEditing) {
    return (
      <h3 className="font-bold text-lg" onClick={() => {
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
      id={id}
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
      className="font-bold text-lg bg-neutral-800"
      style={{ color: "white" }}
    />
  );
}
