const modules = [
  require('./controllers/spaceRead.controller'),
  require('./controllers/spaceCreate.controller'),
  require('./controllers/spaceSettings.controller'),
  require('./controllers/spaceDelete.controller'),
  require('./controllers/documentRead.controller'),
  require('./controllers/documentCreate.controller'),
  require('./controllers/documentUpdate.controller'),
  require('./controllers/documentArchive.controller'),
  require('./adminDoc.controller'),
  require('./search.controller'),
  require('./controllers/legacyDocRead.controller'),
  require('./controllers/legacyDocWrite.controller'),
];
module.exports = Object.assign({}, ...modules);
