const User = require('./models/member.model');
const repository = require('./member.repository');

module.exports = {
  User,
  findUsersByIds: repository.findUsersByIds,
  findUsersForLegacyIdentity: repository.findUsersForLegacyIdentity,
};
