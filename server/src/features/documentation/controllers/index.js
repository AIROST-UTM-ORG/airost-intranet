module.exports = {
  ...require('./spaces/spaceRead.controller'),
  ...require('./spaces/spaceCreate.controller'),
  ...require('./spaces/spaceSettings.controller'),
  ...require('./spaces/spaceDelete.controller'),
  ...require('./documents/documentRead.controller'),
  ...require('./documents/documentCreate.controller'),
  ...require('./documents/documentUpdate.controller'),
  ...require('./documents/documentArchive.controller'),
  ...require('./adminDoc.controller'),
  ...require('./search.controller'),
};
