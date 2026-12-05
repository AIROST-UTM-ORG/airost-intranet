const asyncHandler = require('../../../../shared/utils/asyncHandler');
const { getSpaceById, deleteSpaceCascade } = require('../../services/spaces.service');
const { isValidObjectId } = require('../../validation/validation.shared');
const { isAdmin } = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const deleteSpace = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  const { spaceId } = req.params;
  if (!isValidObjectId(spaceId)) {
    return sendError(res, 400, 'INVALID_ID', 'Invalid spaceId format');
  }

  if (!isAdmin(req.user)) {
    return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can delete documentation spaces');
  }

  const space = await getSpaceById(spaceId);
  if (!space) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const result = await deleteSpaceCascade(spaceId, req.user._id);
  return res.status(200).json({
    message: 'Space and associated documents deleted successfully',
    deletedSpaceId: spaceId,
    deletedDocumentsCount: result.deletedDocumentsCount,
  });
});

module.exports = { deleteSpace };

