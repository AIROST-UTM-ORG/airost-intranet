const { PLATFORM_ROLES } = require('../constants/roles');

const isAdmin = (user) => {
  const positions = user?.positions ?? user?.position;
  const roles = Array.isArray(positions) ? positions : [positions];
  return roles.some(
    (role) =>
      typeof role === 'string' &&
      role.trim().toLowerCase() === PLATFORM_ROLES.ADMIN,
  );
};

module.exports = isAdmin;
