const repository = require('./dashboard.repository');

const TASK_COLUMNS = ['backlog', 'todo', 'doing', 'done'];
const createEmptyTaskCounts = () =>
  Object.fromEntries(TASK_COLUMNS.map((column) => [column, 0]));

const getTaskCountsByProjectId = (boards) => {
  const taskCountsByProjectId = new Map();

  for (const board of boards) {
    const taskCounts = taskCountsByProjectId.get(board.projectId) ||
      createEmptyTaskCounts();
    for (const task of board.tasks || []) {
      if (Object.prototype.hasOwnProperty.call(taskCounts, task.column)) {
        taskCounts[task.column] += 1;
      }
    }
    taskCountsByProjectId.set(board.projectId, taskCounts);
  }

  return taskCountsByProjectId;
};

const getProjectsForMemberDashboard = async (userId) => {
  const memberships = await repository.findMembershipsForUser(userId);
  if (!memberships.length) return [];

  const projectIds = memberships.map((membership) => membership.projectId);
  const roleByProjectId = new Map(
    memberships.map((membership) => [String(membership.projectId), membership.role]),
  );
  const projects = await repository.findProjectsByIds(projectIds);
  if (!projects.length) return [];

  const boards = await repository.findBoardsByProjectIds(
    projects.map((project) => project.projectId),
  );
  const taskCountsByProjectId = getTaskCountsByProjectId(boards);

  return projects.map((project) => ({
    projectId: project.projectId,
    title: project.title || 'Untitled project',
    description: project.description || '',
    role: roleByProjectId.get(String(project._id)),
    taskCounts: taskCountsByProjectId.get(project.projectId) ||
      createEmptyTaskCounts(),
  }));
};

module.exports = { getProjectsForMemberDashboard };
