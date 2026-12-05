const repository = require('../documentation.repository');
const { isAdmin } = require('../docAccess');
const projectAccess = require('./projectAccess.service');
const { getViewableSpaces } = require('./spaces.service');

const searchDocuments = async (user, { q, limit = 10 }) => {
  const rolesMap = isAdmin(user)
    ? new Map()
    : await projectAccess.getUserProjectRolesMap(user);
  const viewableSpaces = await getViewableSpaces(user, {}, rolesMap);
  if (viewableSpaces.length === 0) return { documents: [] };

  const spaceMap = new Map();
  const viewableSpaceIds = [];
  for (const space of viewableSpaces) {
    viewableSpaceIds.push(space._id);
    spaceMap.set(String(space._id), {
      _id: space._id,
      title: space.title,
    });
  }

  const titleRegex = new RegExp(projectAccess.escapeRegex(q), 'i');
  const docs = await repository.findDocumentsForSearch({
    spaceId: { $in: viewableSpaceIds },
    archived: false,
    title: { $regex: titleRegex },
  });

  const lowerQ = q.toLowerCase();
  docs.sort((a, b) => {
    const aTitle = (a.title || '').toLowerCase();
    const bTitle = (b.title || '').toLowerCase();
    const aStarts = aTitle.startsWith(lowerQ);
    const bStarts = bTitle.startsWith(lowerQ);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    return aTitle.localeCompare(bTitle);
  });

  const formattedDocuments = docs.slice(0, limit).map((doc) => ({
    _id: doc._id,
    title: doc.title,
    url: doc.url,
    provider: doc.provider,
    area: doc.area,
    spaceId: doc.spaceId,
    space: spaceMap.get(String(doc.spaceId)) || { _id: doc.spaceId, title: '' },
  }));
  return { documents: formattedDocuments };
};

module.exports = { searchDocuments };
