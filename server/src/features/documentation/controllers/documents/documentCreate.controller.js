const asyncHandler = require('../../../../shared/utils/asyncHandler');
const { getSpaceById } = require('../../services/spaces.service');
const { createDocument: createDocumentService } = require('../../services/document.service');
const { getUserProjectRole } = require('../../services/projectAccess.service');
const {
  isValidObjectId,
} = require('../../validation/validation.shared');
const { validateDocumentCreate } = require('../../validation/document.validation');
const {
  canViewSpace,
  canUpdateSpace,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const createDocument = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  const { spaceId } = req.params;
  if (!isValidObjectId(spaceId)) {
    return sendError(res, 400, 'INVALID_ID', 'Invalid spaceId format');
  }

  const space = await getSpaceById(spaceId);
  if (!space) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const role = space.projectId
    ? await getUserProjectRole(req.user._id, space.projectId._id || space.projectId)
    : null;

  const canView = await canViewSpace(req.user, space, role);
  if (!canView) {
    return sendError(res, 404, 'NOT_FOUND', 'Documentation space not found');
  }

  const canUpdate = await canUpdateSpace(req.user, space, role);
  if (!canUpdate) {
    return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to add documents to this space');
  }

  const validation = validateDocumentCreate(req.body);
  if (!validation.valid) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed', validation.details);
  }

  const doc = await createDocumentService(spaceId, req.user._id, validation.data);
  return res.status(201).json(doc);
});

module.exports = { createDocument };

