const docService = require('../../services');
const {
  VALID_AREAS,
  isValidObjectId,
  validateSpaceCreate,
  validateSpaceUpdate,
  validateDocumentCreate,
  validateDocumentUpdate,
  validateDocSearch,
  validateAdminSpacesQuery,
  validateReassignOwner,
} = require('../../documentation.validation');
const {
  isAdmin,
  canCreateSpace,
  canManageSpace,
  canViewSpace,
  canUpdateSpace,
  getUserProjectRole,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

/**
 * Helper to handle errors thrown by the service layer.
 */
const handleServiceError = (res, err, defaultMsg) => {
  if (err instanceof docService.DocError || (err && err.status && err.code)) {
    return sendError(res, err.status, err.code, err.message, err.details);
  }
  console.error(defaultMsg, err);
  return sendError(res, 500, 'INTERNAL_ERROR', defaultMsg);
};

/* ========================================================================== */
/*                NEW DOCUMENTATION SPACE & DOCUMENT ENDPOINTS                */
/* ========================================================================== */

/**
 * GET /doc/spaces
 * List all documentation spaces the authenticated user can view.
 * Supports optional projectId filter validated with 400 INVALID_ID.
 */
const deleteSpace = async (req, res) => {
  try {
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

    const space = await docService.getSpaceById(spaceId);
    if (!space) {
      return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
    }

    const result = await docService.deleteSpaceCascade(spaceId, req.user._id);
    return res.status(200).json({
      message: 'Space and associated documents deleted successfully',
      deletedSpaceId: spaceId,
      deletedDocumentsCount: result.deletedDocumentsCount,
    });
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while deleting space');
  }
};

module.exports = { deleteSpace };

