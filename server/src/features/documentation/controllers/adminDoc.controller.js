const asyncHandler = require('../../../shared/utils/asyncHandler');
const {
  adminListSpaces: adminListSpacesService,
  adminReassignSpaceOwner: adminReassignSpaceOwnerService,
} = require('../services/adminSpace.service');
const { isValidObjectId } = require('../validation/validation.shared');
const {
  validateAdminSpacesQuery,
  validateReassignOwner,
} = require('../validation/query.validation');
const { isAdmin } = require('../docAccess');
const { sendError } = require('../../../shared/utils/apiResponse');

const adminListSpaces = asyncHandler(async (req, res) => {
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

  const result = await adminListSpacesService(validation.data);
  return res.status(200).json(result);
});

const adminReassignSpaceOwner = asyncHandler(async (req, res) => {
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

  const result = await adminReassignSpaceOwnerService(spaceId, validation.data.userId, req.user._id);
  return res.status(200).json(result);
});

module.exports = { adminListSpaces, adminReassignSpaceOwner };

