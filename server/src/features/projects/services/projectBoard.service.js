const repository = require("../repository/project.repository");
const history = require("./history.service");
const mongoose = require("mongoose");
const AppError = require("../../../shared/errors/AppError");
const {
  CONFLICT,
  NOT_FOUND,
} = require("../../../shared/constants/httpStatus");
const { throwConcurrentModification } = require("../utils/concurrentError");
const {
  assertUniqueTaskIds,
  assertCanChangeTask,
  assertTaskAssignees,
  assertStableTransactionVersion,
  assertTaskDateRange,
  assertStartDateNotInPast,
} = require("../utils/assert");
const { TASK_EDITABLE_FIELDS } = require("../utils/taskFields");
const { taskOwner, toStoredTask } = require("../utils/taskHelpers");
const { storedCalendarDate } = require("../utils/calendarDate");
const { isValidObjectId } = require("../../../shared/utils/validators");


const { Types } = mongoose;

const isDuplicateProjectBoard = (error) =>
  error?.code === 11000 &&
  (error.keyPattern?.projectId === 1 ||
    Object.prototype.hasOwnProperty.call(error.keyValue || {}, "projectId"));

const prepareBoardChanges = (oldTasks, submittedTasks, user) => {
  assertUniqueTaskIds(oldTasks, "Persisted");
  assertUniqueTaskIds(submittedTasks, "Submitted");

  const oldTasksById = new Map(oldTasks.map((task) => [task.task_id, task]));
  const submittedIds = new Set(submittedTasks.map((task) => task.task_id));
  const changes = { created: [], updated: [], deleted: [] };
  const nextTasks = submittedTasks.map((submittedTask) => {
    const oldTask = oldTasksById.get(submittedTask.task_id);
    if (!oldTask) {
      const task = toStoredTask(submittedTask, null, user);
      assertStartDateNotInPast(task.startDate);
      changes.created.push(task);
      return task;
    }

    const hasChanges = TASK_EDITABLE_FIELDS.some(
      (field) =>
        Object.prototype.hasOwnProperty.call(submittedTask, field) &&
        !history.valuesAreEqual(oldTask[field], submittedTask[field], field),
    );
    if (hasChanges) {
      assertCanChangeTask(oldTask, user);
      const task = toStoredTask(submittedTask, oldTask, user);
      changes.updated.push({ oldTask, newTask: task });
      return task;
    }

    return toStoredTask({}, oldTask, user);
  });

  for (const oldTask of oldTasks) {
    if (submittedIds.has(oldTask.task_id)) continue;
    assertCanChangeTask(oldTask, user);
    changes.deleted.push(oldTask);
  }

  assertTaskDateRange(nextTasks);
  return { nextTasks, changes };
};

const recordTaskChanges = async (changes, projectId, user, session) => {
  const changedBy = taskOwner(user);
  for (const task of changes.created) {
    await history.trackTaskCreation(task, projectId, changedBy, session);
  }
  for (const { oldTask, newTask } of changes.updated) {
    await history.trackTaskChanges(
      oldTask,
      newTask,
      projectId,
      changedBy,
      session,
    );
  }
  for (const task of changes.deleted) {
    await history.trackTaskDeletion(task, projectId, changedBy, session);
  }
};

const getProjectBoard = async (projectId) => {
  const board = await repository.findBoard({ projectId });
  if (!board)
    throw new AppError(NOT_FOUND, "NOT_FOUND", "Project board not found");
  return decorateBoard(board);
};

const decorateBoard = async (board) => {
  const plainBoard = board?.toObject ? board.toObject() : board;
  if (!plainBoard) return plainBoard;
  const ids = (plainBoard.tasks || [])
    .flatMap(({ assignee, createdBy }) => [assignee, createdBy])
    .filter((id) => id && isValidObjectId(String(id)))
    .map((id) => new Types.ObjectId(String(id)));
  const users = ids.length
    ? await repository.findUsersByIds([
        ...new Map(ids.map((id) => [String(id), id])).values(),
      ])
    : [];
  const byId = new Map(users.map((user) => [String(user._id), user]));
  return {
    ...plainBoard,
    tasks: (plainBoard.tasks || []).map((task) => ({
      ...task,
      startDate: storedCalendarDate(task.startDate),
      dueDate: storedCalendarDate(task.dueDate),
      assigneeDisplay: task.assignee
        ? byId.get(String(task.assignee))?.name ||
          (isValidObjectId(String(task.assignee))
            ? ""
            : String(task.assignee))
        : "",
      createdByDisplay: task.createdBy
        ? byId.get(String(task.createdBy))?.name ||
          (isValidObjectId(String(task.createdBy))
            ? ""
            : String(task.createdBy))
        : "",
    })),
  };
};

const createOrUpdateProjectBoard = async ({ projectId, tasks }, user) => {
  const session = await mongoose.startSession();
  let result;
  const transactionVersion = { initialized: false };
  try {
    await session.withTransaction(async () => {
      const board = await repository.findBoard({ projectId }, session);
      assertStableTransactionVersion(board, transactionVersion);
      const oldTasks = board?.tasks || [];
      const { nextTasks, changes } = prepareBoardChanges(oldTasks, tasks, user);
      await assertTaskAssignees(projectId, nextTasks, oldTasks, session);

      if (!board) {
        const createdBoard = await repository.createBoard(
          { projectId, tasks: nextTasks },
          session,
        );
        await recordTaskChanges(changes, projectId, user, session);
        result = { board: await decorateBoard(createdBoard), status: 201 };
        return;
      }

      if (
        changes.created.length ||
        changes.updated.length ||
        changes.deleted.length
      ) {
        const updatedBoard = await repository.updateBoardTasks(
          projectId,
          nextTasks,
          board.__v ?? 0,
          session,
        );
        if (!updatedBoard) throwConcurrentModification();
        result = { board: await decorateBoard(updatedBoard), status: 200 };
      } else {
        result = { board: await decorateBoard(board), status: 200 };
      }
      await recordTaskChanges(changes, projectId, user, session);
    });
  } catch (error) {
    if (isDuplicateProjectBoard(error)) {
      throw new AppError(
        CONFLICT,
        "CONCURRENT_MODIFICATION",
        "Project board was created concurrently. Please reload and retry.",
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return result;
};

const refreshProjectBoard = async ({ projectId, tasks }, user) => {
  const session = await mongoose.startSession();
  let updatedBoard;
  const transactionVersion = { initialized: false };
  try {
    await session.withTransaction(async () => {
      const board = await repository.findBoard({ projectId }, session);
      if (!board)
        throw new AppError(NOT_FOUND, "NOT_FOUND", "Project board not found");
      assertStableTransactionVersion(board, transactionVersion);

      const { nextTasks, changes } = prepareBoardChanges(
        board.tasks || [],
        tasks,
        user,
      );
      await assertTaskAssignees(
        projectId,
        nextTasks,
        board.tasks || [],
        session,
      );
      if (
        !changes.created.length &&
        !changes.updated.length &&
        !changes.deleted.length
      ) {
        updatedBoard = board;
        return;
      }
      updatedBoard = await repository.updateBoardTasks(
        projectId,
        nextTasks,
        board.__v ?? 0,
        session,
      );
      if (!updatedBoard) throwConcurrentModification();
      await recordTaskChanges(changes, projectId, user, session);
    });
  } finally {
    await session.endSession();
  }
  return decorateBoard(updatedBoard);
};

module.exports = {
  getProjectBoard,
  decorateBoard,
  createOrUpdateProjectBoard,
  refreshProjectBoard,
};
