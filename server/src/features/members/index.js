const User = require('./models/member.model');
const VerifiedUser = require('./models/verifiedUser.model');
const repository = require('./member.repository');

module.exports = {
  User,
  VerifiedUser,
  findUsersByIds: repository.findUsersByIds,
  findUsersForLegacyIdentity: repository.findUsersForLegacyIdentity,
};
