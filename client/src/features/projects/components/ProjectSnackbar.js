import { useEffect } from "react";
import "../styles/ProjectSnackbar.css";

const ProjectSnackbar = ({ notification, onDismiss }) => {
  useEffect(() => {
    if (!notification) return undefined;
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [notification, onDismiss]);

  if (!notification) return null;

  const isError = notification.type === "error";
  return (
    <div
      className={`project-snackbar project-snackbar--${isError ? "error" : "success"}`}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      data-testid="project-snackbar"
    >
      <span className="project-snackbar__icon" aria-hidden="true">{isError ? "!" : "✓"}</span>
      <span className="project-snackbar__message">{notification.message}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss notification">×</button>
    </div>
  );
};

export default ProjectSnackbar;
