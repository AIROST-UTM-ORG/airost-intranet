jest.mock('../../../src/features/projects/repository/project.repository', () => ({
  findBoard: jest.fn(),
  createBoard: jest.fn(),
  saveBoard: jest.fn(),
  updateBoardTasks: jest.fn(),
  findProjectByProjectId: jest.fn(),
  findUsersByIds: jest.fn(),
  bumpProjectVersion: jest.fn(),
  updateTask: jest.fn(),
}));

jest.mock('../../../src/features/projects/repository/projectMember.repository', () => ({
  findMemberships: jest.fn(),
}));

jest.mock('../../../src/features/projects/services/history.service', () => ({
  trackTaskCreation: jest.fn(),
  trackTaskChanges: jest.fn(),
  trackTaskDeletion: jest.fn(),
  valuesAreEqual: (oldValue, newValue, field) => {
    if (oldValue == null && newValue == null) return true;
    if (oldValue == null || newValue == null) return false;
    if (field === 'dueDate' || field === 'startDate') return new Date(oldValue).toISOString() === new Date(newValue).toISOString();
    if (field === 'assignee') return String(oldValue) === String(newValue);
    return typeof oldValue === 'string' && typeof newValue === 'string'
      ? oldValue.trim() === newValue.trim()
      : oldValue === newValue;
  },
}));

const mongoose = require('mongoose');
const repository = require('../../../src/features/projects/repository/project.repository');
const memberRepository = require('../../../src/features/projects/repository/projectMember.repository');
const history = require('../../../src/features/projects/services/history.service');
const projectBoardService = require('../../../src/features/projects/services/projectBoard.service');
const taskService = require('../../../src/features/projects/services/task.service');

