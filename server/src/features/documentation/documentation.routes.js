const express = require('express');
const space = require('./controllers/spaces/space.controller');
const admin = require('./controllers/adminDoc.controller');
const search = require('./controllers/search.controller');
const { preserveLegacyResponse } = require('./controllers/controllerResponse');

const router = express.Router();
router.get('/search', preserveLegacyResponse(search.searchDocuments));
router.get('/admin/spaces', preserveLegacyResponse(admin.adminListSpaces));
router.patch('/admin/spaces/:spaceId/owner', preserveLegacyResponse(admin.adminReassignSpaceOwner));
router.get('/spaces', space.listSpaces);
router.post('/spaces', space.createSpace);
router.get('/spaces/:spaceId', space.getSpace);
router.patch('/spaces/:spaceId', space.updateSpace);
router.delete('/spaces/:spaceId', space.deleteSpace);
router.get('/spaces/:spaceId/documents', space.listDocuments);
router.post('/spaces/:spaceId/documents', space.createDocument);
router.patch('/documents/:documentId', space.updateDocument);
router.delete('/documents/:documentId/permanent', space.deleteDocumentPermanent);
router.delete('/documents/:documentId', space.archiveDocument);

module.exports = router;
