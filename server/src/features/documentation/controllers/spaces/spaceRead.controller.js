const asyncHandler = require('../../../../shared/utils/asyncHandler');
const {
  listSpaces: listSpacesService,
  getSpaceById,
  getSpaceDetail,
} = require('../../services/spaces.service');
const { getUserProjectRole } = require('../../services/projectAccess.service');
const { isValidObjectId } = require('../../validation/validation.shared');
const {
  canViewSpace,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const listSpaces = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  if (
    req.query.projectId !== undefined &&
    req.query.projectId !== null &&
    req.query.projectId !== ''
  ) {
    if (!isValidObjectId(req.query.projectId)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid projectId query parameter format');
    }
  }

  const visibleSpaces = await listSpacesService(req.user, req.query);
  return res.status(200).json(visibleSpaces);
});

const getSpace = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  const { spaceId } = req.params;
  if (!isValidObjectId(spaceId)) {
    return sendError(res, 400, 'INVALID_ID', 'Invalid spaceId format');
  }

  const space = await getSpaceById(spaceId);
  if (!space) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const role = space.projectId
    ? await getUserProjectRole(req.user._id, space.projectId._id || space.projectId)
    : null;

  const canView = await canViewSpace(req.user, space, role);
  if (!canView) {
    // View Stealth Rule: return 404 to avoid leaking space existence
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const responseData = await getSpaceDetail(space, req.user, role);
  return res.status(200).json(responseData);
});

module.exports = { listSpaces, getSpace };

