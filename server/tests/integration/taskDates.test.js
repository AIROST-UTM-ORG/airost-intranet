const request = require('supertest');
const session = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const { createApp } = require('../../app');
const User = require('../../src/features/members/models/member.model');
const Project = require('../../src/features/projects/models/project.model');
const ProjectBoard = require('../../src/features/projects/models/projectBoard.model');
const TaskHistory = require('../../src/features/projects/models/taskHistory.model');

let app;
let agent;
let owner;

beforeAll(async () => {
  await connect();
  await Promise.all([Project.init(), ProjectBoard.init(), TaskHistory.init()]);
  app = createApp({ sessionStore: new session.MemoryStore() });
});

beforeEach(async () => {
  owner = await User.create({
    name: 'Task Date Owner',
    email: 'task.date.owner@example.com',
    positions: ['member'],
  });
  await Project.create({ projectId: 1, title: 'Date Project', lead: owner.email });
  await ProjectBoard.create({ projectId: 1, tasks: [] });
  agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: owner.id }).expect(200);
});

afterEach(async () => {
  jest.useRealTimers();
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

const createTasks = (tasks) =>
  agent.post('/api/projects/tracking').send({ projectId: 1, tasks });
const updateTask = (tasks) =>
  agent.put('/api/projects/update').send({ projectId: 1, tasks });
const reloadBoard = () => agent.get('/api/projects/tracking/1').expect(200);
const storedTask = async (taskId) =>
  (await ProjectBoard.findOne({ projectId: 1 }).lean()).tasks.find((task) => task.task_id === taskId);
const historyFor = (taskId, field) => TaskHistory.find({ taskId, field }).lean();

describe('task date lifecycle', () => {
  test('creates tasks without dates and with only a due date', async () => {
    await createTasks([
      { task_id: 'no-dates', title: 'No dates' },
      { task_id: 'due-only', title: 'Due only', dueDate: '2099-01-10' },
    ]).expect(200);

    const board = (await reloadBoard()).body.data;
    expect(board.tasks).toEqual(expect.arrayContaining([
      expect.objectContaining({ task_id: 'no-dates', startDate: null, dueDate: null }),
      expect.objectContaining({ task_id: 'due-only', startDate: null, dueDate: '2099-01-10' }),
    ]));
    expect((await storedTask('due-only')).dueDate.toISOString()).toBe('2099-01-10T00:00:00.000Z');
    expect(await historyFor('no-dates', 'task_created')).toHaveLength(1);
    expect(await historyFor('due-only', 'task_created')).toHaveLength(1);
  });

  test('clears each date and records the previous value', async () => {
    await createTasks([{
      task_id: 'clear', title: 'Clear dates', startDate: '2099-01-01', dueDate: '2099-01-10',
    }]).expect(200);
    await updateTask({ task_id: 'clear', startDate: null }).expect(200);
    await updateTask({ task_id: 'clear', dueDate: null }).expect(200);

    const task = (await reloadBoard()).body.data.tasks[0];
    expect(task).toMatchObject({ startDate: null, dueDate: null });
    expect(await storedTask('clear')).toMatchObject({ startDate: null, dueDate: null });
    for (const [field, day] of [['startDate', '2099-01-01'], ['dueDate', '2099-01-10']]) {
      const [entry] = await historyFor('clear', field);
      expect(entry).toMatchObject({ changeType: 'updated', changedBy: owner.id, newValue: null });
      expect(new Date(entry.oldValue).toISOString()).toBe(day + 'T00:00:00.000Z');
    }
  });

  test('preserves a historical start date when editing an unrelated field', async () => {
    await ProjectBoard.updateOne({ projectId: 1 }, { $set: { tasks: [{
      task_id: 'historical', title: 'Original', createdBy: owner._id, startDate: '2020-01-01',
    }] } });
    await updateTask({ task_id: 'historical', title: 'Updated' }).expect(200);
    expect((await reloadBoard()).body.data.tasks[0]).toMatchObject({
      title: 'Updated', startDate: '2020-01-01',
    });
    expect((await storedTask('historical')).startDate.toISOString()).toBe('2020-01-01T00:00:00.000Z');
    expect(await historyFor('historical', 'startDate')).toHaveLength(0);
    expect(await historyFor('historical', 'title')).toHaveLength(1);
  });

  test('persists single-task date updates and reloads the same calendar dates', async () => {
    await createTasks([{ task_id: 'roundtrip', title: 'Round trip' }]).expect(200);
    await updateTask({ task_id: 'roundtrip', startDate: '2099-02-01', dueDate: '2099-02-10' }).expect(200);
    expect((await reloadBoard()).body.data.tasks[0]).toMatchObject({
      startDate: '2099-02-01', dueDate: '2099-02-10',
    });
    const stored = await storedTask('roundtrip');
    expect(stored.startDate.toISOString()).toBe('2099-02-01T00:00:00.000Z');
    expect(stored.dueDate.toISOString()).toBe('2099-02-10T00:00:00.000Z');
    expect(await historyFor('roundtrip', 'startDate')).toHaveLength(1);
    expect(await historyFor('roundtrip', 'dueDate')).toHaveLength(1);
  });

  test('persists full-board date changes and records both changes once', async () => {
    await createTasks([{ task_id: 'board', title: 'Board', startDate: '2099-03-01', dueDate: '2099-03-10' }]).expect(200);
    const tasks = [{ task_id: 'board', startDate: '2099-03-02', dueDate: '2099-03-12' }];
    await agent.put('/api/projects/tracking').send({ projectId: 1, tasks }).expect(200);
    await agent.put('/api/projects/tracking').send({ projectId: 1, tasks }).expect(200);
    expect((await reloadBoard()).body.data.tasks[0]).toMatchObject({
      startDate: '2099-03-02', dueDate: '2099-03-12', title: 'Board',
    });
    const stored = await storedTask('board');
    expect(stored.startDate.toISOString()).toBe('2099-03-02T00:00:00.000Z');
    expect(stored.dueDate.toISOString()).toBe('2099-03-12T00:00:00.000Z');
    for (const [field, oldDay, newDay] of [
      ['startDate', '2099-03-01', '2099-03-02'],
      ['dueDate', '2099-03-10', '2099-03-12'],
    ]) {
      const entries = await historyFor('board', field);
      expect(entries).toHaveLength(1);
      expect(new Date(entries[0].oldValue).toISOString().slice(0, 10)).toBe(oldDay);
      expect(new Date(entries[0].newValue).toISOString().slice(0, 10)).toBe(newDay);
    }
  });

  test('validates new tasks on either side of Kuala Lumpur midnight', async () => {
    // Keep database and HTTP timers real while controlling the current date.
    const realTimers = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'];
    jest.useFakeTimers({ now: new Date('2026-12-27T15:59:59Z'), doNotFake: realTimers });
    await createTasks([{ task_id: 'before', startDate: '2026-12-27' }]).expect(200);
    jest.setSystemTime(new Date('2026-12-27T16:00:00Z'));
    await agent.put('/api/projects/tracking').send({
      projectId: 1, tasks: [{ task_id: 'before' }, { task_id: 'past', startDate: '2026-12-27' }],
    }).expect(400);
    await agent.put('/api/projects/tracking').send({
      projectId: 1, tasks: [{ task_id: 'before' }, { task_id: 'today', startDate: '2026-12-28' }],
    }).expect(200);
    expect(await storedTask('past')).toBeUndefined();
    expect((await storedTask('today')).startDate.toISOString()).toBe('2026-12-28T00:00:00.000Z');
  });

  test.each(['2026-02-30', '2026-12-28T00:00:00Z', 'invalid'])(
    'rejects invalid date %s through the API without writing history', async (date) => {
      const response = await createTasks([{ task_id: 'invalid', startDate: date }]).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await storedTask('invalid')).toBeUndefined();
      expect(await TaskHistory.countDocuments({ taskId: 'invalid' })).toBe(0);
    },
  );
});
