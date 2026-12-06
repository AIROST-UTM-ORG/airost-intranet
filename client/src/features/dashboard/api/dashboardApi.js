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
  const overview = response.data?.data ?? response.data;

  if (!isValidOverview(overview)) {
    throw new Error("Dashboard overview response is invalid.");
  }

  return overview;
};
