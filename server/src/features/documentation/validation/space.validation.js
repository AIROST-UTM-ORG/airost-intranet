const { VALID_ACCESS_TYPES, VALID_UPDATE_TYPES, isValidObjectId } = require('./validation.shared');

/**
 * Validates creation payload for DocumentationSpace.
 */
const validateSpaceCreate = (body) => {
  const allowedFields = [
    'title',
    'description',
    'projectId',
    'accessType',
    'updateType',
    'accessMembers',
    'updateMembers',
  ];

  const details = [];
  let hasInvalidId = false;

  // Unknown fields check
  const bodyKeys = Object.keys(body || {});
  for (const key of bodyKeys) {
    if (!allowedFields.includes(key)) {
      details.push({ field: key, message: `Unknown field '${key}' is not allowed` });
    }
  }

  // Title
  let title = body.title;
  if (title === undefined || title === null || typeof title !== 'string') {
    details.push({ field: 'title', message: 'Title is required' });
  } else {
    title = title.trim();
    if (title.length < 1 || title.length > 120) {
      details.push({ field: 'title', message: 'Title must be between 1 and 120 characters' });
    }
  }

  // Description
  let description = body.description;
  if (description === undefined || description === null || typeof description !== 'string') {
    details.push({ field: 'description', message: 'Description is required' });
  } else {
    description = description.trim();
    if (description.length < 1 || description.length > 1000) {
      details.push({ field: 'description', message: 'Description must be between 1 and 1000 characters' });
    }
  }

  // ProjectId (optional/nullable)
  let projectId = body.projectId;
  if (projectId === undefined || projectId === null || projectId === '') {
    projectId = null;
  } else {
    if (!isValidObjectId(projectId)) {
      hasInvalidId = true;
      details.push({ field: 'projectId', message: 'Invalid projectId format' });
    }
  }

  // AccessType
  let accessType = body.accessType || 'all';
  if (!VALID_ACCESS_TYPES.includes(accessType)) {
    details.push({
      field: 'accessType',
      message: `accessType must be one of: ${VALID_ACCESS_TYPES.join(', ')}`,
    });
  }

  // UpdateType
  let updateType = body.updateType || 'selected';
  if (!VALID_UPDATE_TYPES.includes(updateType)) {
    details.push({
      field: 'updateType',
      message: `updateType must be one of: ${VALID_UPDATE_TYPES.join(', ')}`,
    });
  }

  // Standalone check: if projectId is null, project_members is invalid
  if (!projectId) {
    if (accessType === 'project_members') {
      details.push({
        field: 'accessType',
        message: "accessType 'project_members' cannot be used on a standalone space",
      });
    }
    if (updateType === 'project_members') {
      details.push({
        field: 'updateType',
        message: "updateType 'project_members' cannot be used on a standalone space",
      });
    }
  }

  // AccessMembers & UpdateMembers
  let accessMembers = [];
  if (accessType === 'selected') {
    if (body.accessMembers !== undefined) {
      if (!Array.isArray(body.accessMembers)) {
        details.push({ field: 'accessMembers', message: 'accessMembers must be an array' });
      } else {
        const unique = [];
        for (const id of body.accessMembers) {
          if (!isValidObjectId(id)) {
            hasInvalidId = true;
            details.push({ field: 'accessMembers', message: `Invalid member ID: ${id}` });
          } else if (!unique.includes(String(id))) {
            unique.push(String(id));
          }
        }
        accessMembers = unique;
      }
    }
  }

  let updateMembers = [];
  if (updateType === 'selected') {
    if (body.updateMembers !== undefined) {
      if (!Array.isArray(body.updateMembers)) {
        details.push({ field: 'updateMembers', message: 'updateMembers must be an array' });
      } else {
        const unique = [];
        for (const id of body.updateMembers) {
          if (!isValidObjectId(id)) {
            hasInvalidId = true;
            details.push({ field: 'updateMembers', message: `Invalid member ID: ${id}` });
          } else if (!unique.includes(String(id))) {
            unique.push(String(id));
          }
        }
        updateMembers = unique;
      }
    }
  }

  return {
    valid: details.length === 0,
    hasInvalidId,
    details,
    data: details.length === 0 ? {
      title,
      description,
      projectId,
      accessType,
      updateType,
      accessMembers,
      updateMembers,
    } : null,
  };
};

/**
 * Validates update payload for DocumentationSpace.
 */
