const repository = require('../repository/project.repository');
const memberRepository = require('../repository/projectMember.repository');
const history = require('./history.service');
const mongoose = require('mongoose');
const AppError = require('../../../shared/errors/AppError');
const { Types } = mongoose;
const { NOT_FOUND } = require('../../../shared/constants/httpStatus');
const boardService = require('./projectBoard.service');
const { throwConcurrentModification } = require('../utils/concurrentError');
const { TASK_EDITABLE_FIELDS } = require('../utils/taskFields');
const { assertUniqueTaskIds, assertStableTransactionVersion, assertCanChangeTask, assertTaskAssignees, assertTaskDateRange, assertStartDateNotInPast } = require('../utils/assert');
const { taskOwner, toStoredTask } = require('../utils/taskHelpers');
const { isValidObjectId } = require('../../../shared/utils/validators');
const { decorateBoard } = boardService;

const updateTask = async ({ projectId, tasks }, user) => {
  assertUniqueTaskIds([tasks], 'Submitted');
  const session = await mongoose.startSession();
  let updatedBoard;
  const transactionVersion = { initialized: false };
  try {
    await session.withTransaction(async () => {
      const board = await repository.findBoard({ projectId, 'tasks.task_id': tasks.task_id }, session);
      if (!board) throw new AppError(NOT_FOUND, 'NOT_FOUND', 'Task not found');
      assertStableTransactionVersion(board, transactionVersion);
      assertUniqueTaskIds(board.tasks || [], 'Persisted');
      const oldTask = board.tasks.find((task) => task.task_id === tasks.task_id);
      assertCanChangeTask(oldTask, user);

      const hasChanges = TASK_EDITABLE_FIELDS.some(
        (field) => Object.prototype.hasOwnProperty.call(tasks, field)
          && !history.valuesAreEqual(oldTask[field], tasks[field], field),
      );
      if (!hasChanges) {
        updatedBoard = board;
        return;
      }

      const updatedTask = toStoredTask(tasks, oldTask, user);
      assertTaskDateRange([updatedTask]);
      assertStartDateNotInPast(updatedTask.startDate, oldTask.startDate);
      await assertTaskAssignees(projectId, [updatedTask], [oldTask], session);
      const nextTasks = board.tasks.map((task) => task.task_id === oldTask.task_id ? updatedTask : task);
      updatedBoard = await repository.updateBoardTasks(projectId, nextTasks, board.__v ?? 0, session);
      if (!updatedBoard) throwConcurrentModification();
      await history.trackTaskChanges(oldTask, updatedTask, projectId, taskOwner(user), session);
    });
  } finally {
    await session.endSession();
  }
  return decorateBoard(updatedBoard);
};

const migrateLegacyTaskIdentities = async () => {
  const session = await mongoose.startSession();
  let report = { migrated: 0, unresolved: [], ambiguous: [] };
  try {
    await session.withTransaction(async () => {
      report = { migrated: 0, unresolved: [], ambiguous: [] };
      const boards = await repository.findAllBoards(session);
      for (const board of boards) {
        const project = await repository.findProjectByProjectId(board.projectId, session);
        const memberships = project ? await memberRepository.findMemberships(project._id, session) : [];
        const memberIds = new Set(memberships.map(({ userId }) => String(userId)));
        let changed = false;
        for (const task of board.tasks || []) {
          for (const field of ['assignee', 'createdBy']) {
            const value = task[field];
            if (value == null || value === '') continue;
            const context = { projectId: board.projectId, taskId: task.task_id, field, value: String(value) };
            if (field === 'assignee' && String(value).toLowerCase() === 'no_assignee') {
              task[field] = null;
              report.migrated += 1;
              changed = true;
              continue;
            }
            if (isValidObjectId(String(value))) {
              const [user] = await repository.findUsersByIds([new Types.ObjectId(String(value))], session);
              if (user) {
                if (field === 'assignee' && !memberIds.has(String(user._id))) {
                  report.unresolved.push({ ...context, reason: 'user_is_not_project_member' });
                  continue;
                }
                if (typeof value === 'string') { task[field] = user._id; report.migrated += 1; changed = true; }
                continue;
              }
            }
            const candidates = await repository.findUsersForLegacyIdentity(String(value), session);
            if (candidates.length === 0) { report.unresolved.push({ ...context, reason: 'no_matching_user' }); continue; }
            if (candidates.length > 1) { report.ambiguous.push({ ...context, candidateCount: candidates.length }); continue; }
            const user = candidates[0];
            if (field === 'assignee' && !memberIds.has(String(user._id))) {
              report.unresolved.push({ ...context, reason: 'user_is_not_project_member' });
              continue;
            }
            task[field] = user._id;
            report.migrated += 1;
            changed = true;
          }
        }
        if (changed) await repository.saveBoard(board, session);
      }
    });
  } finally { await session.endSession(); }
  return report;
};

module.exports = {
  migrateLegacyTaskIdentities,
  updateTask,
  getTaskHistory: history.getTaskHistory,
  getProjectHistory: history.getProjectHistory,
};
