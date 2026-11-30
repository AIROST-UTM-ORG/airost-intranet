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
const listSpaces = async (req, res) => {
  try {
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

    const visibleSpaces = await docService.listSpaces(req.user, req.query);
    return res.status(200).json(visibleSpaces);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while listing spaces');
  }
};

const getSpace = async (req, res) => {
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
      // View Stealth Rule: return 404 to avoid leaking space existence
      return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
    }

    const responseData = await docService.getSpaceDetail(space, req.user, role);
    return res.status(200).json(responseData);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while retrieving space');
  }
};

module.exports = { listSpaces, getSpace };

