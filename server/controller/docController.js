// Legacy import kept until issue #90 removes the old controller path.
module.exports = {
  ...require('../src/features/documentation/controllers/search.controller'),
  ...require('../src/features/documentation/controllers/adminDoc.controller'),
  ...require('../src/features/documentation/controllers/spaces/spaceRead.controller'),
  ...require('../src/features/documentation/controllers/spaces/spaceCreate.controller'),
  ...require('../src/features/documentation/controllers/spaces/spaceSettings.controller'),
  ...require('../src/features/documentation/controllers/spaces/spaceDelete.controller'),
  ...require('../src/features/documentation/controllers/documents/documentRead.controller'),
  ...require('../src/features/documentation/controllers/documents/documentCreate.controller'),
  ...require('../src/features/documentation/controllers/documents/documentUpdate.controller'),
  ...require('../src/features/documentation/controllers/documents/documentArchive.controller'),
};
