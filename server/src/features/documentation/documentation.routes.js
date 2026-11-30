const express = require('express');
const controllers = require('./controllers');
const { preserveLegacyResponse } = require('./controllers/controllerResponse');

const router = express.Router();
router.get('/search', preserveLegacyResponse(controllers.searchDocuments));
router.get('/admin/spaces', preserveLegacyResponse(controllers.adminListSpaces));
router.patch('/admin/spaces/:spaceId/owner', preserveLegacyResponse(controllers.adminReassignSpaceOwner));
router.get('/spaces', preserveLegacyResponse(controllers.listSpaces));
router.post('/spaces', preserveLegacyResponse(controllers.createSpace));
router.get('/spaces/:spaceId', preserveLegacyResponse(controllers.getSpace));
router.patch('/spaces/:spaceId', preserveLegacyResponse(controllers.updateSpace));
router.delete('/spaces/:spaceId', preserveLegacyResponse(controllers.deleteSpace));
router.get('/spaces/:spaceId/documents', preserveLegacyResponse(controllers.listDocuments));
router.post('/spaces/:spaceId/documents', preserveLegacyResponse(controllers.createDocument));
router.patch('/documents/:documentId', preserveLegacyResponse(controllers.updateDocument));
router.delete('/documents/:documentId/permanent', preserveLegacyResponse(controllers.deleteDocumentPermanent));
router.delete('/documents/:documentId', preserveLegacyResponse(controllers.archiveDocument));

module.exports = router;
