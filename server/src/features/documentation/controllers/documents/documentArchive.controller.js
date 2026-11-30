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
const archiveDocument = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
    }

    const { documentId } = req.params;
    if (!isValidObjectId(documentId)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid documentId format');
    }

    const doc = await docService.getDocumentById(documentId);
    if (!doc) {
      return sendError(res, 404, 'NOT_FOUND', 'Document not found');
    }

    const space = await docService.getSpaceById(doc.spaceId);
    if (!space) {
      return sendError(res, 404, 'NOT_FOUND', 'Parent documentation space not found');
    }

    const role = space.projectId
      ? await docService.getUserProjectRole(req.user._id, space.projectId._id || space.projectId)
      : null;

    const canView = await canViewSpace(req.user, space, role);
    if (!canView) {
      return sendError(res, 404, 'NOT_FOUND', 'Document not found');
    }

    const canUpdate = await canUpdateSpace(req.user, space, role);
    if (!canUpdate) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to archive documents in this space');
    }

    const result = await docService.archiveDocument(documentId, req.user._id);
    return res.status(200).json(result);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while archiving document');
  }
};

const deleteDocumentPermanent = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
    }

    const { documentId } = req.params;
    if (!isValidObjectId(documentId)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid documentId format');
    }

    if (!isAdmin(req.user)) {
      return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can permanently delete documents');
    }

    const doc = await docService.getDocumentById(documentId);
    if (!doc) {
      return sendError(res, 404, 'NOT_FOUND', 'Document not found');
    }

    const result = await docService.deleteDocumentPermanent(documentId, req.user._id);
    return res.status(200).json(result);
  } catch (err) {
    return handleServiceError(res, err, 'An unexpected error occurred while deleting document');
  }
};

module.exports = { archiveDocument, deleteDocumentPermanent };

