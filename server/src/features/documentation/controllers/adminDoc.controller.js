const docService = require('../services');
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
} = require('../documentation.validation');
const {
  isAdmin,
  canCreateSpace,
  canManageSpace,
  canViewSpace,
  canUpdateSpace,
  getUserProjectRole,
} = require('../docAccess');
const { sendError } = require('../../../shared/utils/apiResponse');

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
const adminListSpaces = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
    }

    if (!isAdmin(req.user)) {
      return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can access administrative spaces oversight');
    }

    const validation = validateAdminSpacesQuery(req.query);
    if (!validation.valid) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed for admin spaces query', validation.details);
    }

    const result = await docService.adminListSpaces(validation.data);
    return res.status(200).json(result);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while fetching admin spaces');
  }
};

const adminReassignSpaceOwner = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
    }

    if (!isAdmin(req.user)) {
      return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can reassign space ownership');
    }

    const { spaceId } = req.params;
    if (!isValidObjectId(spaceId)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid spaceId format');
    }

    const validation = validateReassignOwner(req.body);
    if (validation.hasInvalidId) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid userId format', validation.details);
    }
    if (!validation.valid) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed', validation.details);
    }

    const result = await docService.adminReassignSpaceOwner(spaceId, validation.data.userId, req.user._id);
    return res.status(200).json(result);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while reassigning space owner');
  }
};

module.exports = { adminListSpaces, adminReassignSpaceOwner };

