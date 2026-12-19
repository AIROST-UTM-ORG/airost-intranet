import { apiRequest } from "../../../shared/api";
import { TASK_COLUMNS } from "../constants/dashboardConstants";

const isValidOverview = (data) => Array.isArray(data?.projects) && data.projects.every((project) =>
  project &&
  typeof project.projectId === "number" &&
  Number.isInteger(project.projectId) &&
  project.projectId > 0 &&
  typeof project.title === "string" &&
  project.title.trim().length > 0 &&
  ["lead", "advisor", "member"].includes(project.role) &&
  project.taskCounts &&
  TASK_COLUMNS.every((column) =>
    typeof project.taskCounts[column] === "number" &&
    Number.isFinite(project.taskCounts[column]) &&
    project.taskCounts[column] >= 0
  )
);

export const getDashboardOverview = async ({ signal } = {}) => {
  const { data: payload } = await apiRequest({
    method: "GET",
    url: "/dashboard/overview",
    signal,
  });
  // Accept both the current { projects } response and the legacy bare array.
  const overview = Array.isArray(payload) ? { projects: payload } : payload;

  if (!isValidOverview(overview)) {
    throw new Error("Dashboard overview response is invalid.");
  }

  return overview;
};
