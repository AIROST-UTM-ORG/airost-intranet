const express = require('express');
const space = require('./controllers/space.controller');
const admin = require('./controllers/adminDoc.controller');
const search = require('./controllers/search.controller');
const legacy = require('./documentation.controllerHandlers');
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
router.get('/', preserveLegacyResponse(legacy.getDocs));
router.get('/:id', preserveLegacyResponse(legacy.getDoc));
router.post('/', preserveLegacyResponse(legacy.createDoc));
router.delete('/:id', preserveLegacyResponse(legacy.deleteDoc));
router.patch('/:id', preserveLegacyResponse(legacy.updateDoc));

module.exports = router;
