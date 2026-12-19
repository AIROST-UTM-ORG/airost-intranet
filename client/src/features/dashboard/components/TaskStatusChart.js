import DashboardState from "./DashboardState";
import { TASK_STATUSES } from "../constants/dashboardConstants";

const getProjectTaskCounts = (project) => Object.fromEntries(
  TASK_STATUSES.map(({ key }) => [key, Number(project.taskCounts?.[key]) || 0])
);

const getTotalTasks = (counts) => TASK_STATUSES.reduce((total, { key }) => total + counts[key], 0);

function TaskStatusChart({ projects }) {
  const totals = TASK_STATUSES.reduce((result, { key }) => {
    result[key] = projects.reduce((total, project) => total + getProjectTaskCounts(project)[key], 0);
    return result;
  }, {});
  const maxTasks = Math.max(...TASK_STATUSES.map(({ key }) => totals[key]), 1);
  const totalTasks = getTotalTasks(totals);

  if (!projects.length) return <DashboardState message="No project task activity to chart yet." />;

  return (
    <figure className="dashboard-chart" aria-label={`Task status chart, ${totalTasks} tasks across ${projects.length} projects`}>
      <div className="dashboard-chart-total"><strong>{totalTasks}</strong><span>tasks across your projects</span></div>
      <div className="dashboard-chart-rows">
        {TASK_STATUSES.map(({ key, label, color }) => {
          const count = totals[key];
          const width = count ? Math.max((count / maxTasks) * 100, 4) : 0;
          return (
            <div className="dashboard-chart-row" key={key}>
              <div className="dashboard-chart-label"><span>{label}</span><strong>{count}</strong></div>
              <div className="dashboard-chart-track" role="img" aria-label={`${label}: ${count} ${count === 1 ? "task" : "tasks"}`}>
                <span className={`dashboard-chart-bar dashboard-chart-bar--${color}`} style={{ width: `${width}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <figcaption className="dashboard-chart-note">Bars compare task counts by board column.</figcaption>
    </figure>
  );
}

export default TaskStatusChart;
