const repository = require("../repository/project.repository");
const memberRepository = require("../repository/projectMember.repository");
const mongoose = require("mongoose");
const AppError = require("../../../shared/errors/AppError");
const {
  NOT_FOUND,
  CONFLICT,
} = require("../../../shared/constants/httpStatus");
const { PROJECT_ROLES } = require("../../../shared/constants/roles");
const invalid = require("../../../shared/utils/invalid");
const { isValidObjectId } = require("../../../shared/utils/validators");
const { assertExactlyOneProjectLead } = require("../utils/assert");

const roleValues = Object.values(PROJECT_ROLES);
const validUserId = (id) =>
  (typeof id === "string" || id instanceof mongoose.Types.ObjectId) &&
  isValidObjectId(String(id));

const normalizeMemberships = (data) => {
  const entries = Array.isArray(data.members) ? [...data.members] : [];
  if (data.lead !== undefined && data.lead !== null && data.lead !== "") {
    if (!validUserId(data.lead))
      invalid("Project lead must be a valid user ID.");
    entries.push({ userId: String(data.lead), role: PROJECT_ROLES.LEAD });
  }
  const normalized = entries.map((entry) => {
    if (!entry || !validUserId(entry.userId))
      invalid("Each project member must reference a valid user ID.");
    if (!roleValues.includes(entry.role))
      invalid("Project member role must be lead, advisor, or member.");
    return {
      userId: new mongoose.Types.ObjectId(String(entry.userId)),
      role: entry.role,
    };
  });
  const userIds = normalized.map(({ userId }) => String(userId));
  if (new Set(userIds).size !== userIds.length)
    invalid("A user can only have one role in a project.");
  if (normalized.filter(({ role }) => role === PROJECT_ROLES.LEAD).length > 1)
    invalid("A project can have no more than one lead.");
  return normalized;
};

const assertUsersExist = async (members, session) => {
  const ids = members.map(({ userId }) => userId);
  if (!ids.length) return [];
  const found = await repository.findUsersByIds(ids, session);
  if (found.length !== ids.length)
    throw new AppError(
      NOT_FOUND,
      "USER_NOT_FOUND",
      "One or more project members were not found.",
    );
  return found;
};

const userIdentityValues = async (userId, session) => {
  const users = await repository.findUsersByIds([userId], session);
  const user = users[0];
  return user ? [user.email, user.name].filter(Boolean) : [];
};

const assertNoAssignedTasks = async (projectId, userId, session) => {
  const legacyValues = await userIdentityValues(userId, session);
  const assigned = await repository.findAssignedTask(
    projectId,
    userId,
    legacyValues,
    session,
  );
  if (assigned)
    throw new AppError(
      CONFLICT,
      "MEMBER_HAS_ASSIGNED_TASKS",
      "Reassign or unassign this member’s tasks before removing them from the project.",
    );
};

const setProjectMemberRole = async (
  projectId,
  userId,
  role,
  requireExisting,
) => {
  if (!roleValues.includes(role))
    invalid("Project member role must be lead, advisor, or member.");
  if (!validUserId(userId))
    invalid("Project member must reference a valid user ID.");
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const project = await repository.findProjectByProjectId(
        projectId,
        session,
      );
      if (!project)
        throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found.");
      const existing = await memberRepository.findMemberships(
        project._id,
        session,
      );
      const current = existing.find(
        ({ userId: existingId }) => String(existingId) === String(userId),
      );
      if (requireExisting && !current)
        throw new AppError(
          NOT_FOUND,
          "MEMBERSHIP_NOT_FOUND",
          "Project membership not found.",
        );
      const members = existing
        .filter(
          ({ userId: existingId }) => String(existingId) !== String(userId),
        )
        .map(({ userId: existingId, role: existingRole }) => ({
          userId: String(existingId),
          role:
            role === PROJECT_ROLES.LEAD && existingRole === PROJECT_ROLES.LEAD
              ? PROJECT_ROLES.MEMBER
              : existingRole,
        }));
      members.push({ userId: String(userId), role });
      const nextMemberships = normalizeMemberships({ members });
      assertExactlyOneProjectLead(nextMemberships);
      await applyMemberships(project, nextMemberships, session);
      result = await memberRepository.findMembership(
        project._id,
        userId,
        session,
      );
    });
  } finally {
    await session.endSession();
  }
  return result;
};

