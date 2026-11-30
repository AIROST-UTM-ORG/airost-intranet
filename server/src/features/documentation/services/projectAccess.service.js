const mongoose = require('mongoose');
const repository = require('../documentation.repository');
const { isAdmin, registerProjectRoleResolver } = require('../docAccess');

const escapeRegex = (str) =>
  str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidObjectId = (id) => {
  if (!id || typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    return false;
  }
  return String(new mongoose.Types.ObjectId(id)) === String(id);
};

const normalizeWhitespace = (str) => {
  if (!str || typeof str !== 'string') return '';
  return str.trim().replace(/\s+/g, ' ').toLowerCase();
};

const getUserProjectRole = async (userId, projectId) => {
  if (!userId || !projectId) return null;

  try {
    const member = await repository.findProjectMember(projectId, userId);
    if (member && member.role) return member.role;

    const project = await repository.findProjectById(projectId);
    if (!project || !project.lead || typeof project.lead !== 'string') return null;

    const leadValue = project.lead.trim();
    if (!leadValue) return null;

    const user = await repository.findUserById(userId);
    if (!user) return null;

    if (isValidObjectId(leadValue)) {
      return String(user._id) === leadValue ? 'lead' : null;
    }

    if (leadValue.includes('@')) {
      return user.email &&
        typeof user.email === 'string' &&
        user.email.trim().toLowerCase() === leadValue.toLowerCase()
        ? 'lead'
        : null;
    }

    const normalizedLead = normalizeWhitespace(leadValue);
    const normalizedUserName = normalizeWhitespace(user.name);
    if (!normalizedUserName || normalizedUserName !== normalizedLead) return null;

    const words = leadValue.trim().split(/\s+/).map(escapeRegex);
    const nameRegex = new RegExp(`^\\s*${words.join('\\s+')}\\s*$`, 'i');
    const matchingUsers = await repository.findUsersByName(nameRegex);

    if (
      matchingUsers.length === 1 &&
      String(matchingUsers[0]._id) === String(user._id)
    ) {
      return 'lead';
    }

    if (matchingUsers.length > 1) {
      console.warn(
        `[docAccess] Ambiguous project lead display name match for project ${projectId}: ${matchingUsers.length} users found. Denying lead role.`
      );
    }
    return null;
  } catch (err) {
    console.error('Error fetching user project role:', err);
    return null;
  }
};

registerProjectRoleResolver(getUserProjectRole);

const getUserProjectRolesMap = async (user) => {
  if (!user) return new Map();

  const userId = user._id || user.id || user;
  if (!userId) return new Map();

  try {
    let fullUser = user;
    if ((!fullUser.name || !fullUser.email) && isValidObjectId(String(userId))) {
      const dbUser = await repository.findUserById(userId, '_id name email');
      if (dbUser) fullUser = dbUser;
    }

    const userObjId = fullUser._id || fullUser.id || userId;
    const userIdStr = String(userObjId);
    const rolesMap = new Map();
    const memberships = await repository.findProjectMembersByUserId(userObjId);
    for (const membership of memberships) {
      if (membership.projectId && membership.role) {
        rolesMap.set(String(membership.projectId), membership.role);
      }
    }

    const leadConditions = [{ lead: userIdStr }];
    if (isValidObjectId(userIdStr)) {
      leadConditions.push({ lead: new mongoose.Types.ObjectId(userIdStr) });
    }

    if (fullUser.email && typeof fullUser.email === 'string') {
      const trimmedEmail = fullUser.email.trim();
      if (trimmedEmail) {
        leadConditions.push({
          lead: { $regex: new RegExp(`^\\s*${escapeRegex(trimmedEmail)}\\s*$`, 'i') },
        });
      }
    }

    if (fullUser.name && typeof fullUser.name === 'string') {
      const trimmedName = fullUser.name.trim();
      if (trimmedName) {
        const words = trimmedName.split(/\s+/).map(escapeRegex);
        const nameRegex = new RegExp(`^\\s*${words.join('\\s+')}\\s*$`, 'i');
        const matchingUsers = await repository.findUsersByName(nameRegex);

        if (
          matchingUsers.length === 1 &&
          String(matchingUsers[0]._id) === userIdStr
        ) {
          leadConditions.push({ lead: { $regex: nameRegex } });
        } else if (matchingUsers.length > 1) {
          const ambiguousProjects = await repository.findProjectsByLeadName(nameRegex);
          for (const project of ambiguousProjects) {
            console.warn(
              `[docAccess] Ambiguous project lead display name match for project ${project._id}: ${matchingUsers.length} users found. Denying lead role.`
            );
          }
        }
      }
    }

    const leadProjects = await repository.findProjectsByLeadConditions(leadConditions);
    for (const project of leadProjects) {
      const projectId = String(project._id);
      if (!rolesMap.has(projectId)) rolesMap.set(projectId, 'lead');
    }
    return rolesMap;
  } catch (err) {
    console.error('Error fetching user project roles map:', err);
    return new Map();
  }
};

const buildViewableSpacesQuery = (user, rolesMap, filter = {}) => {
  const query = {};
  if (filter.projectId) query.projectId = filter.projectId;
  if (isAdmin(user)) return query;

  const rawUserId = user._id || user.id || user;
  const userId = isValidObjectId(String(rawUserId))
    ? new mongoose.Types.ObjectId(String(rawUserId))
    : rawUserId;
  const userProjectIds = [];

  if (rolesMap && rolesMap.size > 0) {
    for (const [projectId, role] of rolesMap.entries()) {
      if (['lead', 'advisor', 'member'].includes(role)) {
        userProjectIds.push(
          isValidObjectId(projectId)
            ? new mongoose.Types.ObjectId(projectId)
            : projectId
        );
      }
    }
  }

  const orConditions = [
    { accessType: 'all' },
    { createdBy: userId },
    { accessType: 'selected', accessMembers: userId },
    { updateType: 'selected', updateMembers: userId },
  ];
  if (userProjectIds.length > 0) {
    orConditions.push(
      { accessType: 'project_members', projectId: { $in: userProjectIds } },
      { updateType: 'project_members', projectId: { $in: userProjectIds } }
    );
  }
  query.$or = orConditions;
  return query;
};

module.exports = {
  escapeRegex,
  isValidObjectId,
  getUserProjectRole,
  getUserProjectRolesMap,
  buildViewableSpacesQuery,
};
