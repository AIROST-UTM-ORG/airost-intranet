const docService = require('../../services');
const asyncHandler = require('../../../../shared/utils/asyncHandler');
const {
  VALID_AREAS,
  isValidObjectId,
} = require('../../validation');
const {
  canViewSpace,
  canUpdateSpace,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const listDocuments = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  const { spaceId } = req.params;
  if (!isValidObjectId(spaceId)) {
    return sendError(res, 400, 'INVALID_ID', 'Invalid spaceId format');
  }

  const space = await docService.getSpaceById(spaceId);
  if (!space) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const role = space.projectId
    ? await docService.getUserProjectRole(req.user._id, space.projectId._id || space.projectId)
    : null;

  const canView = await canViewSpace(req.user, space, role);
  if (!canView) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const canUpdate = await canUpdateSpace(req.user, space, role);
  const { area, includeArchived, archivedOnly } = req.query;

  if (area && !VALID_AREAS.includes(area)) {
    return sendError(res, 400, 'VALIDATION_ERROR', `area must be one of: ${VALID_AREAS.join(', ')}`);
  }

  if (includeArchived === 'true' && !canUpdate) {
    return sendError(
      res,
      403,
      'FORBIDDEN',
      'You do not have permission to view archived documents in this space'
    );
  }

  const documents = await docService.listDocuments(spaceId, { area, includeArchived, archivedOnly });
  return res.status(200).json(documents);
});

module.exports = { listDocuments };

