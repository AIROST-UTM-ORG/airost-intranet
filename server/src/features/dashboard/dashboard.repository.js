const { ProjectMember, Project, ProjectBoard } = require("../projects");

const findProjectsForMemberDashboard = async (userId) => {
  const memberships = await ProjectMember.find({ userId })
    .select("projectId role")
    .lean();
  if (!memberships.length) return [];

  const projectIds = memberships.map((membership) => membership.projectId);
  const roleByProjectId = new Map(
    memberships.map((membership) => [String(membership.projectId), membership.role]),
  );
  const projects = await Project.find({ _id: { $in: projectIds } })
    .select("_id projectId title description")
    .sort({ updatedAt: -1, title: 1 })
    .lean();
  if (!projects.length) return [];

  const boards = await ProjectBoard.find({
    projectId: { $in: projects.map((project) => project.projectId) },
  })
    .select("projectId tasks.column")
    .lean();
  const taskCountsByProjectId = new Map();

  for (const board of boards) {
    const taskCounts = { backlog: 0, todo: 0, doing: 0, done: 0 };
    for (const task of board.tasks || []) {
      if (Object.prototype.hasOwnProperty.call(taskCounts, task.column)) {
        taskCounts[task.column] += 1;
      }
    }
    taskCountsByProjectId.set(board.projectId, taskCounts);
  }

  return projects.map((project) => ({
    projectId: project.projectId,
    title: project.title || "Untitled project",
    description: project.description || "",
    role: roleByProjectId.get(String(project._id)),
    taskCounts: taskCountsByProjectId.get(project.projectId) || {
      backlog: 0,
      todo: 0,
      doing: 0,
      done: 0,
    },
  }));
};

module.exports = {
  findProjectsForMemberDashboard,
};