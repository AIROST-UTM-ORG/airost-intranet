/**
 * Integration tests for the Projects API endpoints.
 * Uses mongodb-memory-server — never touches the production database.
 *
 * Routes tested:
 *   Canonical (/api/projects):
 *     GET    /api/projects
 *     POST   /api/projects
 *     GET    /api/projects/mine
 *     GET    /api/projects/:projectId
 *     GET    /api/projects/:projectId/board
 *     POST   /api/projects/:projectId/board
 *     PUT    /api/projects/:projectId/board
 *     PUT    /api/projects/:projectId/tasks/:taskId
 *     GET    /api/projects/:projectId/tasks/:taskId/history
 *   Legacy aliases (/projects):
 *     GET    /projects
 *     POST   /projects
 *     DELETE /projects/:projectId
 *     GET    /projects/tracking/:projectId
 *     POST   /projects/tracking
 *     PUT    /projects/tracking
 *     PUT    /projects/update
 *     GET    /projects/tasks/:taskId/history
 *     GET    /projects/:projectId/history
 */

const request = require('supertest');
const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const { createApp } = require('../../app');
const Project = require('../../src/features/projects/models/project.model');
const ProjectBoard = require('../../src/features/projects/models/projectBoard.model');
const ProjectMember = require('../../src/features/projects/models/projectMember.model');
const User = require('../../src/features/members/models/member.model');
const projectRepository = require('../../src/features/projects/repository/project.repository');

let app;

beforeAll(async () => {
  await connect();
  app = createApp();
});

afterEach(async () => {
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

// ── Seed helpers ──────────────────────────────────────────────────────────────

const seedProject = (overrides = {}) =>
  Project.create({
    projectId: 1,
    title: 'Test Project',
    description: 'A project for testing',
    lead: 'Alice',
    ...overrides,
  });

const seedBoard = async (overrides = {}) => {
  const projectId = overrides.projectId ?? 1;
  await Project.updateOne(
    { projectId },
    {
      $setOnInsert: {
        title: 'Test Project',
        description: 'A project for testing',
        lead: 'Alice',
      },
    },
    { upsert: true },
  );
  return ProjectBoard.create({
    projectId,
    tasks: [],
    ...overrides,
  });
};

const authenticatedAdmin = async () => {
  const user = await User.create({ name: 'Project Admin', email: 'project-admin@example.com', positions: ['admin'] });
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user._id }).expect(200);
  return agent;
};

const createProjectLead = () =>
  User.create({ name: 'Project Lead', email: 'project-lead@example.com', positions: ['member'] });

// ── GET /projects ─────────────────────────────────────────────────────────────

describe('GET /projects', () => {
  test('returns 200 and an empty array when no projects exist', async () => {
    const res = await request(app).get('/projects');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(0);
  });

  test('returns all seeded projects', async () => {
    await seedProject();
    await seedProject({ projectId: 2, title: 'Second Project' });

    const res = await request(app).get('/projects');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
  });

  test('returns the canonical success envelope on /api/projects', async () => {
    await seedProject();
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
  });

  test('returns 500 when Project.find throws an error', async () => {
    const findSpy = jest.spyOn(Project, 'find').mockRejectedValueOnce(new Error('Database query failed'));

    const res = await request(app).get('/projects');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' },
    });

    findSpy.mockRestore();
  });
});

// ── POST /projects ────────────────────────────────────────────────────────────

