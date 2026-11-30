const asyncHandler = require('../../../../shared/utils/asyncHandler');
const {
  getSpaceById,
  findProjectById,
  updateSpace: updateSpaceService,
} = require('../../services/spaces.service');
const { getUserProjectRole } = require('../../services/projectAccess.service');
const { isValidObjectId } = require('../../validation/validation.shared');
const { validateSpaceUpdate } = require('../../validation/space.validation');
const {
  isAdmin,
  canManageSpace,
  canViewSpace,
} = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const updateSpace = asyncHandler(async (req, res) => {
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
    const project = await findProjectById(validation.data.projectId);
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
        const targetRole = await getUserProjectRole(req.user._id, validation.data.projectId);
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

  const updatedSpace = await updateSpaceService(spaceId, validation.data, req.user._id);
  return res.status(200).json(updatedSpace);
});

module.exports = { updateSpace };

