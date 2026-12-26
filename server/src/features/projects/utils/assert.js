const mongoose = require("mongoose");
const repository = require("../repository/project.repository");
const memberRepository = require("../repository/projectMember.repository");
const AppError = require("../../../shared/errors/AppError");
const {
  BAD_REQUEST,
  NOT_FOUND,
  FORBIDDEN,
} = require("../../../shared/constants/httpStatus");
const isAdmin = require("../../../shared/utils/isAdmin");
const invalid = require("../../../shared/utils/invalid");
const { PROJECT_ROLES } = require("../../../shared/constants/roles");
const { isValidObjectId } = require("../../../shared/utils/validators");
const { throwConcurrentModification } = require("./concurrentError");

const { Types } = mongoose;
const userIdOf = (user) => user?._id || user?.id;

const assertCanChangeTask = (task, user) => {
  const creator = String(task.createdBy || "").toLowerCase();
  const userIdentifiers = [userIdOf(user), user?.email]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());

  if (
    !user ||
    (!isAdmin(user) && !userIdentifiers.includes(creator))
  ) {
    throw new AppError(
      FORBIDDEN,
      "FORBIDDEN",
      "Only the task creator or an admin can modify or delete this task",
    );
  }
};

const assertTaskAssignees = async (projectId, tasks, oldTasks, session) => {
  const oldById = new Map((oldTasks || []).map((task) => [task.task_id, task]));
  const ids = [];
  for (const task of tasks) {
    if (!task.assignee) continue;
    if (!isValidObjectId(String(task.assignee))) {
      if (
        String(oldById.get(task.task_id)?.assignee || "") ===
        String(task.assignee)
      )
        continue;
      throw new AppError(
        BAD_REQUEST,
        "VALIDATION_ERROR",
        "Task assignee must be a valid user ID.",
      );
    }
    ids.push(new Types.ObjectId(String(task.assignee)));
  }
  const uniqueIds = [...new Map(ids.map((id) => [String(id), id])).values()];
  const project = await repository.findProjectByProjectId(projectId, session);
  if (!project)
    throw new AppError(NOT_FOUND, "NOT_FOUND", "Project not found.");
  if (!uniqueIds.length) return;
  await repository.bumpProjectVersion(projectId, session);
  const [users, memberships] = await Promise.all([
    repository.findUsersByIds(uniqueIds, session),
    memberRepository.findMemberships(project._id, session),
  ]);
  const userIds = new Set(users.map(({ _id }) => String(_id)));
  const memberIds = new Set(memberships.map(({ userId }) => String(userId)));
  for (const id of uniqueIds) {
    if (!userIds.has(String(id)))
      throw new AppError(
        NOT_FOUND,
        "USER_NOT_FOUND",
        "Task assignee was not found.",
      );
    if (!memberIds.has(String(id)))
      throw new AppError(
        FORBIDDEN,
        "ASSIGNEE_NOT_PROJECT_MEMBER",
        "Task assignee must be a member of this project.",
      );
  }
};

const assertUniqueTaskIds = (tasks, source) => {
  const ids = tasks.map((task) => task.task_id);
  if (ids.some((taskId) => typeof taskId !== "string" || !taskId.trim())) {
    throw new AppError(
      BAD_REQUEST,
      "VALIDATION_ERROR",
      `${source} tasks must have non-empty task IDs`,
    );
  }
  if (new Set(ids).size !== ids.length) {
    throw new AppError(
      BAD_REQUEST,
      "VALIDATION_ERROR",
      `${source} task IDs must be unique`,
    );
  }
};

const assertStableTransactionVersion = (board, state) => {
  const version = board ? (board.__v ?? 0) : null;
  if (!state.initialized) {
    state.initialized = true;
    state.version = version;
    return;
  }
  if (state.version !== version) throwConcurrentModification();
};

const assertExactlyOneProjectLead = (memberships) => {
  if (
    memberships.filter(({ role }) => role === PROJECT_ROLES.LEAD).length !== 1
  )
    invalid("A project must have exactly one lead.");
};

const assertTaskDateRange = (tasks) => {
  for (const task of tasks) {
    if (task.startDate == null || task.dueDate == null) continue;
    if (new Date(task.startDate).getTime() > new Date(task.dueDate).getTime()) {
      invalid("Task startDate cannot be after dueDate.");
    }
  }
};

const assertStartDateNotInPast = (newStartDate, oldStartDate) => {
  if (newStartDate == null) return;
  const newTime = new Date(newStartDate).getTime();
  if (oldStartDate != null && new Date(oldStartDate).getTime() === newTime) return;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const parsed = new Date(newStartDate);
  const newDayUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
  if (newDayUtc < todayUtc) {
    invalid("Task startDate cannot be in the past.");
  }
};

module.exports = {
  assertCanChangeTask,
  assertTaskAssignees,
  assertUniqueTaskIds,
  assertStableTransactionVersion,
  assertExactlyOneProjectLead,
  assertTaskDateRange,
  assertStartDateNotInPast,
};
