const handlers = require('../../documentation.controllerHandlers');
const { preserveLegacyResponse } = require('../controllerResponse');

module.exports = {
  listSpaces: preserveLegacyResponse(handlers.listSpaces),
  createSpace: preserveLegacyResponse(handlers.createSpace),
  getSpace: preserveLegacyResponse(handlers.getSpace),
  updateSpace: preserveLegacyResponse(handlers.updateSpace),
  deleteSpace: preserveLegacyResponse(handlers.deleteSpace),
  listDocuments: preserveLegacyResponse(handlers.listDocuments),
  createDocument: preserveLegacyResponse(handlers.createDocument),
  updateDocument: preserveLegacyResponse(handlers.updateDocument),
  archiveDocument: preserveLegacyResponse(handlers.archiveDocument),
  deleteDocumentPermanent: preserveLegacyResponse(handlers.deleteDocumentPermanent),
};

