const express = require('express');
const { searchDocuments } = require('./controllers/search.controller');
const {
  adminListSpaces,
  adminReassignSpaceOwner,
} = require('./controllers/adminDoc.controller');
const {
  listSpaces,
  getSpace,
} = require('./controllers/spaces/spaceRead.controller');
const { createSpace } = require('./controllers/spaces/spaceCreate.controller');
const { updateSpace } = require('./controllers/spaces/spaceSettings.controller');
const { deleteSpace } = require('./controllers/spaces/spaceDelete.controller');
const { listDocuments } = require('./controllers/documents/documentRead.controller');
const { createDocument } = require('./controllers/documents/documentCreate.controller');
const { updateDocument } = require('./controllers/documents/documentUpdate.controller');
const {
  archiveDocument,
  deleteDocumentPermanent,
} = require('./controllers/documents/documentArchive.controller');
const { preserveLegacyResponse } = require('./controllers/controllerResponse');
const { requireAuth } = require('../../middleware/authenticate');

const router = express.Router();

router.use(requireAuth);

router.get('/search', preserveLegacyResponse(searchDocuments));
router.get('/admin/spaces', preserveLegacyResponse(adminListSpaces));
router.patch('/admin/spaces/:spaceId/owner',  preserveLegacyResponse(adminReassignSpaceOwner));
router.get('/spaces', preserveLegacyResponse(listSpaces));
router.post('/spaces', preserveLegacyResponse(createSpace));
router.get('/spaces/:spaceId', preserveLegacyResponse(getSpace));
router.patch('/spaces/:spaceId',  preserveLegacyResponse(updateSpace));
router.delete('/spaces/:spaceId', preserveLegacyResponse(deleteSpace));
router.get('/spaces/:spaceId/documents', preserveLegacyResponse(listDocuments));
router.post('/spaces/:spaceId/documents',  preserveLegacyResponse(createDocument));
router.patch('/documents/:documentId',  preserveLegacyResponse(updateDocument));
router.delete('/documents/:documentId/permanent',preserveLegacyResponse(deleteDocumentPermanent));
router.delete('/documents/:documentId', preserveLegacyResponse(archiveDocument));

module.exports = router;
