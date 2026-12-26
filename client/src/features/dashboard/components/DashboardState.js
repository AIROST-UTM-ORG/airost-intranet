function DashboardState({ message, isError = false, onRetry }) {
  return (
    <div className="dashboard-state" role={isError ? "alert" : "status"}>
      <p>{message}</p>
      {isError && <button className="dashboard-retry" type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export default DashboardState;
