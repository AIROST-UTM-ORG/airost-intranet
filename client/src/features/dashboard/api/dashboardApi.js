import { apiRequest } from "../../../shared/api";
import { TASK_COLUMNS } from "../constants/dashboardConstants";

const isValidProject = (project) =>
  project &&
  typeof project.projectId === "number" &&
  Number.isInteger(project.projectId) &&
  project.projectId > 0 &&
  ["lead", "advisor", "member"].includes(project.membershipRole) &&
  project.taskCounts &&
  TASK_COLUMNS.every((column) =>
    typeof project.taskCounts[
      column === "doing" ? "inProgress" : column
    ] === "number" &&
    Number.isFinite(
      project.taskCounts[column === "doing" ? "inProgress" : column],
    ) &&
    project.taskCounts[column === "doing" ? "inProgress" : column] >= 0,
  );

const toDashboardProject = (project) => ({
  projectId: project.projectId,
  title: project.title || "Untitled project",
  description: project.description || "",
  role: project.membershipRole,
  taskCounts: {
    backlog: project.taskCounts.backlog,
    todo: project.taskCounts.todo,
    doing: project.taskCounts.inProgress,
    done: project.taskCounts.done,
  },
});

export const getDashboardProjects = async ({ signal } = {}) => {
  const { data: projects } = await apiRequest({
    method: "GET",
    url: "/projects/mine",
    signal,
  });

  if (!Array.isArray(projects) || !projects.every(isValidProject)) {
    throw new Error("My projects response is invalid.");
  }

  return [...projects]
    .sort(
      (left, right) =>
        new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0) ||
        (left.title || "Untitled project").localeCompare(right.title || "Untitled project"),
    )
    .map(toDashboardProject);
};
