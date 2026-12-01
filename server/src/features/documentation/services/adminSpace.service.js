const repository = require('../documentation.repository');
const projectAccess = require('./projectAccess.service');
const AppError = require('../../../shared/errors/AppError');
const { emitDocEvent } = require('../../../../utils/docEvents');

const adminListSpaces = async ({ page = 1, limit = 25, q = '' } = {}) => {
  const filter = {};
  if (q && q.trim()) {
    const regex = new RegExp(projectAccess.escapeRegex(q.trim()), 'i');
    const matchingProjects = await repository.findProjectsMatchingSearch(regex);
    const matchingUsers = await repository.findUsersMatchingSearch(regex);
    filter.$or = [
      { title: { $regex: regex } },
      { projectId: { $in: matchingProjects.map((project) => project._id) } },
      { createdBy: { $in: matchingUsers.map((user) => user._id) } },
    ];
  }

  const total = await repository.countSpaces(filter);
  const spaces = await repository.findSpacesPage(
    filter,
    (page - 1) * limit,
    limit,
  );
  const activeCountMap = new Map();
  const archivedCountMap = new Map();

  if (spaces.length > 0) {
    const counts = await repository.aggregateDocumentCountsBySpace(
      spaces.map((space) => space._id),
    );
    for (const item of counts) {
      const spaceId = String(item._id.spaceId);
      const target = item._id.archived ? archivedCountMap : activeCountMap;
      target.set(spaceId, item.count);
    }
  }

  return {
    spaces: spaces.map((space) => ({
      _id: space._id,
      title: space.title,
      description: space.description,
      project: space.projectId
        ? {
            _id: space.projectId._id,
            title: space.projectId.title || space.projectId.name || '',
          }
        : null,
      owner: space.createdBy
        ? {
            _id: space.createdBy._id,
            name: space.createdBy.name || '',
            email: space.createdBy.email || '',
          }
        : null,
      accessType: space.accessType,
      updateType: space.updateType,
      accessMembersCount: Array.isArray(space.accessMembers)
        ? space.accessMembers.length
        : 0,
      updateMembersCount: Array.isArray(space.updateMembers)
        ? space.updateMembers.length
        : 0,
      documentCount: activeCountMap.get(String(space._id)) || 0,
      archivedCount: archivedCountMap.get(String(space._id)) || 0,
      createdAt: space.createdAt,
      updatedAt: space.updatedAt,
    })),
    page,
    limit,
    total,
  };
};

const adminReassignSpaceOwner = async (spaceId, newOwnerId, actorId) => {
  const space = await repository.findSpaceById(spaceId);
  if (!space) {
    throw new AppError(404, 'NOT_FOUND', 'Documentation space not found', []);
  }

  const user = await repository.findUserById(newOwnerId, 'isActive');
  if (!user || user.isActive === false) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Target user does not exist or is inactive',
      [],
    );
  }

  space.createdBy = user._id;
  await repository.saveSpace(space);
  emitDocEvent('space.owner_reassigned', {
    actorId: String(actorId),
    spaceId: String(space._id),
    projectId: space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    title: space.title,
  });
  return { space };
};

module.exports = { adminListSpaces, adminReassignSpaceOwner };
