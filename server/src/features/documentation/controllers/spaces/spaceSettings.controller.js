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
const updateSpace = async (req, res) => {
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

    const canManage = canManageSpace(req.user, space);
    if (!canManage) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to manage this space');
    }

    const validation = validateSpaceUpdate(req.body, space);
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

    if (!isAdmin(req.user)) {
      if (validation.data.hasOwnProperty('projectId')) {
        if (!validation.data.projectId) {
          return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can convert spaces to standalone');
        }
        const currentProjId = space.projectId ? String(space.projectId._id || space.projectId) : null;
        const targetProjId = String(validation.data.projectId);
        if (currentProjId !== targetProjId) {
          const targetRole = await docService.getUserProjectRole(req.user._id, validation.data.projectId);
          if (targetRole !== 'lead') {
            return sendError(
              res,
              403,
              'FORBIDDEN',
              'You must be the project lead of the target project to transfer this space'
            );
          }
        }
      }
    }

    const updatedSpace = await docService.updateSpace(spaceId, validation.data, req.user._id);
    return res.status(200).json(updatedSpace);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while updating space');
  }
};

module.exports = { updateSpace };

