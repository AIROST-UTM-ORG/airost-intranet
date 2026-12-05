import { useQuery } from "@tanstack/react-query";
import { FiArrowRight, FiBookOpen } from "react-icons/fi";
import { Link } from "react-router-dom";
import { listSpaces } from "../../documentation/spaces/api/spaceApi";
import useAuth from "../../../hooks/useAuth";
import { getDashboardOverview } from "../api/dashboardApi";
import "../styles/dashboard.css";

const OVERVIEW_QUERY_KEY = ["dashboard", "overview"];
const SPACES_QUERY_KEY = ["dashboard", "documentationSpaces"];

const TASK_STATUSES = [
  { key: "backlog", label: "Backlog", color: "backlog" },
  { key: "todo", label: "To do", color: "todo" },
  { key: "doing", label: "In progress", color: "doing" },
  { key: "done", label: "Done", color: "done" },
];

const getRoleLabel = (positions) => {
  const roles = (Array.isArray(positions) ? positions : [positions])
    .filter((position) => typeof position === "string" && position.trim());

  if (!roles.length) return "Airost member";

  return roles
    .map((role) => role.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .join(" · ");
};

const getProjectTaskCounts = (project) => Object.fromEntries(
  TASK_STATUSES.map(({ key }) => [key, Number(project.taskCounts?.[key]) || 0])
);

const getTotalTasks = (counts) => TASK_STATUSES.reduce((total, { key }) => total + counts[key], 0);

const DashboardSection = ({ title, description, to, linkLabel, children, className = "", badge, linkDisabled = false }) => (
  <section className={`dashboard-panel ${className}`} aria-label={title}>
    <div className="dashboard-panel-heading">
      <div>
        <h2>{title}{badge && <span className="dashboard-panel-badge">{badge}</span>}</h2>
        <p>{description}</p>
      </div>
      {linkDisabled ? (
        <button className="dashboard-panel-link" type="button" disabled>
          {linkLabel}
        </button>
      ) : (
        <Link className="dashboard-panel-link" to={to}>
          {linkLabel} <FiArrowRight aria-hidden="true" />
        </Link>
      )}
    </div>
    {children}
  </section>
);

const DashboardState = ({ message, isError = false, onRetry }) => (
  <div className="dashboard-state" role={isError ? "alert" : "status"}>
    <p>{message}</p>
    {isError && (
      <button className="dashboard-retry" type="button" onClick={onRetry}>
        Try again
      </button>
    )}
  </div>
);

const HeroMetric = ({ label, value, to }) => (
  <Link className="dashboard-hero-metric" to={to}>
    <strong>{value}</strong>
    <span>{label}</span>
    <FiArrowRight aria-hidden="true" />
  </Link>
);

const TaskStatusChart = ({ projects }) => {
  const totals = TASK_STATUSES.reduce((result, { key }) => {
    result[key] = projects.reduce((total, project) => total + getProjectTaskCounts(project)[key], 0);
    return result;
  }, {});
  const maxTasks = Math.max(...TASK_STATUSES.map(({ key }) => totals[key]), 1);
  const totalTasks = getTotalTasks(totals);

  if (!projects.length) return <DashboardState message="No project task activity to chart yet." />;

  return (
    <figure className="dashboard-chart" aria-label={`Task status chart, ${totalTasks} tasks across ${projects.length} projects`}>
      <div className="dashboard-chart-total">
        <strong>{totalTasks}</strong>
        <span>tasks across your projects</span>
      </div>
      <div className="dashboard-chart-rows">
        {TASK_STATUSES.map(({ key, label, color }) => {
          const count = totals[key];
          const width = count ? Math.max((count / maxTasks) * 100, 4) : 0;
          return (
            <div className="dashboard-chart-row" key={key}>
              <div className="dashboard-chart-label">
                <span>{label}</span>
                <strong>{count}</strong>
              </div>
              <div
                className="dashboard-chart-track"
                role="img"
                aria-label={`${label}: ${count} ${count === 1 ? "task" : "tasks"}`}
              >
                <span
                  className={`dashboard-chart-bar dashboard-chart-bar--${color}`}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <figcaption className="dashboard-chart-note">Bars compare task counts by board column.</figcaption>
    </figure>
  );
};

function Dashboard() {
  const { user } = useAuth();
  const overviewQuery = useQuery({ queryKey: OVERVIEW_QUERY_KEY, queryFn: getDashboardOverview });
  const spacesQuery = useQuery({ queryKey: SPACES_QUERY_KEY, queryFn: () => listSpaces() });

  const projects = Array.isArray(overviewQuery.data?.projects) ? overviewQuery.data.projects : [];
  const spaces = Array.isArray(spacesQuery.data) ? spacesQuery.data : [];
  const visibleProjects = projects.slice(0, 4);
  const visibleSpaces = [...spaces]
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .slice(0, 3);

  const allTaskCounts = TASK_STATUSES.reduce((result, { key }) => {
    result[key] = projects.reduce((total, project) => total + getProjectTaskCounts(project)[key], 0);
    return result;
  }, {});
  const openTaskCount = allTaskCounts.backlog + allTaskCounts.todo + allTaskCounts.doing;
  const overviewIsPreview = overviewQuery.data?.source === "preview";
  const projectDescription = overviewQuery.isLoading
    ? "Loading your project memberships"
    : overviewIsPreview
      ? `Sample participation and task data · ${projects.length} project previews`
      : `${projects.length} projects where you are a lead, advisor, or member`;

  return (
    <main className="dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-hero-greeting">
          <div className="dashboard-hero-labels">
            <span className="dashboard-hero-role">{getRoleLabel(user?.positions)}</span>
            {overviewIsPreview && <span className="dashboard-hero-source">Preview data</span>}
          </div>
          <h1 id="dashboard-title">Welcome back, {user?.name || "Airost member"}</h1>
          <p>Your projects and team activity, in one place.</p>
        </div>
        <nav className="dashboard-hero-metrics" aria-label="Workspace shortcuts">
          <HeroMetric
            label="My projects"
            value={overviewQuery.isLoading ? "—" : projects.length}
            to="/projects/tracking"
          />
          <HeroMetric
            label="Open tasks"
            value={overviewQuery.isLoading ? "—" : openTaskCount}
            to="/projects/tracking"
          />
          <HeroMetric
            label="Completed"
            value={overviewQuery.isLoading ? "—" : allTaskCounts.done}
            to="/projects/tracking"
          />
        </nav>
      </section>

      <div className="dashboard-content-grid">
        <DashboardSection
          title="Projects you’re part of"
          description={projectDescription}
          to="/projects/tracking"
          linkLabel="Project boards"
          className="dashboard-projects-panel"
        >
          {overviewQuery.isLoading ? (
            <DashboardState message="Loading your project activity…" />
          ) : overviewQuery.isError ? (
            <DashboardState message="Your project activity could not be loaded." isError onRetry={overviewQuery.refetch} />
          ) : visibleProjects.length ? (
            <div className="dashboard-project-list">
              {visibleProjects.map((project) => {
                const taskCounts = getProjectTaskCounts(project);
                const totalTasks = getTotalTasks(taskCounts);
                const completePercent = totalTasks ? Math.round((taskCounts.done / totalTasks) * 100) : 0;
                const ProjectRow = overviewIsPreview ? "article" : Link;
                return (
                  <ProjectRow
                    className="dashboard-project-row"
                    key={project.projectId}
                    {...(!overviewIsPreview ? { to: `/projects/tracking/${project.projectId}` } : {})}
                  >
                    <span className="dashboard-project-number">#{project.projectId}</span>
                    <span className="dashboard-project-copy">
                      <span className="dashboard-project-title-row">
                        <strong>{project.title}</strong>
                        <span className={`dashboard-role-tag dashboard-role-tag--${project.role}`}>
                          {project.role}
                        </span>
                      </span>
                      <span className="dashboard-project-description">{project.description || "Project workspace"}</span>
                      <span className="dashboard-project-progress-label">
                        {taskCounts.done} of {totalTasks} tasks complete
                        <span>{completePercent}%</span>
                      </span>
                      <span
                        className="dashboard-project-progress-track"
                        role="img"
                        aria-label={`${completePercent}% of ${project.title} tasks complete`}
                      >
                        <span style={{ width: `${completePercent}%` }} />
                      </span>
                    </span>
                    <FiArrowRight aria-hidden="true" />
                  </ProjectRow>
                );
              })}
            </div>
          ) : (
            <DashboardState message="You’re not listed on a project yet." />
          )}
        </DashboardSection>

        <DashboardSection
          title="Task status"
          description="Work across your participating projects"
          to="/projects/tracking"
          linkLabel="Open boards"
          className="dashboard-chart-panel"
        >
          {overviewQuery.isLoading ? (
            <DashboardState message="Loading task status…" />
          ) : overviewQuery.isError ? (
            <DashboardState message="Task status could not be loaded." isError onRetry={overviewQuery.refetch} />
          ) : (
            <TaskStatusChart projects={projects} />
          )}
        </DashboardSection>

        <DashboardSection
          title="Coming up"
          description="Events from the Airost calendar"
          badge="Coming Soon"
          linkLabel="Calendar"
          linkDisabled
          className="dashboard-events-panel"
        >
          <div className="dashboard-coming-soon" role="status">
            <span className="dashboard-coming-soon-mark" aria-hidden="true">· · ·</span>
            <p>Calendar events will appear here in a future release.</p>
          </div>
        </DashboardSection>

        <DashboardSection
          title="Shared documentation"
          description="Recently updated spaces you can access"
          to="/doc"
          linkLabel="All spaces"
          className="dashboard-docs-panel"
        >
          {spacesQuery.isLoading ? (
            <DashboardState message="Loading documentation spaces…" />
          ) : spacesQuery.isError ? (
            <DashboardState message="Documentation spaces could not be loaded." isError onRetry={spacesQuery.refetch} />
          ) : visibleSpaces.length ? (
            <div className="dashboard-doc-list">
              {visibleSpaces.map((space) => (
                <Link className="dashboard-doc-row" key={space._id} to={`/doc/spaces/${space._id}`}>
                  <span className="dashboard-doc-icon"><FiBookOpen aria-hidden="true" /></span>
                  <span className="dashboard-doc-copy">
                    <strong>{space.title}</strong>
                    <span>{space.activeDocumentCount ?? space.documentCount ?? 0} links · {space.projectId?.title || "Shared space"}</span>
                  </span>
                  <FiArrowRight aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : (
            <DashboardState message="No documentation spaces are available." />
          )}
        </DashboardSection>
      </div>
    </main>
  );
}

export default Dashboard;