describe('POST /projects', () => {
  test('rejects a missing or blank title with a validation error', async () => {
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();
    const res = await agent.post('/api/projects').send({ title: '  ', lead: String(lead._id) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects project creation without a lead', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.post('/api/projects').send({ title: 'Project Without Lead' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Project.countDocuments()).toBe(0);
  });

  test('creates the first project with projectId=1 and creates an empty board', async () => {
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();
    const payload = {
      title: 'First Project',
      description: 'First description',
      lead: String(lead._id),
    };

    const res = await agent.post('/projects').send(payload);
    expect(res.status).toBe(201);
    expect(res.body.projectId).toBe(1);
    expect(res.body.title).toBe('First Project');
    expect(res.body.lead).toBe('Project Lead');

    // Confirm ProjectBoard was also created
    const board = await ProjectBoard.findOne({ projectId: 1 });
    expect(board).not.toBeNull();
    expect(board.tasks).toEqual([]);
    const savedProject = await Project.findById(res.body._id).lean();
    expect(savedProject.lead).toBe('project-lead@example.com');
    expect(await ProjectMember.countDocuments({ projectId: res.body._id, role: 'lead' })).toBe(1);
  });

  test('auto-increments projectId when projects already exist', async () => {
    await seedProject({ projectId: 5 });
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();

    const res = await agent.post('/projects').send({
      title: 'Next Project',
      description: 'Next description',
      lead: String(lead._id),
    });
    expect(res.status).toBe(201);
    expect(res.body.projectId).toBe(6);
  });

  test('finds the highest project ID only when initializing the counter', async () => {
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();
    const findOneSpy = jest.spyOn(Project, 'findOne');

    try {
      const firstRes = await agent.post('/projects').send({ title: 'First Project', lead: String(lead._id) });
      expect(firstRes.status).toBe(201);
      expect(firstRes.body.projectId).toBe(1);
      expect(findOneSpy).toHaveBeenCalledTimes(1);

      const secondRes = await agent.post('/projects').send({ title: 'Second Project', lead: String(lead._id) });
      expect(secondRes.status).toBe(201);
      expect(secondRes.body.projectId).toBe(2);
      expect(findOneSpy).toHaveBeenCalledTimes(1);
    } finally {
      findOneSpy.mockRestore();
    }
  });

  test('allocates unique sequential project IDs for concurrent creations', async () => {
    await seedProject({ projectId: 20, title: 'Existing Project' });
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();

    const responses = await Promise.all([
      agent.post('/projects').send({ title: 'Concurrent Project A', lead: String(lead._id) }),
      agent.post('/projects').send({ title: 'Concurrent Project B', lead: String(lead._id) }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses.map((response) => response.body.projectId).sort((a, b) => a - b)).toEqual([21, 22]);
    expect(await ProjectBoard.countDocuments({ projectId: { $in: [21, 22] } })).toBe(2);
  });

  test('rolls back project creation and returns 500 when board creation fails', async () => {
    const createBoardSpy = jest.spyOn(projectRepository, 'createBoard').mockRejectedValueOnce(new Error('Board creation failed'));
    const agent = await authenticatedAdmin();
    const lead = await createProjectLead();

    const payload = {
      title: 'Rollback Project',
      description: 'Test rollback description',
      lead: String(lead._id),
    };

    try {
      const res = await agent.post('/projects').send(payload);
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create project.' },
      });

      // Confirm project was rolled back and not found in database
      const project = await Project.findOne({ title: 'Rollback Project' });
      expect(project).toBeNull();
    } finally {
      createBoardSpy.mockRestore();
    }
  });
});

// ── DELETE /projects/:id ──────────────────────────────────────────────────────

describe('DELETE /projects/:id', () => {
  test('deletes a project and its board, returns 200', async () => {
    await seedProject({ projectId: 10 });
    await seedBoard({ projectId: 10 });
    const agent = await authenticatedAdmin();

    const res = await agent.delete('/projects/10');
    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted successfully');

    const remaining = await Project.findOne({ projectId: 10 });
    expect(remaining).toBeNull();
  });

  test('returns 404 when the project does not exist', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.delete('/projects/9999');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toContain('not found');
  });
});

// ── GET /projects/tracking/:uid ───────────────────────────────────────────────

describe('GET /projects/tracking/:uid', () => {
  test('returns the project board for a valid numeric projectId', async () => {
    await seedBoard({ projectId: 5, tasks: [] });
    const agent = await authenticatedAdmin();

    const res = await agent.get('/projects/tracking/5');
    expect(res.status).toBe(200);
    expect(res.body.projectId).toBe(5);
  });

  test('returns 404 when board does not exist for numeric projectId', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.get('/projects/tracking/999');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toContain('not found');
  });

  test('returns 400 for non-numeric uid', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.get('/projects/tracking/not-a-number');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('positive integer');
  });
});

