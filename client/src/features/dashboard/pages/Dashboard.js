import { useQuery } from "@tanstack/react-query";
import { FiArrowRight, FiBookOpen, FiEdit2 } from "react-icons/fi";
import { Link, useNavigate } from "react-router-dom";
import { listSpaces } from "../../documentation/spaces/api/spaceApi";
import useAuth from "../../../hooks/useAuth";
import { getDashboardProjects } from "../api/dashboardApi";
import DashboardSection from "../components/DashboardSection";
import DashboardState from "../components/DashboardState";
import HeroMetric from "../components/HeroMetric";
import TaskStatusChart from "../components/TaskStatusChart";
import { MAX_RECENT_SPACES, PROJECTS_QUERY_KEY, SPACES_QUERY_KEY, TASK_STATUSES } from "../constants/dashboardConstants";
import "../styles/dashboard.css";
import { getProjectTaskCounts, getRoleLabel, getTotalTasks } from "../utils/projectUtils";

function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const projectsQuery = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: ({ signal }) => getDashboardProjects({ signal }),
  });
  const spacesQuery = useQuery({ queryKey: SPACES_QUERY_KEY, queryFn: () => listSpaces() });

  const projects = Array.isArray(projectsQuery.data) ? projectsQuery.data : [];
  const spaces = Array.isArray(spacesQuery.data) ? spacesQuery.data : [];
  const sortedSpaces = [...spaces]
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .slice(0, MAX_RECENT_SPACES);

  const allTaskCounts = TASK_STATUSES.reduce((result, { key }) => {
    result[key] = projects.reduce((total, project) => total + getProjectTaskCounts(project)[key], 0);
    return result;
  }, {});
  const openTaskCount = allTaskCounts.backlog + allTaskCounts.todo + allTaskCounts.doing;
  const projectDescription = projectsQuery.isLoading
    ? "Loading your project memberships"
    : projectsQuery.isError
      ? "Project memberships unavailable"
      : `${projects.length} ${projects.length === 1 ? "project" : "projects"} where you are a lead, advisor, or member`;

  return (
    <main className="dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-hero-greeting flex flex-col gap-2">
          <div className="dashboard-hero-labels">
            <span className="dashboard-hero-role">{getRoleLabel(user?.positions)}</span>
          </div>
          <h1 id="dashboard-title">
            Welcome back, {user?.name || "Airost member"}
            <button
              className="dashboard-profile-edit"
              type="button"
              aria-label="Edit profile"
              title="Edit profile"
              onClick={() => navigate("/profile/edit")}
            >
              <FiEdit2 aria-hidden="true" />
            </button>
          </h1>
          <dl className="dashboard-profile-info">
            <div>
              <dt>Year</dt>
              <dd>{user?.year || "Not provided"}</dd>
            </div>
            <div>
              <dt>Course</dt>
              <dd>{user?.course || "Not provided"}</dd>
            </div>
          </dl>
          <p className="dashboard-profile-description">
            {user?.description || `${user?.name || "You"} are part of the Airost club.`}
          </p>
        </div>
        <div className="dashboard-hero-metrics">
          <HeroMetric
            label="My projects"
            value={projectsQuery.isLoading || projectsQuery.isError ? "—" : projects.length}
          />
          <HeroMetric
            label="Open tasks"
            value={projectsQuery.isLoading || projectsQuery.isError ? "—" : openTaskCount}
          />
          <HeroMetric
            label="Completed"
            value={projectsQuery.isLoading || projectsQuery.isError ? "—" : allTaskCounts.done}
          />
        </div>
      </section>

      <div className="dashboard-content-grid">
        <DashboardSection
          title="Projects you’re part of"
          description={projectDescription}
          to="/projects/tracking"
          linkLabel="Project boards"
          className="dashboard-projects-panel"
        >
          {projectsQuery.isLoading ? (
            <DashboardState message="Loading your project activity…" />
          ) : projectsQuery.isError ? (
            <DashboardState message="Your project activity could not be loaded." isError onRetry={projectsQuery.refetch} />
          ) : projects.length ? (
            <div className="dashboard-project-list" role="region" aria-label="Project list" tabIndex={0}>
              {projects.map((project) => {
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
          {projectsQuery.isLoading ? (
            <DashboardState message="Loading task status…" />
          ) : projectsQuery.isError ? (
            <DashboardState message="Task status could not be loaded." isError onRetry={projectsQuery.refetch} />
          ) : (
            <TaskStatusChart projects={projects} />
          )}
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
          ) : sortedSpaces.length ? (
            <div className="dashboard-doc-list" role="region" aria-label="Documentation spaces list" tabIndex={0}>
              {sortedSpaces.map((space) => (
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
      </div>
    </main>
  );
}

export default Dashboard;