const validateSpaceUpdate = (body, currentSpace) => {
  const allowedFields = [
    'title',
    'description',
    'projectId',
    'accessType',
    'updateType',
    'accessMembers',
    'updateMembers',
  ];

  const details = [];
  let hasInvalidId = false;

  const bodyKeys = Object.keys(body || {});
  if (bodyKeys.length === 0) {
    return {
      valid: false,
      hasInvalidId: false,
      details: [{ field: 'body', message: 'At least one field must be provided for update' }],
      data: null,
    };
  }

  for (const key of bodyKeys) {
    if (!allowedFields.includes(key)) {
      details.push({ field: key, message: `Unknown field '${key}' is not allowed` });
    }
  }

  const updateData = {};

  // Title
  if (body.title !== undefined) {
    if (typeof body.title !== 'string') {
      details.push({ field: 'title', message: 'Title must be a string' });
    } else {
      const trimmed = body.title.trim();
      if (trimmed.length < 1 || trimmed.length > 120) {
        details.push({ field: 'title', message: 'Title must be between 1 and 120 characters' });
      } else {
        updateData.title = trimmed;
      }
    }
  }

  // Description
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      details.push({ field: 'description', message: 'Description must be a string' });
    } else {
      const trimmed = body.description.trim();
      if (trimmed.length < 1 || trimmed.length > 1000) {
        details.push({ field: 'description', message: 'Description must be between 1 and 1000 characters' });
      } else {
        updateData.description = trimmed;
      }
    }
  }

  // ProjectId
  let effectiveProjectId = currentSpace ? currentSpace.projectId : null;
  if (body.projectId !== undefined) {
    if (body.projectId === null || body.projectId === '') {
      updateData.projectId = null;
      effectiveProjectId = null;
    } else {
      if (!isValidObjectId(body.projectId)) {
        hasInvalidId = true;
        details.push({ field: 'projectId', message: 'Invalid projectId format' });
      } else {
        updateData.projectId = body.projectId;
        effectiveProjectId = body.projectId;
      }
    }
  }

  // AccessType
  let effectiveAccessType = currentSpace ? currentSpace.accessType : 'all';
  if (body.accessType !== undefined) {
    if (!VALID_ACCESS_TYPES.includes(body.accessType)) {
      details.push({
        field: 'accessType',
        message: `accessType must be one of: ${VALID_ACCESS_TYPES.join(', ')}`,
      });
    } else {
      updateData.accessType = body.accessType;
      effectiveAccessType = body.accessType;
    }
  }

  // UpdateType
  let effectiveUpdateType = currentSpace ? currentSpace.updateType : 'selected';
  if (body.updateType !== undefined) {
    if (!VALID_UPDATE_TYPES.includes(body.updateType)) {
      details.push({
        field: 'updateType',
        message: `updateType must be one of: ${VALID_UPDATE_TYPES.join(', ')}`,
      });
    } else {
      updateData.updateType = body.updateType;
      effectiveUpdateType = body.updateType;
    }
  }

  // Standalone check with effective values
  if (!effectiveProjectId) {
    if (effectiveAccessType === 'project_members') {
      details.push({
        field: 'accessType',
        message: "accessType 'project_members' cannot be used on a standalone space",
      });
    }
    if (effectiveUpdateType === 'project_members') {
      details.push({
        field: 'updateType',
        message: "updateType 'project_members' cannot be used on a standalone space",
      });
    }
  }

  // AccessMembers
  if (effectiveAccessType === 'selected') {
    if (body.accessMembers !== undefined) {
      if (!Array.isArray(body.accessMembers)) {
        details.push({ field: 'accessMembers', message: 'accessMembers must be an array' });
      } else {
        const unique = [];
        for (const id of body.accessMembers) {
          if (!isValidObjectId(id)) {
            hasInvalidId = true;
            details.push({ field: 'accessMembers', message: `Invalid member ID: ${id}` });
          } else if (!unique.includes(String(id))) {
            unique.push(String(id));
          }
        }
        updateData.accessMembers = unique;
      }
    }
  } else {
    updateData.accessMembers = [];
  }

  // UpdateMembers
  if (effectiveUpdateType === 'selected') {
    if (body.updateMembers !== undefined) {
      if (!Array.isArray(body.updateMembers)) {
        details.push({ field: 'updateMembers', message: 'updateMembers must be an array' });
      } else {
        const unique = [];
        for (const id of body.updateMembers) {
          if (!isValidObjectId(id)) {
            hasInvalidId = true;
            details.push({ field: 'updateMembers', message: `Invalid member ID: ${id}` });
          } else if (!unique.includes(String(id))) {
            unique.push(String(id));
          }
        }
        updateData.updateMembers = unique;
      }
    }
  } else {
    updateData.updateMembers = [];
  }

  return {
    valid: details.length === 0,
    hasInvalidId,
    details,
    data: details.length === 0 ? updateData : null,
  };
};

module.exports = { validateSpaceCreate, validateSpaceUpdate };