describe('projects task service authorization and history', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    repository.findProjectByProjectId.mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
    });
    repository.findUsersByIds.mockResolvedValue([]);
    memberRepository.findMemberships.mockResolvedValue([]);
    jest.spyOn(mongoose, 'startSession').mockResolvedValue({
      withTransaction: jest.fn((callback) => callback()),
      endSession: jest.fn(),
    });
  });

  test('rejects duplicate replacement IDs before persisting board changes', async () => {
    const board = { tasks: [] };
    repository.findBoard.mockResolvedValue(board);

    await expect(projectBoardService.refreshProjectBoard({
      projectId: 2,
      tasks: [{ task_id: 'duplicate' }, { task_id: 'duplicate' }],
    }, { email: 'admin@example.com', positions: ['admin'] })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(repository.updateBoardTasks).not.toHaveBeenCalled();
  });

  test('checks ownership before removing a task and records deletion for its owner', async () => {
    const ownerId = '64a000000000000000000001';
    const protectedTask = { task_id: 'protected', title: 'Keep', createdBy: ownerId };
    repository.findBoard.mockResolvedValue({ tasks: [protectedTask] });
    repository.updateBoardTasks.mockResolvedValue({ projectId: 3, tasks: [] });

    await expect(projectBoardService.refreshProjectBoard({ projectId: 3, tasks: [] }, { _id: '64a000000000000000000002' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(repository.updateBoardTasks).not.toHaveBeenCalled();

    await projectBoardService.refreshProjectBoard({ projectId: 3, tasks: [] }, { _id: ownerId });
    expect(repository.updateBoardTasks).toHaveBeenCalledWith(3, [], 0, expect.any(Object));
    expect(history.trackTaskDeletion).toHaveBeenCalledWith(protectedTask, 3, ownerId, expect.any(Object));
  });

  test('assigns new task ownership from the session user instead of request data', async () => {
    repository.findBoard.mockResolvedValue(null);
    repository.createBoard.mockImplementation(async (board) => board);

    const result = await projectBoardService.createOrUpdateProjectBoard({
      projectId: 4,
      tasks: [{ task_id: 'new-task', title: 'New', createdBy: 'forged@example.com' }],
    }, { _id: '64a000000000000000000003' });

    expect(result.board.tasks[0]).toEqual(expect.objectContaining({
      task_id: 'new-task',
      title: 'New',
      createdBy: new mongoose.Types.ObjectId('64a000000000000000000003'),
    }));
    expect(history.trackTaskCreation).toHaveBeenCalledWith(
      expect.objectContaining({ createdBy: new mongoose.Types.ObjectId('64a000000000000000000003') }),
      4,
      '64a000000000000000000003',
      expect.any(Object),
    );
  });

  test('does not let POST tracking replace a protected task using a forged creator', async () => {
    const protectedTask = { task_id: 'protected', title: 'Original', createdBy: '64a000000000000000000004' };
    repository.findBoard.mockResolvedValue({ tasks: [protectedTask], save: jest.fn() });

    await expect(projectBoardService.createOrUpdateProjectBoard({
      projectId: 9,
      tasks: [{ task_id: 'protected', title: 'Replaced', createdBy: 'attacker@example.com' }],
    }, { _id: '64a000000000000000000005' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(repository.saveBoard).not.toHaveBeenCalled();
  });

  test('preserves persisted owner and whitelists update fields', async () => {
    const ownerId = '64a000000000000000000006';
    const oldTask = { _id: 'subdoc-id', task_id: 'owned', title: 'Old', createdBy: ownerId };
    repository.findBoard.mockResolvedValue({ tasks: [oldTask], __v: 2 });
    repository.updateBoardTasks.mockResolvedValue({ projectId: 5 });

    await taskService.updateTask({
      projectId: 5,
      tasks: {
        task_id: 'owned',
        title: 'Updated',
        createdBy: 'forged@example.com',
        isAdmin: true,
      },
    }, { _id: ownerId });

    expect(repository.updateBoardTasks).toHaveBeenCalledWith(5, [expect.objectContaining({
      task_id: 'owned',
      title: 'Updated',
      createdBy: ownerId,
      _id: 'subdoc-id',
    })], 2, expect.any(Object));
    expect(history.trackTaskChanges).toHaveBeenCalledWith(
      oldTask,
      expect.objectContaining({ title: 'Updated', createdBy: ownerId }),
      5,
      ownerId,
      expect.any(Object),
    );
  });

  test('allows correcting startDate to a past date on edit and rejects startDate after dueDate', async () => {
    const ownerId = '64a000000000000000000007';
    const oldTask = {
      _id: 'subdoc-dates',
      task_id: 'dates-task',
      title: 'With dates',
      dueDate: new Date('2099-03-10T00:00:00.000Z'),
      createdBy: ownerId,
    };
    repository.findBoard.mockResolvedValue({ tasks: [oldTask], __v: 1 });
    repository.updateBoardTasks.mockResolvedValue({ projectId: 6 });

    await expect(taskService.updateTask({
      projectId: 6,
      tasks: {
        task_id: 'dates-task',
        startDate: '2099-03-15',
      },
    }, { _id: ownerId })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(repository.updateBoardTasks).not.toHaveBeenCalled();

    await taskService.updateTask({
      projectId: 6,
      tasks: {
        task_id: 'dates-task',
        startDate: '2020-01-01',
        dueDate: '2099-03-12',
      },
    }, { _id: ownerId });

    expect(repository.updateBoardTasks).toHaveBeenCalledWith(6, [expect.objectContaining({
      task_id: 'dates-task',
      startDate: '2020-01-01',
      dueDate: '2099-03-12',
    })], 1, expect.any(Object));
  });

  test('rejects past startDate when creating a new task', async () => {
    repository.findBoard.mockResolvedValue(null);

    await expect(projectBoardService.createOrUpdateProjectBoard({
      projectId: 8,
      tasks: [{ task_id: 'new-past', title: 'Past', startDate: '2020-01-01' }],
    }, { _id: '64a000000000000000000008' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(repository.createBoard).not.toHaveBeenCalled();
  });
});
