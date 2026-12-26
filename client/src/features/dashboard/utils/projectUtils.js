import { TASK_STATUSES } from "../constants/dashboardConstants";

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

export { getRoleLabel, getProjectTaskCounts, getTotalTasks };