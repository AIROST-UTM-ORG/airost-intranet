import { useEffect } from "react";

const DISMISS_DELAY_MS = 5000;

function ProjectToast({ message, onDismiss }) {
  useEffect(() => {
    if (!message) return undefined;

    const timeoutId = window.setTimeout(() => onDismiss(""), DISMISS_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div className="toast toast-top toast-end z-50">
      <div className="alert alert-success" role="status">
        <span>{message}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square"
          aria-label="Dismiss notification"
          onClick={() => onDismiss("")}
        >
          <span aria-hidden="true">&times;</span>
        </button>
      </div>
    </div>
  );
}

export default ProjectToast;
