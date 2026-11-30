const docService = require('../../services');
const asyncHandler = require('../../../../shared/utils/asyncHandler');
const { isValidObjectId } = require('../../validation');
const {
  isAdmin,
  canViewSpace,
  canUpdateSpace,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const archiveDocument = asyncHandler(async (req, res) => {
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
});

const deleteDocumentPermanent = asyncHandler(async (req, res) => {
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
});

module.exports = { archiveDocument, deleteDocumentPermanent };

