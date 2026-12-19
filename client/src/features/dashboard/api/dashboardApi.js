import apiClient from "../../../shared/api/client";

const TASK_COLUMNS = ["backlog", "todo", "doing", "done"];

const isValidOverview = (data) => Array.isArray(data?.projects) && data.projects.every((project) =>
  project &&
  Number.isInteger(Number(project.projectId)) &&
  Number(project.projectId) > 0 &&
  typeof project.title === "string" &&
  project.title.trim().length > 0 &&
  ["lead", "advisor", "member"].includes(project.role) &&
  project.taskCounts &&
  TASK_COLUMNS.every((column) => Number.isFinite(Number(project.taskCounts[column])) && Number(project.taskCounts[column]) >= 0)
);

export const getDashboardOverview = async () => {
  const response = await apiClient.get("/dashboard/overview");
  const payload = response.data?.data ?? response.data;
  // Accept both the current { projects } response and the legacy bare array.
  const overview = Array.isArray(payload) ? { projects: payload } : payload;

  if (!isValidOverview(overview)) {
    throw new Error("Dashboard overview response is invalid.");
  }

  return overview;
};
