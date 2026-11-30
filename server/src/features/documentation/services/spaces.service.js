const mongoose = require('mongoose');
const repository = require("../documentation.repository");
const { isAdmin, canUpdateSpace, canManageSpace } = require("../docAccess");
const projectAccess = require("./projectAccess.service");
const AppError = require("../../../shared/errors/AppError");
const { emitDocEvent } = require("../../../../utils/docEvents");

const getViewableSpaces = async (user, filter = {}, passedRolesMap = null) => {
  if (!user) return [];

  const rolesMap =
    passedRolesMap ||
    (isAdmin(user)
      ? new Map()
      : await projectAccess.getUserProjectRolesMap(user));
  return repository.findViewableSpaces(
    projectAccess.buildViewableSpacesQuery(user, rolesMap, filter),
  );
};

const listSpaces = async (user, filter = {}) => {
  if (!user) return [];

  const rolesMap = isAdmin(user)
    ? new Map()
    : await projectAccess.getUserProjectRolesMap(user);
  const visibleSpaces = await getViewableSpaces(user, filter, rolesMap);
  if (visibleSpaces.length === 0) return [];

  const countAggregations = await repository.countActiveDocumentsBySpace(
    visibleSpaces.map((space) => space._id),
  );
  const countMap = new Map(
    countAggregations.map((item) => [String(item._id), item.count]),
  );

  const formattedSpaces = await Promise.all(
    visibleSpaces.map(async (space) => {
      const projectId = space.projectId
        ? String(space.projectId._id || space.projectId)
        : null;

      const role = projectId ? rolesMap.get(projectId) || null : null;

      const canUpdate = await canUpdateSpace(user, space, role);
      const canManage = canManageSpace(user, space);

      const activeCount = countMap.get(String(space._id)) || 0;

      return {
        _id: space._id,
        title: space.title,
        description: space.description,
        projectId: space.projectId
          ? {
              _id: space.projectId._id,
              title: space.projectId.title || space.projectId.name || "",
            }
          : null,
        createdBy: space.createdBy,
        accessType: space.accessType,
        updateType: space.updateType,
        accessMembers: space.accessMembers,
        updateMembers: space.updateMembers,
        canUpdate,
        canManage,
        isManager: canManage,
        documentCount: activeCount,
        activeDocumentCount: activeCount,
        myAccess: canUpdate ? "update" : "view",
        createdAt: space.createdAt,
        updatedAt: space.updatedAt,
      };
    }),
  );

  return formattedSpaces;
};

const createSpace = async (userId, spaceData) => {
  const space = await repository.createSpace({
    ...spaceData,
    createdBy: userId,
  });
  emitDocEvent("space.created", {
    actorId: String(userId),
    spaceId: String(space._id),
    projectId: space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    title: space.title,
  });
  return space;
};

const getSpaceById = (spaceId) => repository.findSpaceById(spaceId, true);

const getSpaceDetail = async (space, user, projectRole) => {
  const canUpdate = await canUpdateSpace(user, space, projectRole);
  const canManage = canManageSpace(user, space);
  const activeCount = await repository.countDocuments({
    spaceId: space._id,
    archived: false,
  });
  const archivedCount = canUpdate
    ? await repository.countDocuments({ spaceId: space._id, archived: true })
    : 0;
  const activeDocs = await repository.findDocumentAreas(space._id);
  const areaCounts = {
    general: 0,
    requirements: 0,
    design: 0,
    development: 0,
    testing: 0,
    deployment: 0,
  };
  for (const doc of activeDocs) {
    if (areaCounts[doc.area] !== undefined) areaCounts[doc.area] += 1;
  }

  return {
    _id: space._id,
    title: space.title,
    description: space.description,
    projectId: space.projectId
      ? {
          _id: space.projectId._id,
          title: space.projectId.title || space.projectId.name || "",
        }
      : null,
    createdBy: space.createdBy,
    accessType: space.accessType,
    updateType: space.updateType,
    accessMembers: space.accessMembers,
    updateMembers: space.updateMembers,
    canUpdate,
    canManage,
    isManager: canManage,
    documentCount: activeCount,
    activeDocumentCount: activeCount,
    archivedCount,
    archivedDocumentCount: archivedCount,
    areaCounts,
    createdAt: space.createdAt,
    updatedAt: space.updatedAt,
  };
};

const updateSpace = async (spaceId, updateData, actorId = null) => {
  const space = await repository.findSpaceById(spaceId);
  if (!space)
    throw new AppError(404, "NOT_FOUND", "Documentation space not found", []);

  Object.assign(space, updateData);
  await repository.saveSpace(space);
  emitDocEvent("space.updated", {
    actorId: String(actorId || space.createdBy),
    spaceId: String(space._id),
    projectId: space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    title: space.title,
  });
  return space;
};

const deleteSpaceCascade = async (spaceId, actorId = null) => {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const space = await repository.findSpaceById(spaceId, false, session);

      if (!space) {
        throw new AppError(
          404,
          "NOT_FOUND",
          "Documentation space not found",
          [],
        );
      }

      const deletedDocs = await repository.deleteDocumentsBySpaceId(
        space._id,
        session,
      );

      await repository.deleteSpaceById(spaceId, session);

      result = {
        deletedSpaceId: spaceId,
        deletedDocumentsCount: deletedDocs.deletedCount,
        projectId: space.projectId,
        title: space.title,
      };
    });

    emitDocEvent("space.deleted", {
      actorId: String(actorId || ""),
      spaceId: String(spaceId),
      projectId: result.projectId ? String(result.projectId) : null,
      title: result.title,
    });

    return result;
  } finally {
    await session.endSession();
  }
};

const adminListSpaces = async ({ page = 1, limit = 25, q = "" } = {}) => {
  const filter = {};
  if (q && q.trim()) {
    const regex = new RegExp(projectAccess.escapeRegex(q.trim()), "i");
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
            title: space.projectId.title || space.projectId.name || "",
          }
        : null,
      owner: space.createdBy
        ? {
            _id: space.createdBy._id,
            name: space.createdBy.name || "",
            email: space.createdBy.email || "",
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
  if (!space)
    throw new AppError(404, "NOT_FOUND", "Documentation space not found", []);

  const user = await repository.findUserById(newOwnerId, "isActive");
  if (!user || user.isActive === false) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Target user does not exist or is inactive",
      [],
    );
  }

  space.createdBy = user._id;
  await repository.saveSpace(space);
  emitDocEvent("space.owner_reassigned", {
    actorId: String(actorId),
    spaceId: String(space._id),
    projectId: space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    title: space.title,
  });
  return { space };
};

module.exports = {
  findProjectById: repository.findProjectById,
  getViewableSpaces,
  listSpaces,
  createSpace,
  getSpaceById,
  getSpaceDetail,
  updateSpace,
  deleteSpaceCascade,
  adminListSpaces,
  adminReassignSpaceOwner,
};
