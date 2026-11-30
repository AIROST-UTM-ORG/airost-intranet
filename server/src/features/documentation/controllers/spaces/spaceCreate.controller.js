const asyncHandler = require('../../../../shared/utils/asyncHandler');
const { findProjectById, createSpace: createSpaceService } = require('../../services/spaces.service');
const { validateSpaceCreate } = require('../../validation/space.validation');
const { canCreateSpace, getUserProjectRole } = require('../../docAccess');
const { sendError } = require('../../../../shared/utils/apiResponse');

const createSpace = asyncHandler(async (req, res) => {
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
    const project = await findProjectById(validation.data.projectId);
    if (!project) {
      return sendError(res, 404, 'NOT_FOUND', 'Linked project not found');
    }
  }

  const role = validation.data.projectId
    ? await getUserProjectRole(req.user._id, validation.data.projectId)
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

  const space = await createSpaceService(req.user._id, validation.data);
  return res.status(201).json(space);
});

module.exports = { createSpace };

