import apiClient from "../../../shared/api/client";

const TASK_COLUMNS = ["backlog", "todo", "doing", "done"];

const previewOverview = {
  source: "preview",
  projects: [
    {
      projectId: 1,
      title: "Member Portal Refresh",
      description: "A clearer home for member resources and updates.",
      role: "lead",
      taskCounts: { backlog: 3, todo: 4, doing: 2, done: 9 },
    },
    {
      projectId: 2,
      title: "Rover Vision Platform",
      description: "Improving navigation and object recognition outdoors.",
      role: "member",
      taskCounts: { backlog: 4, todo: 2, doing: 3, done: 7 },
    },
    {
      projectId: 3,
      title: "Campus Energy Monitor",
      description: "A small sensor network for tracking energy use.",
      role: "advisor",
      taskCounts: { backlog: 2, todo: 3, doing: 1, done: 5 },
    },
  ],
};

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
  try {
    const response = await apiClient.get("/dashboard/overview");
    if (isValidOverview(response.data)) {
      return { projects: response.data.projects, source: "live" };
    }
  } catch (error) {
    if (error.response?.status !== 404) throw error;
  }

  return previewOverview;
};
