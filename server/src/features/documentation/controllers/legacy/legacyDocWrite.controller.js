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
const createDoc = async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  if (!isAdmin(req.user)) {
    return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can create legacy documents');
  }

  const { image, title, profile, author, date, type, description, content } = req.body;

  let emptyFields = [];
  if (!image) emptyFields.push('image');
  if (!title) emptyFields.push('title');
  if (!profile) emptyFields.push('profile');
  if (!author) emptyFields.push('author');
  if (!date) emptyFields.push('date');
  if (!type) emptyFields.push('type');
  if (!description) emptyFields.push('description');
  if (!content) emptyFields.push('content');

  if (emptyFields.length > 0) {
    return res.status(400).json({ error: 'Please fill in all the fields', emptyFields });
  }

  try {
    const DOC = await docService.createLegacyDoc({ image, title, profile, author, date, type, description, content });
    res.status(201).json(DOC);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteDoc = async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  if (!isAdmin(req.user)) {
    return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can delete legacy documents');
  }

  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(404).json({ error: 'No Doc' });
  }

  try {
    const deleted = await docService.deleteLegacyDoc(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json({ message: 'Doc deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateDoc = async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  if (!isAdmin(req.user)) {
    return sendError(res, 403, 'FORBIDDEN', 'Only platform admins can update legacy documents');
  }

  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(404).json({ error: 'No Doc' });
  }

  try {
    const updated = await docService.updateLegacyDoc(id, { ...req.body });
    if (!updated) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { createDoc, deleteDoc, updateDoc };

