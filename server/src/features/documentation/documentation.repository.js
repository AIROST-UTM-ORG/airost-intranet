const DocumentationSpace = require('./models/documentationSpace.model');
const Document = require('./models/document.model');
const Project = require('../../../models/Project');
const ProjectMember = require('../../../models/ProjectMember');
const User = require('../../../models/User');
const Doc = require('./models/doc.model');

const findProjectMember = (projectId, userId) =>
  ProjectMember.findOne({ projectId, userId });

const findProjectById = (projectId) => Project.findById(projectId);

const findUserById = (userId, projection) => {
  const query = User.findById(userId);
  return projection ? query.select(projection).lean() : query.lean();
};

const findProjectMembersByUserId = (userId) =>
  ProjectMember.find({ userId }).select('projectId role').lean();

const findUsersByName = (nameRegex) =>
  User.find({ name: { $regex: nameRegex } }).select('_id name').lean();

const findProjectsByLeadConditions = (conditions) =>
  Project.find({ $or: conditions }).select('_id lead').lean();

const findProjectsByLeadName = (nameRegex) =>
  Project.find({ lead: { $regex: nameRegex } }).select('_id').lean();

const findViewableSpaces = (query) =>
  DocumentationSpace.find(query)
    .populate('projectId', '_id title name')
    .sort({ createdAt: -1 });

const createSpace = (data) => DocumentationSpace.create(data);

const findSpaceById = (spaceId, populateReferences = false) => {
  let query = DocumentationSpace.findById(spaceId);
  if (populateReferences) {
    query = query
      .populate('projectId', '_id title name')
      .populate('accessMembers', '_id name')
      .populate('updateMembers', '_id name');
  }
  return query;
};

const saveSpace = (space) => space.save();
const deleteDocumentsBySpaceId = (spaceId) => Document.deleteMany({ spaceId });
const deleteSpaceById = (spaceId) => DocumentationSpace.findByIdAndDelete(spaceId);

const findProjectsMatchingSearch = (regex) =>
  Project.find({
    $or: [{ title: { $regex: regex } }, { name: { $regex: regex } }],
  }).select('_id');

const findUsersMatchingSearch = (regex) =>
  User.find({
    $or: [{ name: { $regex: regex } }, { email: { $regex: regex } }],
  }).select('_id');

const countSpaces = (filter) => DocumentationSpace.countDocuments(filter);

const findSpacesPage = (filter, skip, limit) =>
  DocumentationSpace.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('projectId', '_id title name')
    .populate('createdBy', '_id name email');

const aggregateDocumentCountsBySpace = (spaceIds) =>
  Document.aggregate([
    { $match: { spaceId: { $in: spaceIds } } },
    {
      $group: {
        _id: { spaceId: '$spaceId', archived: '$archived' },
        count: { $sum: 1 },
      },
    },
  ]);

const findUserByIdForReassignment = (userId) =>
  User.findById(userId);

const countActiveDocumentsBySpace = (spaceIds) =>
  Document.aggregate([
    { $match: { spaceId: { $in: spaceIds }, archived: false } },
    { $group: { _id: '$spaceId', count: { $sum: 1 } } },
  ]);

const countDocuments = (filter) => Document.countDocuments(filter);
const findDocumentAreas = (spaceId) =>
  Document.find({ spaceId, archived: false }, 'area');

const findDocuments = (query, sort = { createdAt: -1 }) => {
  const documents = Document.find(query);
  return sort ? documents.sort(sort) : documents;
};
const findDocumentsForSearch = (query) =>
  Document.find(query)
    .select('_id title url provider area spaceId')
    .lean();
const createDocument = (data) => Document.create(data);
const findDocumentById = (documentId) => Document.findById(documentId);
const saveDocument = (document) => document.save();
const deleteDocumentById = (documentId) => Document.findByIdAndDelete(documentId);

const getLegacyDocs = () => Doc.find({}).sort({ createdAt: -1 });
const getLegacyDocById = (id) => Doc.findById(id);
const createLegacyDoc = (data) => Doc.create(data);
const deleteLegacyDoc = (id) => Doc.findOneAndDelete({ _id: id });
const updateLegacyDoc = (id, data) =>
  Doc.findByIdAndUpdate({ _id: id }, { ...data }, { new: true });

module.exports = {
  findProjectMember,
  findProjectById,
  findUserById,
  findProjectMembersByUserId,
  findUsersByName,
  findProjectsByLeadConditions,
  findProjectsByLeadName,
  findViewableSpaces,
  createSpace,
  findSpaceById,
  saveSpace,
  deleteDocumentsBySpaceId,
  deleteSpaceById,
  findProjectsMatchingSearch,
  findUsersMatchingSearch,
  countSpaces,
  findSpacesPage,
  aggregateDocumentCountsBySpace,
  findUserByIdForReassignment,
  countActiveDocumentsBySpace,
  countDocuments,
  findDocumentAreas,
  findDocuments,
  findDocumentsForSearch,
  createDocument,
  findDocumentById,
  saveDocument,
  deleteDocumentById,
  getLegacyDocs,
  getLegacyDocById,
  createLegacyDoc,
  deleteLegacyDoc,
  updateLegacyDoc,
};