// ── POST /projects/tracking ───────────────────────────────────────────────────

describe('POST /projects/tracking', () => {
  test('creates a new project board when none exists', async () => {
    const agent = await authenticatedAdmin();
    await seedProject({ projectId: 7 });
    const res = await agent
      .post('/projects/tracking')
      .send({ projectId: 7, tasks: [] });

    expect(res.status).toBe(201);
    expect(res.body.projectId).toBe(7);
  });

  test('updates existing board tasks when board already exists', async () => {
    const agent = await authenticatedAdmin();
    await seedBoard({ projectId: 8, tasks: [] });

    const task = {
      title: 'Task 1',
      column: 'Todo',
      assignee: null,
      createdBy: 'Alice',
      description: '',
      priority: 'Medium',
      task_id: 'task-abc-123',
    };

    const res = await agent
      .post('/projects/tracking')
      .send({ projectId: 8, tasks: [task] });

    expect(res.status).toBe(200);
    expect(res.body.tasks.length).toBe(1);
    expect(res.body.tasks[0].task_id).toBe('task-abc-123');
  });
});

// ── PUT /projects/tracking ───────────────────────────────────────────────────

describe('PUT /projects/tracking', () => {
  test('refreshes the tasks of an existing project board and returns 200', async () => {
    const agent = await authenticatedAdmin();
    await seedBoard({ projectId: 12, tasks: [] });

    const newTasks = [
      {
        title: 'Refreshed Task',
        column: 'Done',
        task_id: 'task-refreshed-1',
      },
    ];

    const res = await agent
      .put('/projects/tracking')
      .send({ projectId: 12, tasks: newTasks });

    expect(res.status).toBe(200);
    expect(res.body.projectId).toBe(12);
    expect(res.body.tasks.length).toBe(1);
    expect(res.body.tasks[0].title).toBe('Refreshed Task');
  });

  test('returns 404 when project board does not exist', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent
      .put('/projects/tracking')
      .send({ projectId: 9999, tasks: [] });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toContain('not found');
  });

  test('does not allow a non-creator member to delete a protected task', async () => {
    const user = await User.create({ name: 'Project Member', email: 'project-member@example.com', positions: ['member'] });
    const agent = request.agent(app);
    await agent.post('/test/auth/login').send({ userId: user._id }).expect(200);
    await seedBoard({ projectId: 13, tasks: [{ task_id: 'protected', createdBy: 'another-user', title: 'Keep me' }] });

    const res = await agent.put('/projects/tracking').send({ projectId: 13, tasks: [] });
    expect(res.status).toBe(403);
    const board = await ProjectBoard.findOne({ projectId: 13 });
    expect(board.tasks).toHaveLength(1);
  });
});

// ── PUT /projects/update ──────────────────────────────────────────────────────

describe('PUT /projects/update', () => {
  test('updates a specific task within a project board', async () => {
    const agent = await authenticatedAdmin();
    const task = {
      title: 'Original Title',
      column: 'Todo',
      assignee: 'Alice',
      createdBy: 'Alice',
      description: '',
      priority: 'Low',
      task_id: 'task-001',
    };
    await seedBoard({ projectId: 9, tasks: [task] });

    const updatedTask = { ...task, title: 'Updated Title', column: 'In Progress' };

    const res = await agent
      .put('/projects/update')
      .send({ projectId: 9, tasks: updatedTask, changedBy: 'Alice' });

    expect(res.status).toBe(200);

    // Verify the update is persisted in the board
    const board = await ProjectBoard.findOne({ projectId: 9 });
    const found = board.tasks.find((t) => t.task_id === 'task-001');
    expect(found.title).toBe('Updated Title');
    expect(found.column).toBe('In Progress');
  });
});

