import { useQuery } from "@tanstack/react-query";
import { FiArrowRight, FiBookOpen } from "react-icons/fi";
import { Link } from "react-router-dom";
import { listSpaces } from "../../documentation/spaces/api/spaceApi";
import useAuth from "../../../hooks/useAuth";
import { getDashboardOverview } from "../api/dashboardApi";
import DashboardSection from "../components/DashboardSection";
import DashboardState from "../components/DashboardState";
import HeroMetric from "../components/HeroMetric";
import TaskStatusChart from "../components/TaskStatusChart";
import { OVERVIEW_QUERY_KEY, SPACES_QUERY_KEY, TASK_STATUSES } from "../constants/dashboardConstants";
import "../styles/dashboard.css";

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
  const projectDescription = overviewQuery.isLoading
    ? "Loading your project memberships"
    : `${projects.length} projects where you are a lead, advisor, or member`;

  return (
    <main className="dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-hero-greeting">
          <div className="dashboard-hero-labels">
            <span className="dashboard-hero-role">{getRoleLabel(user?.positions)}</span>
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
                return (
                  <Link
                    className="dashboard-project-row"
                    key={project.projectId}
                    to={`/projects/tracking/${project.projectId}`}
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
                  </Link>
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
