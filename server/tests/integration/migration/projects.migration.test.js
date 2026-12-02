const request = require('supertest');
const session = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../../setup/mongoSetup');
const { createApp } = require('../../../app');
const User = require('../../../src/features/members/models/member.model');
const Project = require('../../../src/features/projects/models/project.model');
const ProjectBoard = require('../../../src/features/projects/models/projectBoard.model');
const TaskHistory = require('../../../src/features/projects/models/taskHistory.model');
const projectRepository = require('../../../src/features/projects/project.repository');
const historyService = require('../../../src/features/projects/services/history.service');

let app;
let sessionStore;

const createUser = (name, positions = ['member']) => User.create({
  name,
  email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
  positions,
});

const createAuthenticatedAgent = async (user) => {
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user.id }).expect(200);
  return agent;
};

const createProjectAdminAgent = async () =>
  createAuthenticatedAgent(await createUser('Project Admin', ['admin']));

const createProject = async (overrides = {}) => Project.create({
  projectId: 1,
  title: 'Migration Project',
  description: 'Project migration integration fixture',
  lead: 'Project Owner',
  ...overrides,
});

beforeAll(async () => {
  await connect();
  await Promise.all([Project.init(), ProjectBoard.init(), TaskHistory.init()]);
  sessionStore = new session.MemoryStore();
  app = createApp({ sessionStore });
});