// ── GET /projects/tasks/:taskId/history ───────────────────────────────────────

describe('GET /projects/tasks/:taskId/history', () => {
  test('returns 200 and an empty array when no history exists', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.get('/projects/tasks/nonexistent-task/history');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('returns history records for a task after updates', async () => {
    const agent = await authenticatedAdmin();
    const task = {
      title: 'Original Title',
      column: 'Todo',
      assignee: 'Alice',
      createdBy: 'Alice',
      task_id: 'task-hist-1',
    };
    await seedBoard({ projectId: 20, tasks: [task] });

    // Update the task to trigger history tracking
    await agent
      .put('/projects/update')
      .send({
        projectId: 20,
        tasks: { ...task, title: 'New Title' },
        changedBy: 'Bob',
      });

    const res = await agent.get('/projects/tasks/task-hist-1/history');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].taskId).toBe('task-hist-1');
  });
});

// ── GET /projects/:projectId/history ──────────────────────────────────────────

describe('GET /projects/:projectId/history', () => {
  test('returns 200 and an empty array when no history exists for project', async () => {
    const agent = await authenticatedAdmin();
    const res = await agent.get('/projects/999/history');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('returns project history when tasks have been tracked', async () => {
    const agent = await authenticatedAdmin();
    const task = {
      title: 'Project Task',
      column: 'Todo',
      assignee: 'Alice',
      createdBy: 'Alice',
      task_id: 'task-proj-1',
    };
    await seedBoard({ projectId: 25, tasks: [task] });

    await agent
      .put('/projects/update')
      .send({
        projectId: 25,
        tasks: { ...task, column: 'Done' },
        changedBy: 'Alice',
      });

    const res = await agent.get('/projects/25/history');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].projectId).toBe(25);
  });
});

// ── Canonical /api/projects/:projectId routes ────────────────────────────────

