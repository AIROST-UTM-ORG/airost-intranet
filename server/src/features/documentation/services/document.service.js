const repository = require('../documentation.repository');
const AppError = require('../../../shared/errors/AppError');
const { emitDocEvent } = require('../../../../utils/docEvents');

const listDocuments = (spaceId, options = {}) => {
  const { area, includeArchived, archivedOnly } = options;
  const query = { spaceId };
  if (area) query.area = area;

  if (includeArchived === 'true') {
    if (archivedOnly === 'true') query.archived = true;
  } else {
    query.archived = false;
  }

  return repository.findDocuments(query);
};

const createDocument = async (spaceId, userId, documentData) => {
  const space = await repository.findSpaceById(spaceId);
  const doc = await repository.createDocument({
    spaceId,
    ...documentData,
    createdBy: userId,
    archived: false,
  });

  emitDocEvent('document.created', {
    actorId: String(userId),
    spaceId: String(spaceId),
    projectId: space && space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    documentId: String(doc._id),
    title: doc.title,
  });
  return doc;
};

const getDocumentById = (documentId) => repository.findDocumentById(documentId);

const updateDocument = async (documentId, updateData, actorId = null) => {
  const doc = await repository.findDocumentById(documentId);
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Document not found', []);

  const space = await repository.findSpaceById(doc.spaceId);
  const previousArchived = doc.archived;
  const isArchiving = updateData.archived === true && previousArchived === false;
  const isRestoring = updateData.archived === false && previousArchived === true;

  Object.assign(doc, updateData);
  await repository.saveDocument(doc);

  const eventType = isArchiving
    ? 'document.archived'
    : isRestoring
      ? 'document.restored'
      : 'document.updated';
  emitDocEvent(eventType, {
    actorId: String(actorId || doc.createdBy),
    spaceId: String(doc.spaceId),
    projectId: space && space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    documentId: String(doc._id),
    title: doc.title,
  });
  return doc;
};

const archiveDocument = async (documentId, actorId = null) => {
  const doc = await repository.findDocumentById(documentId);
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Document not found', []);

  const space = await repository.findSpaceById(doc.spaceId);
  doc.archived = true;
  await repository.saveDocument(doc);
  emitDocEvent('document.archived', {
    actorId: String(actorId || doc.createdBy),
    spaceId: String(doc.spaceId),
    projectId: space && space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    documentId: String(doc._id),
    title: doc.title,
  });

  return {
    message: 'Document archived successfully',
    document: doc,
  };
};

const deleteDocumentPermanent = async (documentId, actorId = null) => {
  const doc = await repository.findDocumentById(documentId);
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Document not found', []);

  const space = await repository.findSpaceById(doc.spaceId);
  const docTitle = doc.title;
  const spaceId = doc.spaceId;
  await repository.deleteDocumentById(documentId);
  emitDocEvent('document.deleted', {
    actorId: String(actorId || ''),
    spaceId: String(spaceId),
    projectId: space && space.projectId
      ? String(space.projectId._id || space.projectId)
      : null,
    documentId: String(documentId),
    title: docTitle,
  });

  return {
    message: 'Document permanently deleted',
    deletedDocumentId: documentId,
  };
};

module.exports = {
  listDocuments,
  createDocument,
  getDocumentById,
  updateDocument,
  archiveDocument,
  deleteDocumentPermanent,
};
