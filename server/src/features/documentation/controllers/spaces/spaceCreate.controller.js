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
const createSpace = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
    }

    const validation = validateSpaceCreate(req.body);
    if (validation.hasInvalidId) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid ObjectId format in request payload', validation.details);
    }
    if (!validation.valid) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed', validation.details);
    }

    if (validation.data.projectId) {
      const project = await docService.findProjectById(validation.data.projectId);
      if (!project) {
        return sendError(res, 404, 'NOT_FOUND', 'Linked project not found');
      }
    }

    const role = validation.data.projectId
      ? await docService.getUserProjectRole(req.user._id, validation.data.projectId)
      : null;

    const permitted = await canCreateSpace(req.user, validation.data.projectId, role);
    if (!permitted) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        validation.data.projectId
          ? 'Only platform admins or the project lead can create spaces for this project'
          : 'Only platform admins can create standalone documentation spaces'
      );
    }

    const space = await docService.createSpace(req.user._id, validation.data);
    return res.status(201).json(space);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while creating space');
  }
};

module.exports = { createSpace };