describe('Canonical /api/projects/:projectId routes', () => {
  const authenticatedMember = async (name = 'Regular Member', email = 'member@example.com') => {
    const user = await User.create({ name, email, positions: ['member'] });
    const agent = request.agent(app);
    await agent.post('/test/auth/login').send({ userId: user._id }).expect(200);
    return { agent, user };
  };

  describe('GET /api/projects/:projectId', () => {
    test('returns 401 when unauthenticated', async () => {
      await seedProject({ projectId: 30 });
      const res = await request(app).get('/api/projects/30');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('returns 400 for an invalid projectId', async () => {
      const agent = await authenticatedAdmin();
      const res = await agent.get('/api/projects/not-a-number');
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });

    test('returns 404 when the project does not exist', async () => {
      const agent = await authenticatedAdmin();
      const res = await agent.get('/api/projects/9999');
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({
        success: false,
        error: { code: 'NOT_FOUND' },
      });
    });

    test('returns project details with membership and revision metadata in the standard envelope', async () => {
      const { agent } = await authenticatedMember();
      const lead = await createProjectLead();
      const project = await seedProject({ projectId: 31, title: 'Canonical Detail Project', lead: lead.email });
      await ProjectMember.create({ projectId: project._id, userId: lead._id, role: 'lead' });

      const res = await agent.get('/api/projects/31');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        projectId: 31,
        title: 'Canonical Detail Project',
        lead: 'Project Lead',
        leadId: String(lead._id),
      });
      expect(res.body.data.members).toHaveLength(1);
      expect(res.body.data.members[0]).toMatchObject({
        userId: String(lead._id),
        role: 'lead',
      });
      expect(typeof res.body.data.__v).toBe('number');
      expect(res.body.data.createdAt).toBeDefined();
      expect(res.body.data.updatedAt).toBeDefined();
    });

    test('does not shadow GET /api/projects/mine', async () => {
      const { agent, user } = await authenticatedMember('Mine Member', 'mine@example.com');
      const project = await seedProject({ projectId: 32, title: 'My Assigned Project' });
      await ProjectMember.create({ projectId: project._id, userId: user._id, role: 'member' });

      const res = await agent.get('/api/projects/mine');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].projectId).toBe(32);
    });
  });

  describe('GET / POST / PUT /api/projects/:projectId/board', () => {
    test('rejects unauthenticated requests with 401', async () => {
      await seedBoard({ projectId: 40, tasks: [] });
      await request(app).get('/api/projects/40/board').expect(401);
      await request(app).post('/api/projects/40/board').send({ tasks: [] }).expect(401);
      await request(app).put('/api/projects/40/board').send({ tasks: [] }).expect(401);
    });

    test('rejects invalid projectId and mismatched body projectId with 400', async () => {
      const agent = await authenticatedAdmin();
      await agent.get('/api/projects/bad/board').expect(400);
      await agent.post('/api/projects/bad/board').send({ tasks: [] }).expect(400);
      await agent.post('/api/projects/40/board').send({ projectId: 41, tasks: [] }).expect(400);
      await agent.put('/api/projects/40/board').send({ projectId: 41, tasks: [] }).expect(400);
    });

    test('returns 404 for missing project on POST and missing board on GET/PUT', async () => {
      const agent = await authenticatedAdmin();
      await agent.get('/api/projects/404/board').expect(404);
      await agent.post('/api/projects/404/board').send({ tasks: [] }).expect(404);
      await agent.put('/api/projects/404/board').send({ tasks: [] }).expect(404);

      await seedBoard({ projectId: 41, tasks: [] });
      const res = await agent.get('/api/projects/41/board');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        data: { projectId: 41, tasks: [] },
      });
    });

    test('POST creates a board (201), updates tasks (200), and records task history', async () => {
      const agent = await authenticatedAdmin();
      await seedProject({ projectId: 42 });

      const created = await agent
        .post('/api/projects/42/board')
        .send({ tasks: [] });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        success: true,
        data: { projectId: 42, tasks: [] },
      });

      const updated = await agent
        .post('/api/projects/42/board')
        .send({
          tasks: [{ task_id: 'canon-task-1', title: 'Canonical Task', column: 'Todo' }],
        });
      expect(updated.status).toBe(200);
      expect(updated.body.data.tasks).toHaveLength(1);

      const historyRes = await agent.get('/api/projects/42/tasks/canon-task-1/history');
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.success).toBe(true);
      expect(historyRes.body.data.some((entry) => entry.changeType === 'created')).toBe(true);
    });

    test('PUT refreshes tasks, enforces creator/admin authorization, and logs history', async () => {
      const { agent: memberAgent } = await authenticatedMember('Board Member', 'board-member@example.com');
      await seedBoard({
        projectId: 43,
        tasks: [{ task_id: 'protected-task', createdBy: 'another-user', title: 'Locked Task', column: 'Todo' }],
      });

      const forbidden = await memberAgent.put('/api/projects/43/board').send({ tasks: [] });
      expect(forbidden.status).toBe(403);

      const adminAgent = await authenticatedAdmin();
      const refreshed = await adminAgent
        .put('/api/projects/43/board')
        .send({ tasks: [{ task_id: 'protected-task', title: 'Admin Updated', column: 'Done' }] });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body).toMatchObject({
        success: true,
        data: { projectId: 43 },
      });
      expect(refreshed.body.data.tasks[0].title).toBe('Admin Updated');

      const historyRes = await adminAgent.get('/api/projects/43/tasks/protected-task/history');
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.data.some((entry) => entry.field === 'title')).toBe(true);
    });
  });

  describe('PUT /api/projects/:projectId/tasks/:taskId', () => {
    test('rejects unauthenticated (401), invalid params/mismatches (400), unauthorized (403), and missing task (404)', async () => {
      await seedBoard({
        projectId: 50,
        tasks: [{ task_id: 'task-50', title: 'Initial', column: 'Todo', createdBy: 'someone-else' }],
      });

      await request(app).put('/api/projects/50/tasks/task-50').send({ title: 'No Auth' }).expect(401);

      const { agent: memberAgent } = await authenticatedMember('Task Member', 'task-member@example.com');
      await memberAgent.put('/api/projects/bad/tasks/task-50').send({ title: 'Bad ID' }).expect(400);
      await memberAgent.put('/api/projects/50/tasks/task-50').send({ projectId: 51, title: 'Project Mismatch' }).expect(400);
      await memberAgent.put('/api/projects/50/tasks/task-50').send({ task_id: 'other', title: 'Mismatch' }).expect(400);
      await memberAgent.put('/api/projects/50/tasks/task-50').send({ title: 'Forbidden Edit' }).expect(403);
      await memberAgent.put('/api/projects/50/tasks/missing-task').send({ title: 'Missing' }).expect(404);
    });

    test('updates task with flat or wrapped payload, ignores forged changedBy, and logs history', async () => {
      const { agent, user } = await authenticatedMember('Task Creator', 'creator@example.com');
      await seedBoard({
        projectId: 51,
        tasks: [{ task_id: 'task-51', title: 'Before', column: 'Todo', createdBy: String(user._id) }],
      });

      const res = await agent
        .put('/api/projects/51/tasks/task-51')
        .send({ title: 'After', column: 'In Progress', changedBy: 'spoofed-actor' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tasks[0]).toMatchObject({
        task_id: 'task-51',
        title: 'After',
        column: 'In Progress',
      });

      const wrappedRes = await agent
        .put('/api/projects/51/tasks/task-51')
        .send({ projectId: 51, tasks: { title: 'Wrapped After' }, changedBy: 'spoofed-actor' });
      expect(wrappedRes.status).toBe(200);
      expect(wrappedRes.body.data.tasks[0].title).toBe('Wrapped After');

      const historyRes = await agent.get('/api/projects/51/tasks/task-51/history');
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.data.map((entry) => entry.field)).toEqual(
        expect.arrayContaining(['title', 'column']),
      );
      expect(historyRes.body.data.every((entry) => entry.changedBy === String(user._id))).toBe(true);
    });
  });

  describe('GET /api/projects/:projectId/tasks/:taskId/history', () => {
    test('scopes task history to the requested projectId and rejects invalid projectId or unauthenticated requests', async () => {
      const admin = await authenticatedAdmin();
      await seedBoard({
        projectId: 60,
        tasks: [{ task_id: 'shared-task-id', title: 'P60', column: 'Todo', createdBy: 'Alice' }],
      });
      await seedBoard({
        projectId: 61,
        tasks: [{ task_id: 'shared-task-id', title: 'P61', column: 'Todo', createdBy: 'Alice' }],
      });

      await admin.put('/api/projects/60/tasks/shared-task-id').send({ title: 'P60 Updated' }).expect(200);
      await admin.put('/api/projects/61/tasks/shared-task-id').send({ title: 'P61 Updated' }).expect(200);

      await request(app).get('/api/projects/60/tasks/shared-task-id/history').expect(401);
      await admin.get('/api/projects/not-a-number/tasks/shared-task-id/history').expect(400);

      const p60History = await admin.get('/api/projects/60/tasks/shared-task-id/history').expect(200);
      expect(p60History.body.success).toBe(true);
      expect(p60History.body.data).toHaveLength(1);
      expect(p60History.body.data[0].projectId).toBe(60);
      expect(p60History.body.data[0].newValue).toBe('P60 Updated');
    });
  });
});