afterEach(async () => {
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe('projects feature migration integration', () => {
  describe('project routes and frontend API contract', () => {
    test('creates a project and board, then serves canonical and legacy list shapes', async () => {
      const agent = await createProjectAdminAgent();
      const created = await agent
        .post('/api/projects')
        .send({ title: 'New Migration Project', description: 'Created through feature routes' })
        .expect(201);

      expect(created.body).toMatchObject({
        success: true,
        data: { projectId: 1, title: 'New Migration Project' },
      });
      const createdBoard = await ProjectBoard.findOne({ projectId: 1 });
      expect(createdBoard.projectId).toBe(1);
      expect(createdBoard.tasks).toHaveLength(0);

      const canonical = await request(app).get('/api/projects').expect(200);
      const legacy = await request(app).get('/projects').expect(200);

      expect(canonical.body).toMatchObject({ success: true, data: [{ projectId: 1, title: 'New Migration Project' }] });
      expect(legacy.body).toEqual(canonical.body.data);
    });

    test('rolls project creation back when board creation fails', async () => {
      const agent = await createProjectAdminAgent();
      const createBoard = jest.spyOn(projectRepository, 'createBoard').mockRejectedValueOnce(new Error('board write failed'));
      try {
        await agent.post('/api/projects').send({ title: 'Rollback Project' }).expect(500);
        expect(await Project.countDocuments()).toBe(0);
        expect(await ProjectBoard.countDocuments()).toBe(0);
        const nextProject = await agent.post('/api/projects').send({ title: 'After Rollback' }).expect(201);
        expect(nextProject.body.data.projectId).toBe(1);
      } finally {
        createBoard.mockRestore();
      }
    });

    test('rolls project and board deletion back together when board deletion fails', async () => {
      const agent = await createProjectAdminAgent();
      await createProject();
      await ProjectBoard.create({ projectId: 1, tasks: [] });
      const deleteBoard = jest.spyOn(projectRepository, 'deleteBoard').mockRejectedValueOnce(new Error('board delete failed'));
      try {
        await agent.delete('/api/projects/1').expect(500);
        expect(await Project.findOne({ projectId: 1 })).not.toBeNull();
        expect(await ProjectBoard.findOne({ projectId: 1 })).not.toBeNull();
      } finally {
        deleteBoard.mockRestore();
      }
    });

    test('deletes a project and its board and reports missing projects', async () => {
      const agent = await createProjectAdminAgent();
      await createProject();
      await ProjectBoard.create({ projectId: 1, tasks: [] });
      await ProjectBoard.create({ projectId: 2, tasks: [] });

      const deleted = await agent.delete('/api/projects/1').expect(200);
      expect(deleted.body).toMatchObject({
        success: true,
        data: { message: 'Project and project board deleted successfully' },
      });
      expect(await Project.findOne({ projectId: 1 })).toBeNull();
      expect(await ProjectBoard.findOne({ projectId: 1 })).toBeNull();
      expect(await ProjectBoard.findOne({ projectId: 2 })).not.toBeNull();

      const missing = await agent.delete('/api/projects/999').expect(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');

      const invalid = await agent.delete('/api/projects/1.5').expect(400);
      expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('rejects project creation without a non-empty title', async () => {
      const agent = await createProjectAdminAgent();
      const response = await agent
        .post('/api/projects')
        .send({ title: '   ' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
      expect(await Project.countDocuments()).toBe(0);
    });

    test('serves canonical board and task history envelopes at frontend paths', async () => {
      await ProjectBoard.create({
        projectId: 1,
        tasks: [{ task_id: 'frontend-task', title: 'Read migrated board', createdBy: 'Project Owner' }],
      });

      const board = await request(app).get('/api/projects/tracking/1').expect(200);
      const history = await request(app).get('/api/projects/tasks/frontend-task/history').expect(200);
      const projectHistory = await request(app).get('/api/projects/1/history').expect(200);

      expect(board.body).toMatchObject({ success: true, data: { projectId: 1, tasks: [{ task_id: 'frontend-task' }] } });
      expect(history.body).toEqual({ success: true, data: [] });
      expect(projectHistory.body).toEqual({ success: true, data: [] });
      expect((await request(app).get('/projects/tracking/1').expect(200)).body).toEqual(board.body.data);

      const invalidHistoryId = await request(app).get('/api/projects/1abc/history').expect(400);
      expect(invalidHistoryId.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('board actions and task history', () => {
    test('requires a session for board mutations', async () => {
      const createResponse = await request(app)
        .post('/api/projects/tracking')
        .send({ projectId: 4, tasks: [] })
        .expect(401);
      const refreshResponse = await request(app)
        .put('/api/projects/tracking')
        .send({ projectId: 4, tasks: [] })
        .expect(401);
      const updateResponse = await request(app)
        .put('/api/projects/update')
        .send({ projectId: 4, tasks: { task_id: 'task-1' } })
        .expect(401);

      expect(createResponse.body.error.code).toBe('UNAUTHENTICATED');
      expect(refreshResponse.body.error.code).toBe('UNAUTHENTICATED');
      expect(updateResponse.body.error.code).toBe('UNAUTHENTICATED');
    });

    test('validates both board replacement routes and rejects duplicate task IDs', async () => {
      const owner = await createUser('Board Owner');
      const agent = await createAuthenticatedAgent(owner);
      const malformed = { projectId: 'invalid', tasks: 'not-an-array' };

      for (const method of ['post', 'put']) {
        const response = await agent[method]('/api/projects/tracking').send(malformed).expect(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      }

      const duplicateTasks = [
        { task_id: 'duplicate-id', title: 'First' },
        { task_id: 'duplicate-id', title: 'Second' },
      ];
      await ProjectBoard.create({
        projectId: 7,
        tasks: [{ task_id: 'existing-task', title: 'Persisted value', createdBy: owner.email }],
      });
      const duplicateResponse = await agent
        .post('/api/projects/tracking')
        .send({ projectId: 7, tasks: duplicateTasks })
        .expect(400);
      expect(duplicateResponse.body.error.code).toBe('VALIDATION_ERROR');
      const duplicateRefreshResponse = await agent
        .put('/api/projects/tracking')
        .send({ projectId: 7, tasks: duplicateTasks })
        .expect(400);
      expect(duplicateRefreshResponse.body.error.code).toBe('VALIDATION_ERROR');
      expect((await ProjectBoard.findOne({ projectId: 7 })).tasks[0].title).toBe('Persisted value');
    });

    test('assigns task ownership from the authenticated user and records deletion history', async () => {
      const owner = await createUser('Task Creator');
      const agent = await createAuthenticatedAgent(owner);

      await agent
        .post('/api/projects/tracking')
        .send({
          projectId: 8,
          tasks: [{ task_id: 'owned-task', title: 'Owned task', createdBy: 'spoofed@example.com' }],
        })
        .expect(201);

      let board = await ProjectBoard.findOne({ projectId: 8 });
      expect(board.tasks[0].createdBy).toBe(owner.email);

      await agent
        .put('/api/projects/tracking')
        .send({ projectId: 8, tasks: [] })
        .expect(200);

      board = await ProjectBoard.findOne({ projectId: 8 });
      expect(board.tasks).toHaveLength(0);
      const deletionHistory = await TaskHistory.findOne({ taskId: 'owned-task', changeType: 'deleted' }).lean();
      expect(deletionHistory).toEqual(expect.objectContaining({
        field: 'task_deleted',
        changedBy: owner.email,
      }));
    });

    test('rolls board replacement back when task history persistence fails', async () => {
      const owner = await createUser('Rollback Task Owner');
      const agent = await createAuthenticatedAgent(owner);
      await ProjectBoard.create({
        projectId: 18,
        tasks: [{ task_id: 'atomic-task', title: 'Keep until history succeeds', createdBy: owner.email }],
      });
      const trackTaskDeletion = jest.spyOn(historyService, 'trackTaskDeletion').mockRejectedValueOnce(new Error('history write failed'));
      try {
        await agent.put('/api/projects/tracking').send({ projectId: 18, tasks: [] }).expect(500);
        const board = await ProjectBoard.findOne({ projectId: 18 });
        expect(board.tasks).toEqual(expect.arrayContaining([
          expect.objectContaining({ task_id: 'atomic-task', title: 'Keep until history succeeds' }),
        ]));
        expect(await TaskHistory.countDocuments({ taskId: 'atomic-task', changeType: 'deleted' })).toBe(0);
      } finally {
        trackTaskDeletion.mockRestore();
      }
    });

    test('creates a task, records its creation and update, and returns history to the frontend', async () => {
      const owner = await createUser('Project Owner');
      const agent = await createAuthenticatedAgent(owner);
      await createProject();
      await ProjectBoard.create({ projectId: 1, tasks: [] });

      const task = {
        task_id: 'history-task',
        title: 'Initial title',
        column: 'todo',
        createdBy: owner.name,
      };
      const created = await agent
        .post('/api/projects/tracking')
        .send({ projectId: 1, tasks: [task] })
        .expect(200);

      expect(created.body.data.tasks).toEqual(expect.arrayContaining([
        expect.objectContaining({ task_id: 'history-task', title: 'Initial title' }),
      ]));
      await expect(TaskHistory.find({ taskId: 'history-task' }).lean()).resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ changeType: 'created', changedBy: owner.email }),
      ]));

      await agent
        .put('/api/projects/update')
        .send({ projectId: 1, tasks: { ...task, title: 'Updated title', createdBy: 'spoofed@example.com' }, changedBy: 'forged actor' })
        .expect(200);

      const persistedBoard = await ProjectBoard.findOne({ projectId: 1 });
      expect(persistedBoard.tasks[0].title).toBe('Updated title');
      expect(persistedBoard.tasks[0].createdBy).toBe(owner.email);
      const history = await agent.get('/api/projects/tasks/history-task/history').expect(200);
      expect(history.body.data).toEqual(expect.arrayContaining([
        expect.objectContaining({ changeType: 'updated', field: 'title', changedBy: owner.email }),
        expect.objectContaining({ changeType: 'created', field: 'task_created' }),
      ]));
    });

    test('blocks a non-creator from updating or deleting a task but permits an admin', async () => {
      const owner = await createUser('Task Owner');
      const member = await createUser('Other Member');
      const admin = await createUser('Project Admin', ['admin']);
      const memberAgent = await createAuthenticatedAgent(member);
      const adminAgent = await createAuthenticatedAgent(admin);
      await createProject();
      await ProjectBoard.create({
        projectId: 1,
        tasks: [{ task_id: 'protected-task', title: 'Protected title', createdBy: owner.email }],
      });

      const updateDenied = await memberAgent
        .put('/api/projects/update')
        .send({ projectId: 1, tasks: { task_id: 'protected-task', title: 'Unauthorized title', createdBy: owner.email } })
        .expect(403);
      const deleteDenied = await memberAgent
        .put('/api/projects/tracking')
        .send({ projectId: 1, tasks: [] })
        .expect(403);

      expect(updateDenied.body.error.code).toBe('FORBIDDEN');
      expect(deleteDenied.body.error.code).toBe('FORBIDDEN');
      expect((await ProjectBoard.findOne({ projectId: 1 })).tasks[0].title).toBe('Protected title');

      await adminAgent
        .put('/api/projects/update')
        .send({ projectId: 1, tasks: { task_id: 'protected-task', title: 'Admin updated title' } })
        .expect(200);

      expect((await ProjectBoard.findOne({ projectId: 1 })).tasks[0].title).toBe('Admin updated title');
    });
  });
});
