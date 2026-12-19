const { ProjectMember, Project, ProjectBoard } = require("../projects");

const findMembershipsForUser = (userId) =>
  ProjectMember.find({ userId }).select("projectId role").lean();

const findProjectsByIds = (projectIds) =>
  Project.find({ _id: { $in: projectIds } })
    .select("_id projectId title description")
    .sort({ updatedAt: -1, title: 1 })
    .lean();

const findBoardsByProjectIds = (projectIds) =>
  ProjectBoard.find({ projectId: { $in: projectIds } })
    .select("projectId tasks.column")
    .lean();

module.exports = {
  findMembershipsForUser,
  findProjectsByIds,
  findBoardsByProjectIds,
};
