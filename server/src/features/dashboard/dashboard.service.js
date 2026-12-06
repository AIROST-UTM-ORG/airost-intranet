const repository = require('./dashboard.repository');

const getProjectsForMemberDashboard = (userId) =>
  repository.findProjectsForMemberDashboard(userId);

module.exports = { getProjectsForMemberDashboard };