const assignProjectMember = (projectId, userId, role) =>
  setProjectMemberRole(projectId, userId, role, false);

const updateProjectMember = (projectId, userId, role) =>
  setProjectMemberRole(projectId, userId, role, true);

const removeProjectMember = async (projectId, userId) => {
  if (!validUserId(userId))
    invalid("Project member must reference a valid user ID.");
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const project = await repository.findProjectByProjectId(
        projectId,
        session,
      );
      if (!project)
        throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found.");
      const memberships = await memberRepository.findMemberships(
        project._id,
        session,
      );
      const membership = memberships.find(
        ({ userId: memberUserId }) => String(memberUserId) === String(userId),
      );
      if (!membership)
        throw new AppError(
          NOT_FOUND,
          "MEMBERSHIP_NOT_FOUND",
          "Project membership not found.",
        );
      const remainingMemberships = memberships.filter(
        ({ userId: memberUserId }) => String(memberUserId) !== String(userId),
      );
      assertExactlyOneProjectLead(remainingMemberships);
      await repository.bumpProjectVersion(projectId, session);
      await repository.incrementProjectSetupVersion(projectId, session);
      await assertNoAssignedTasks(projectId, userId, session);
      await memberRepository.deleteMembership(project._id, userId, session);
    });
  } finally {
    await session.endSession();
  }
};

const applyMemberships = async (
  project,
  nextMemberships,
  session,
  { bumpSetupVersion = true } = {},
) => {
  assertExactlyOneProjectLead(nextMemberships);
  const users = await assertUsersExist(nextMemberships, session);
  const leadMembership = nextMemberships.find(
    ({ role }) => role === PROJECT_ROLES.LEAD,
  );
  const leadUser = users.find(
    ({ _id }) => String(_id) === String(leadMembership.userId),
  );
  if (!leadUser?.email)
    invalid("The selected project lead must have an email address.");
  const existing = await memberRepository.findMemberships(project._id, session);
  const nextByUser = new Map(
    nextMemberships.map((member) => [String(member.userId), member]),
  );
  const existingByUser = new Map(
    existing.map((member) => [String(member.userId), member]),
  );
  await repository.bumpProjectVersion(project.projectId, session);
  if (bumpSetupVersion) {
    await repository.incrementProjectSetupVersion(project.projectId, session);
  }

  const removalOrder = [...existing].sort(
    (left, right) =>
      Number(right.role === PROJECT_ROLES.LEAD) -
      Number(left.role === PROJECT_ROLES.LEAD),
  );
  for (const member of removalOrder) {
    const key = String(member.userId);
    const replacement = nextByUser.get(key);
    if (!replacement) {
      await assertNoAssignedTasks(project.projectId, member.userId, session);
      await memberRepository.deleteMembership(
        project._id,
        member.userId,
        session,
      );
    } else if (replacement.role !== member.role) {
      await memberRepository.updateMembership(
        project._id,
        member.userId,
        replacement.role,
        session,
      );
    }
  }
  for (const [key, member] of nextByUser) {
    if (!existingByUser.has(key))
      await memberRepository.createMembership(
        { ...member, projectId: project._id },
        session,
      );
  }
  return repository.updateProjectByProjectId(
    project.projectId,
    { lead: leadUser.email },
    session,
  );
};

module.exports = {
  normalizeMemberships,
  assertUsersExist,
  applyMemberships,
  assignProjectMember,
  updateProjectMember,
  removeProjectMember,
};
