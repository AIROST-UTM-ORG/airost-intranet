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
  const result = await repository.deleteSpaceCascade(spaceId);
  if (!result) {
    throw new AppError(404, "NOT_FOUND", "Documentation space not found", []);
  }

  emitDocEvent("space.deleted", {
    actorId: String(actorId || ""),
    spaceId: String(spaceId),
    projectId: result.projectId ? String(result.projectId) : null,
    title: result.title,
  });

  return {
    deletedSpaceId: result.deletedSpaceId,
    deletedDocumentsCount: result.deletedDocumentsCount,
  };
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
};
