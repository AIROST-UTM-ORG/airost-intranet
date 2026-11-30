const space = require('./space.service');
const document = require('./document.service');
const search = require('./search.service');
const projectAccess = require('./projectAccess.service');
const repository = require('../documentation.repository');

module.exports = { ...projectAccess, ...space, ...document, ...search,
  getLegacyDocs: repository.getLegacyDocs, getLegacyDocById: repository.getLegacyDocById,
  createLegacyDoc: repository.createLegacyDoc, deleteLegacyDoc: repository.deleteLegacyDoc,
  updateLegacyDoc: repository.updateLegacyDoc };
