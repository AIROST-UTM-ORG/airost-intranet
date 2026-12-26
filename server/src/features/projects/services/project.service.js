const repository = require("../repository/project.repository");
const memberRepository = require("../repository/projectMember.repository");
const {
  normalizeMemberships,
  assertUsersExist,
  applyMemberships,
} = require("./projectMember.service");
const mongoose = require("mongoose");
const AppError = require("../../../shared/errors/AppError");
const {
  NOT_FOUND,
  INTERNAL_SERVER_ERROR,
} = require("../../../shared/constants/httpStatus");
const { PROJECT_ROLES } = require("../../../shared/constants/roles");
const invalid = require("../../../shared/utils/invalid");
const { assertExactlyOneProjectLead } = require("../utils/assert");
const { throwProjectSetupConflict } = require("../utils/concurrentError");

const serializeProjects = async (documents) => {
  const projects = documents.map((project) =>
    project.toObject ? project.toObject() : project,
  );
  if (!projects.length) return projects;
  const memberships = await memberRepository.findMembershipsForProjectIds(
    projects.map(({ _id }) => _id),
  );
  const users = await repository.findUsersByIds([
    ...new Map(
      memberships.map(({ userId }) => [String(userId), userId]),
    ).values(),
  ]);
  const usersById = new Map(users.map((user) => [String(user._id), user]));
  const membershipsByProject = new Map();
  for (const membership of memberships) {
    const members =
      membershipsByProject.get(String(membership.projectId)) || [];
    const user = usersById.get(String(membership.userId));
    members.push({
      userId: String(membership.userId),
      role: membership.role,
      user: user
        ? { _id: String(user._id), name: user.name, photoUrl: user.photoUrl }
        : null,
    });
    membershipsByProject.set(String(membership.projectId), members);
  }
  return projects.map((project) => {
    const members = membershipsByProject.get(String(project._id)) || [];
    const lead = members.find(({ role }) => role === PROJECT_ROLES.LEAD);
    return {
      ...project,
      version: project.version ?? 0,
      members,
      leadId: lead?.userId || null,
      lead: lead?.user?.name || project.lead || "",
    };
  });
};

const getProjects = async () =>
  serializeProjects(await repository.findAllProjects());
const getProjectById = async (projectId) => {
  const project = await repository.findProjectByProjectId(projectId);
  if (!project)
    throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found.");
  return (await serializeProjects([project]))[0];
};
const getProjectsForUser = async (userId) =>
  serializeProjects(await repository.findProjectsForUser(userId));

const createProject = async (data) => {
  const memberships = normalizeMemberships(data);
  assertExactlyOneProjectLead(memberships);
  const users = await assertUsersExist(memberships);
  const leadMembership = memberships.find(
    ({ role }) => role === PROJECT_ROLES.LEAD,
  );
  const leadUser = users.find(
    ({ _id }) => String(_id) === String(leadMembership.userId),
  );
  if (!leadUser?.email)
    invalid("The selected project lead must have an email address.");
  await repository.ensureProjectIndexes();
  await repository.ensureMembershipIndexes();
  for (let attempt = 0; ; attempt += 1) {
    const session = await mongoose.startSession();
    let saved;
    let stage = "counter";
    try {
      await session.withTransaction(async () => {
        const projectId = await repository.allocateProjectId(session);
        const project = {
          title: data.title,
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          lead: leadUser.email,
          projectId,
        };
        stage = "project";
        saved = await repository.createProject(project, session);
        stage = "board";
        await repository.createBoard(project, session);
        stage = "memberships";
        if (memberships.length)
          await memberRepository.createMemberships(
            memberships.map((member) => ({ ...member, projectId: saved._id })),
            session,
          );
      });
      return (await serializeProjects([saved]))[0];
    } catch (error) {
      const projectIdConflict =
        stage === "project" &&
        error.code === 11000 &&
        error.keyPattern?.projectId;
      if (projectIdConflict && attempt < 2) continue;
      if (error instanceof AppError) throw error;
      throw new AppError(
        INTERNAL_SERVER_ERROR,
        "INTERNAL_SERVER_ERROR",
        "Failed to create project.",
      );
    } finally {
      await session.endSession();
    }
  }
};

const updateProjectSetup = async (projectId, data) => {
  if (
    typeof data?.version !== "number" ||
    !Number.isSafeInteger(data.version) ||
    data.version < 0
  ) {
    invalid("Project version must be a non-negative integer.");
  }
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const project = await repository.findProjectByProjectId(
        projectId,
        session,
      );
      if (!project)
        throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found.");
      if (data.members === undefined && data.lead === undefined) {
        const existing = await memberRepository.findMemberships(
          project._id,
          session,
        );
        assertExactlyOneProjectLead(existing);
      }
      const fields = {};
      if (data.title !== undefined) fields.title = data.title;
      if (data.description !== undefined) fields.description = data.description;
      updated = await repository.updateProjectSetupWithVersion(
        projectId,
        fields,
        data.version,
        session,
      );
      if (!updated) throwProjectSetupConflict();
      if (data.members !== undefined || data.lead !== undefined) {
        let membershipInput = data;
        if (data.members === undefined && data.lead !== undefined) {
          const existing = await memberRepository.findMemberships(
            project._id,
            session,
          );
          membershipInput = {
            members: existing
              .filter(
                ({ userId }) =>
                  String(userId) !== String(data.lead || "").toLowerCase(),
              )
              .map(({ userId, role }) => ({
                userId: String(userId),
                role:
                  role === PROJECT_ROLES.LEAD ? PROJECT_ROLES.MEMBER : role,
              })),
            lead: data.lead,
          };
        }
        const memberships = normalizeMemberships(membershipInput);
        assertExactlyOneProjectLead(memberships);
        updated = await applyMemberships(project, memberships, session, {
          bumpSetupVersion: false,
        });
      }
    });
  } finally {
    await session.endSession();
  }
  return (await serializeProjects([updated]))[0];
};

const deleteProject = async (id) => {
  const session = await mongoose.startSession();
  let deletedProject;
  try {
    await session.withTransaction(async () => {
      deletedProject = await repository.findProjectByProjectId(id, session);
      if (!deletedProject)
        throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found");
      await memberRepository.deleteProjectMemberships(
        deletedProject._id,
        session,
      );
      await repository.deleteProjectByProjectId(id, session);
      await repository.deleteBoard(id, session);
    });
  } finally {
    await session.endSession();
  }
  return {
    message: "Project and project board deleted successfully",
    deletedProject,
  };
};

module.exports = {
  getProjects,
  getProjectById,
  getProjectsForUser,
  createProject,
  updateProjectSetup,
  deleteProject,
};
