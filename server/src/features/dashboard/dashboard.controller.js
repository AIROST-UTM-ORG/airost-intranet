const asyncHandler = require('../../shared/utils/asyncHandler');
const { sendSuccess } = require('../../shared/utils/apiResponse');
const dashboardService = require('./dashboard.service');

const getOverview = asyncHandler(async (req, res) => {
  const projects = await dashboardService.getProjectsForMemberDashboard(req.user._id);
  return sendSuccess(res, { projects });
});

module.exports = { getOverview };
