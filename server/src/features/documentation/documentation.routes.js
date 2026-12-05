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

router.get('/search', requireAuth, preserveLegacyResponse(searchDocuments));
router.get('/admin/spaces', requireAuth, preserveLegacyResponse(adminListSpaces));
router.patch('/admin/spaces/:spaceId/owner', requireAuth, preserveLegacyResponse(adminReassignSpaceOwner));
router.get('/spaces', requireAuth, preserveLegacyResponse(listSpaces));
router.post('/spaces', requireAuth, preserveLegacyResponse(createSpace));
router.get('/spaces/:spaceId', requireAuth, preserveLegacyResponse(getSpace));
router.patch('/spaces/:spaceId', requireAuth, preserveLegacyResponse(updateSpace));
router.delete('/spaces/:spaceId', requireAuth, preserveLegacyResponse(deleteSpace));
router.get('/spaces/:spaceId/documents', requireAuth, preserveLegacyResponse(listDocuments));
router.post('/spaces/:spaceId/documents', requireAuth, preserveLegacyResponse(createDocument));
router.patch('/documents/:documentId', requireAuth, preserveLegacyResponse(updateDocument));
router.delete('/documents/:documentId/permanent', requireAuth, preserveLegacyResponse(deleteDocumentPermanent));
router.delete('/documents/:documentId', requireAuth, preserveLegacyResponse(archiveDocument));

module.exports = router;
