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
const listDocuments = async (req, res) => {
  try {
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
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while listing documents');
  }
};

module.exports = { listDocuments };

