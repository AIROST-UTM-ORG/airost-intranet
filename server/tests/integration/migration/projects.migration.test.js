const request = require('supertest');
const session = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../../setup/mongoSetup');
const { createApp } = require('../../../app');
const User = require('../../../src/features/members/models/member.model');
const Project = require('../../../src/features/projects/models/project.model');
const ProjectBoard = require('../../../src/features/projects/models/projectBoard.model');
const ProjectMember = require('../../../src/features/projects/models/projectMember.model');
const TaskHistory = require('../../../src/features/projects/models/taskHistory.model');
const projectRepository = require('../../../src/features/projects/repository/project.repository');
const historyService = require('../../../src/features/projects/services/history.service');
const projectService = require('../../../src/features/projects/services/project.service');
const projectMemberService = require('../../../src/features/projects/services/projectMember.service');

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
  test('rejects 12-character display names as project member IDs', () => {
    expect(() => projectMemberService.normalizeMemberships({
      members: [{ userId: 'John William', role: 'member' }],
    })).toThrow('Each project member must reference a valid user ID.');
  });

  describe('project routes and frontend API contract', () => {
    test('creates a project and board, then serves canonical and legacy list shapes', async () => {
      const agent = await createProjectAdminAgent();
      const lead = await createUser('Migration Project Lead');
      const created = await agent
        .post('/api/projects')
        .send({ title: 'New Migration Project', description: 'Created through feature routes', lead: String(lead._id) })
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

    test('creates and edits memberships using user IDs, and denies setup edits to non-admins', async () => {
      const admin = await createProjectAdminAgent();
      const lead = await createUser('Setup Lead');
      const member = await createUser('Setup Member');
      const created = await admin.post('/api/projects').send({ title: 'Membership Project', lead: String(lead._id) }).expect(201);
      const project = await Project.findOne({ projectId: created.body.data.projectId });
      expect(await ProjectMember.find({ projectId: project._id }).lean()).toEqual(expect.arrayContaining([
        expect.objectContaining({ userId: lead._id, role: 'lead' }),
      ]));

      const nonAdmin = await createAuthenticatedAgent(member);
      await nonAdmin.put('/api/projects/1/setup').send({ title: 'Forbidden Rename', version: 0 }).expect(403);
      const updated = await admin.put('/api/projects/1/setup').send({
        title: 'Updated Membership Project',
        lead: String(lead._id),
        members: [{ userId: String(member._id), role: 'member' }],
        version: created.body.data.version,
      }).expect(200);

      expect(updated.body.data.version).toBe(1);
      expect((await Project.findOne({ projectId: 1 })).title).toBe('Updated Membership Project');
      expect(await ProjectMember.countDocuments({ projectId: project._id, role: 'lead' })).toBe(1);
      expect(await ProjectMember.findOne({ projectId: project._id, userId: member._id, role: 'member' })).not.toBeNull();
    });

    test('updates the legacy project lead email for both lead and member-list changes', async () => {
      const admin = await createProjectAdminAgent();
      const originalLead = await createUser('Original Legacy Lead');
      const nextLead = await createUser('Next Legacy Lead');
      const finalLead = await createUser('Final Legacy Lead');
      const project = await createProject();
      await ProjectMember.create([
        { projectId: project._id, userId: originalLead._id, role: 'lead' },
        { projectId: project._id, userId: nextLead._id, role: 'member' },
        { projectId: project._id, userId: finalLead._id, role: 'member' },
      ]);

      const firstUpdate = await admin.put('/api/projects/1/setup').send({ lead: String(nextLead._id), version: 0 }).expect(200);
      expect(firstUpdate.body.data.version).toBe(1);
      expect((await Project.findOne({ projectId: 1 })).lead).toBe(nextLead.email);

      const secondUpdate = await admin.put('/api/projects/1/setup').send({
        members: [
          { userId: String(nextLead._id), role: 'member' },
          { userId: String(finalLead._id), role: 'lead' },
        ],
        version: firstUpdate.body.data.version,
      }).expect(200);
      expect(secondUpdate.body.data.version).toBe(2);
      expect((await Project.findOne({ projectId: 1 })).lead).toBe(finalLead.email);
      expect(await ProjectMember.countDocuments({ projectId: project._id, role: 'lead' })).toBe(1);
    });
    
    test('keeps the legacy lead unchanged when a membership update aborts', async () => {
      const originalLead = await createUser('Rollback Original Lead');
      const assignedMember = await createUser('Rollback Assigned Member');
      const nextLead = await createUser('Rollback Next Lead');
      const project = await createProject({ lead: originalLead.email });
      await ProjectMember.create([
        { projectId: project._id, userId: originalLead._id, role: 'lead' },
        { projectId: project._id, userId: assignedMember._id, role: 'member' },
      ]);
      await ProjectBoard.create({
        projectId: 1,
        tasks: [{ task_id: 'assigned-task', assignee: assignedMember._id }],
      });

      await expect(projectService.updateProjectSetup(1, {
        members: [{ userId: String(nextLead._id), role: 'lead' }],
        version: 0,
      })).rejects.toMatchObject({ code: 'MEMBER_HAS_ASSIGNED_TASKS', status: 409 });

      expect((await Project.findOne({ projectId: 1 })).version).toBe(0);

      expect((await Project.findOne({ projectId: 1 })).lead).toBe(originalLead.email);
      expect(await ProjectMember.findOne({ projectId: project._id, userId: originalLead._id, role: 'lead' })).not.toBeNull();
      expect(await ProjectMember.findOne({ projectId: project._id, userId: assignedMember._id, role: 'member' })).not.toBeNull();
      expect(await ProjectMember.findOne({ projectId: project._id, userId: nextLead._id })).toBeNull();
    });
    test('does not create a board for a nonexistent project with unassigned tasks', async () => {
      const admin = await createProjectAdminAgent();

      await admin.post('/api/projects/tracking').send({
        projectId: 999999,
        tasks: [{ task_id: 'task-1', title: 'Example', assignee: null }],
      }).expect(404);

      expect(await ProjectBoard.findOne({ projectId: 999999 })).toBeNull();
    });

    test('returns a conflict when board creation hits the projectId unique index', async () => {
      const admin = await createProjectAdminAgent();
      await createProject({ projectId: 42 });
      const duplicateKeyError = Object.assign(
        new Error('Duplicate project board projectId'),
        { code: 11000, keyPattern: { projectId: 1 } },
      );
      const createBoard = jest
        .spyOn(projectRepository, 'createBoard')
        .mockRejectedValueOnce(duplicateKeyError);

      try {
        const response = await admin.post('/api/projects/tracking').send({
          projectId: 42,
          tasks: [{ task_id: 'task-1', title: 'Example', assignee: null }],
        }).expect(409);

        expect(response.body.error.code).toBe('CONCURRENT_MODIFICATION');
        expect(await ProjectBoard.findOne({ projectId: 42 })).toBeNull();
      } finally {
        createBoard.mockRestore();
      }
    });

    test('rejects setup updates that remove the project lead', async () => {
      const admin = await createProjectAdminAgent();
      const lead = await createUser('Required Setup Lead');
      const member = await createUser('Required Setup Member');
      const project = await createProject();
      await ProjectMember.create([
        { projectId: project._id, userId: lead._id, role: 'lead' },
        { projectId: project._id, userId: member._id, role: 'member' },
      ]);

      await admin.put('/api/projects/1/setup').send({ lead: null, version: 0 }).expect(400);
      await admin.put('/api/projects/1/setup').send({
        members: [{ userId: String(member._id), role: 'member' }],
        version: 0,
      }).expect(400);

      expect(await ProjectMember.findOne({ projectId: project._id, userId: lead._id, role: 'lead' })).not.toBeNull();
      expect(await ProjectMember.countDocuments({ projectId: project._id, role: 'lead' })).toBe(1);
    });

    test('rejects stale setup updates from a second admin without overwriting newer membership changes', async () => {
      const adminOne = await createAuthenticatedAgent(await createUser('Admin One', ['admin']));
      const adminTwo = await createAuthenticatedAgent(await createUser('Admin Two', ['admin']));
      const lead = await createUser('Concurrent Setup Lead');
      const existingMember = await createUser('Existing Setup Member');
      const addedMember = await createUser('Added Setup Member');

      const created = await adminOne.post('/api/projects').send({
        title: 'Shared Project',
        description: 'Initial description',
        lead: String(lead._id),
        members: [{ userId: String(existingMember._id), role: 'member' }],
      }).expect(201);
      expect(created.body.data.version).toBe(0);

      const loadedByAdminOne = (await adminOne.get('/api/projects').expect(200)).body.data[0];
      const loadedByAdminTwo = (await adminTwo.get('/api/projects').expect(200)).body.data[0];
      expect(loadedByAdminOne.version).toBe(0);
      expect(loadedByAdminTwo.version).toBe(0);

      // Admin One saves a membership change first.
      const firstSave = await adminOne.put('/api/projects/1/setup').send({
        title: 'Shared Project',
        description: 'Updated by Admin One',
        lead: String(lead._id),
        members: [
          { userId: String(existingMember._id), role: 'member' },
          { userId: String(addedMember._id), role: 'advisor' },
        ],
        version: loadedByAdminOne.version,
      }).expect(200);
      expect(firstSave.body.data.version).toBe(1);

      // Admin Two submits stale form data captured at version 0 that omits addedMember.
      const staleSave = await adminTwo.put('/api/projects/1/setup').send({
        title: 'Stale Overwrite Title',
        description: 'Stale description',
        lead: String(lead._id),
        members: [{ userId: String(existingMember._id), role: 'member' }],
        version: loadedByAdminTwo.version,
      }).expect(409);

      expect(staleSave.body).toMatchObject({
        success: false,
        error: { code: 'PROJECT_SETUP_CONFLICT' },
      });

      // Verify neither project metadata nor memberships were altered by the rejected request.
      const storedProject = await Project.findOne({ projectId: 1 });
      expect(storedProject.title).toBe('Shared Project');
      expect(storedProject.description).toBe('Updated by Admin One');
      expect(storedProject.version).toBe(1);
      expect(await ProjectMember.findOne({
        projectId: storedProject._id,
        userId: addedMember._id,
        role: 'advisor',
      })).not.toBeNull();
    });

    test('handles legacy projects without a stored version field and enforces atomic concurrent setup updates', async () => {
      const adminOne = await createAuthenticatedAgent(await createUser('Legacy Admin One', ['admin']));
      const adminTwo = await createAuthenticatedAgent(await createUser('Legacy Admin Two', ['admin']));
      const lead = await createUser('Legacy Version Lead');
      const memberA = await createUser('Legacy Member A');
      const memberB = await createUser('Legacy Member B');

      const insertResult = await Project.collection.insertOne({
        projectId: 1,
        title: 'Legacy Project',
        description: 'No version field stored',
        lead: lead.email,
      });
      await ProjectMember.create({ projectId: insertResult.insertedId, userId: lead._id, role: 'lead' });

      const listed = await adminOne.get('/api/projects').expect(200);
      expect(listed.body.data[0].version).toBe(0);

      // Concurrent submissions both targeting version 0: exactly one succeeds and one gets 409.
      const responses = await Promise.all([
        adminOne.put('/api/projects/1/setup').send({
          title: 'Admin One Title',
          lead: String(lead._id),
          members: [{ userId: String(memberA._id), role: 'member' }],
          version: 0,
        }),
        adminTwo.put('/api/projects/1/setup').send({
          title: 'Admin Two Title',
          lead: String(lead._id),
          members: [{ userId: String(memberB._id), role: 'advisor' }],
          version: 0,
        }),
      ]);

      const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const winner = responses.find((res) => res.status === 200);
      const loser = responses.find((res) => res.status === 409);
      expect(winner.body.data.version).toBe(1);
      expect(loser.body.error.code).toBe('PROJECT_SETUP_CONFLICT');

      const stored = await Project.findOne({ projectId: 1 });
      expect(stored.version).toBe(1);
      expect(stored.title).toBe(winner.body.data.title);
    });

    test('project deletion removes membership rows in the same operation', async () => {
      const admin = await createProjectAdminAgent();
      const member = await createUser('Delete Membership Member');
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: member._id, role: 'member' });
      await admin.delete('/api/projects/1').expect(200);
      expect(await ProjectMember.countDocuments({ projectId: project._id })).toBe(0);
    });

    test('blocks removing a member while assigned tasks remain', async () => {
      const lead = await createUser('Assigned Project Lead');
      const member = await createUser('Assigned Member');
      const project = await createProject();
      await ProjectMember.create([
        { projectId: project._id, userId: lead._id, role: 'lead' },
        { projectId: project._id, userId: member._id, role: 'member' },
      ]);
      await ProjectBoard.create({ projectId: 1, tasks: [{ task_id: 'assigned-task', assignee: member._id }] });
      await expect(projectMemberService.removeProjectMember(1, String(member._id))).rejects.toMatchObject({
        code: 'MEMBER_HAS_ASSIGNED_TASKS', status: 409,
      });
      expect(await ProjectMember.findOne({ projectId: project._id, userId: member._id })).not.toBeNull();
    });

    test('rejects removal of the only project lead', async () => {
      const lead = await createUser('Only Project Lead');
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: lead._id, role: 'lead' });

      await expect(projectMemberService.removeProjectMember(1, String(lead._id)))
        .rejects.toMatchObject({ status: 400 });

      expect(await ProjectMember.findOne({ projectId: project._id, userId: lead._id, role: 'lead' })).not.toBeNull();
    });

    test('rejects demoting the only project lead', async () => {
      const lead = await createUser('Demoted Project Lead');
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: lead._id, role: 'lead' });

      await expect(projectMemberService.updateProjectMember(1, String(lead._id), 'member'))
        .rejects.toMatchObject({ status: 400 });

      expect(await ProjectMember.findOne({ projectId: project._id, userId: lead._id, role: 'lead' })).not.toBeNull();
    });

    test('promotes a member by replacing the existing lead in one operation', async () => {
      const lead = await createUser('Replaced Project Lead');
      const nextLead = await createUser('Promoted Project Lead');
      const project = await createProject();
      await ProjectMember.create([
        { projectId: project._id, userId: lead._id, role: 'lead' },
        { projectId: project._id, userId: nextLead._id, role: 'member' },
      ]);

      await projectMemberService.assignProjectMember(1, String(nextLead._id), 'lead');

      expect(await ProjectMember.countDocuments({ projectId: project._id, role: 'lead' })).toBe(1);
      expect(await ProjectMember.findOne({ projectId: project._id, userId: nextLead._id, role: 'lead' })).not.toBeNull();
      expect(await ProjectMember.findOne({ projectId: project._id, userId: lead._id, role: 'member' })).not.toBeNull();
      expect((await Project.findOne({ projectId: 1 })).lead).toBe(nextLead.email);
    });

    test('allows removing a lead when another lead remains', async () => {
      const firstLead = await createUser('First Existing Lead');
      const remainingLead = await createUser('Remaining Existing Lead');
      const project = await createProject();
      await ProjectMember.init();
      await ProjectMember.collection.dropIndex('projectId_1');
      try {
        await ProjectMember.collection.insertMany([
          { projectId: project._id, userId: firstLead._id, role: 'lead' },
          { projectId: project._id, userId: remainingLead._id, role: 'lead' },
        ]);

        await projectMemberService.removeProjectMember(1, String(firstLead._id));

        expect(await ProjectMember.findOne({ projectId: project._id, userId: firstLead._id })).toBeNull();
        expect(await ProjectMember.findOne({ projectId: project._id, userId: remainingLead._id, role: 'lead' })).not.toBeNull();
      } finally {
        await ProjectMember.collection.createIndex(
          { projectId: 1 },
          { unique: true, partialFilterExpression: { role: 'lead' } },
        );
      }
    });

    test('returns projects by membership with task counts for supported board columns', async () => {
      const member = await createUser('Dashboard Member');
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: member._id, role: 'member' });
      await ProjectBoard.create({ projectId: 1, tasks: [
        { task_id: 'a', column: 'backlog' }, { task_id: 'b', column: 'todo' },
        { task_id: 'c', column: 'doing' }, { task_id: 'd', column: 'done' },
        { task_id: 'e', column: 'In Progress' }, { task_id: 'f', column: 'COMPLETED' },
      ] });
      const agent = await createAuthenticatedAgent(member);
      const response = await agent.get('/api/projects/mine').expect(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].taskCounts).toEqual({ backlog: 1, todo: 1, inProgress: 2, done: 2, total: 6 });
    });

    test('requires authentication and excludes projects without a matching membership', async () => {
      await request(app).get('/api/projects/mine').expect(401);

      const member = await createUser('Scoped Dashboard Member');
      const memberProject = await createProject({ title: 'Visible Project' });
      const otherProject = await createProject({ projectId: 2, title: 'Hidden Project' });
      await ProjectMember.create({ projectId: memberProject._id, userId: member._id, role: 'member' });

      const agent = await createAuthenticatedAgent(member);
      const response = await agent.get('/api/projects/mine').expect(200);
      const returnedProjectIds = response.body.data.map(({ projectId }) => projectId);

      expect(returnedProjectIds).toEqual([memberProject.projectId]);
      expect(returnedProjectIds).not.toContain(otherProject.projectId);
    });

    test('rejects a non-member assignee on the board refresh write path', async () => {
      const owner = await createUser('Task API Owner');
      const notMember = await createUser('Not A Project Member');
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: owner._id, role: 'lead' });
      const agent = await createAuthenticatedAgent(owner);
      const denied = await agent.post('/api/projects/tracking').send({ projectId: 1, tasks: [{ task_id: 'unassigned-task', assignee: String(notMember._id) }] }).expect(403);
      expect(denied.body.error.code).toBe('ASSIGNEE_NOT_PROJECT_MEMBER');
      expect(await ProjectBoard.countDocuments({ projectId: 1 })).toBe(0);
      await ProjectBoard.create({ projectId: 1, tasks: [{ task_id: 'existing-task', createdBy: owner._id, title: 'Existing' }] });
      await agent.put('/api/projects/tracking').send({ projectId: 1, tasks: [
        { task_id: 'existing-task', title: 'Existing' },
        { task_id: 'refresh-task', assignee: String(notMember._id) },
      ] }).expect(403);
      await agent.put('/api/projects/update').send({ projectId: 1, tasks: {
        task_id: 'existing-task', assignee: String(notMember._id),
      } }).expect(403);
    });

    test('stores task creator and assignee IDs, and reports unresolved and ambiguous legacy identities', async () => {
      const admin = await createProjectAdminAgent();
      const lead = await createUser('Identity Lead');
      const assignee = await createUser('Identity Assignee');
      await User.create({ name: 'Duplicate Identity', email: 'duplicate-one@example.com', positions: ['member'] });
      await User.create({ name: 'Duplicate Identity', email: 'duplicate-two@example.com', positions: ['member'] });
      const project = await createProject();
      await ProjectMember.create({ projectId: project._id, userId: lead._id, role: 'lead' });
      await ProjectMember.create({ projectId: project._id, userId: assignee._id, role: 'member' });
      const ownerAgent = await createAuthenticatedAgent(lead);
      const created = await ownerAgent.post('/api/projects/tracking').send({ projectId: 1, tasks: [{ task_id: 'new-stable', assignee: String(assignee._id) }] }).expect(201);
      expect(created.body.data.tasks[0]).toMatchObject({ assignee: String(assignee._id), assigneeDisplay: 'Identity Assignee', createdByDisplay: 'Identity Lead' });
      const storedNew = await ProjectBoard.findOne({ projectId: 1 });
      expect(String(storedNew.tasks[0].createdBy)).toBe(String(lead._id));
      expect(String(storedNew.tasks[0].assignee)).toBe(String(assignee._id));

      storedNew.tasks.push(
        { task_id: 'legacy-mappable', assignee: 'identity.assignee@example.com', createdBy: 'missing-person' },
        { task_id: 'legacy-ambiguous', assignee: 'Duplicate Identity', createdBy: 'missing-person' },
      );
      await storedNew.save();
      const response = await admin.post('/api/projects/task-identities/migrate').expect(200);
      expect(response.body.data.migrated).toBe(1);
      expect(response.body.data.unresolved).toEqual(expect.arrayContaining([
        expect.objectContaining({ taskId: 'legacy-mappable', field: 'createdBy', reason: 'no_matching_user' }),
      ]));
      expect(response.body.data.ambiguous).toEqual(expect.arrayContaining([
        expect.objectContaining({ taskId: 'legacy-ambiguous', field: 'assignee', candidateCount: 2 }),
      ]));
      const migrated = await ProjectBoard.findOne({ projectId: 1 });
      expect(String(migrated.tasks.find(({ task_id }) => task_id === 'legacy-mappable').assignee)).toBe(String(assignee._id));
      expect(migrated.tasks.find(({ task_id }) => task_id === 'legacy-ambiguous').assignee).toBe('Duplicate Identity');
      await User.updateOne({ _id: assignee._id }, { $set: { name: 'Renamed Assignee', email: 'renamed-assignee@example.com' } });
      const boardResponse = await ownerAgent.get('/api/projects/tracking/1').expect(200);
      expect(boardResponse.body.data.tasks.find(({ task_id }) => task_id === 'legacy-mappable')).toMatchObject({
        assignee: String(assignee._id), assigneeDisplay: 'Renamed Assignee',
      });
    });

    test('rolls project creation back when board creation fails', async () => {
      const agent = await createProjectAdminAgent();
      const lead = await createUser('Rollback Project Lead');
      const createBoard = jest.spyOn(projectRepository, 'createBoard').mockRejectedValueOnce(new Error('board write failed'));
      try {
        await agent.post('/api/projects').send({ title: 'Rollback Project', lead: String(lead._id) }).expect(500);
        expect(await Project.countDocuments()).toBe(0);
        expect(await ProjectBoard.countDocuments()).toBe(0);
        const nextProject = await agent.post('/api/projects').send({ title: 'After Rollback', lead: String(lead._id) }).expect(201);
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
      const agent = await createProjectAdminAgent();
      await ProjectBoard.create({
        projectId: 1,
        tasks: [{ task_id: 'frontend-task', title: 'Read migrated board', createdBy: 'Project Owner' }],
      });

      const board = await agent.get('/api/projects/tracking/1').expect(200);
      const history = await agent.get('/api/projects/tasks/frontend-task/history').expect(200);
      const projectHistory = await agent.get('/api/projects/1/history').expect(200);

      expect(board.body).toMatchObject({ success: true, data: { projectId: 1, tasks: [{ task_id: 'frontend-task' }] } });
      expect(history.body).toEqual({ success: true, data: [] });
      expect(projectHistory.body).toEqual({ success: true, data: [] });
      expect((await agent.get('/projects/tracking/1').expect(200)).body).toEqual(board.body.data);

      const invalidHistoryId = await agent.get('/api/projects/1abc/history').expect(400);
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
      await createProject({ projectId: 8 });

      await agent
        .post('/api/projects/tracking')
        .send({
          projectId: 8,
          tasks: [{ task_id: 'owned-task', title: 'Owned task', createdBy: 'spoofed@example.com' }],
        })
        .expect(201);

      let board = await ProjectBoard.findOne({ projectId: 8 });
      expect(String(board.tasks[0].createdBy)).toBe(String(owner._id));

      await agent
        .put('/api/projects/tracking')
        .send({ projectId: 8, tasks: [] })
        .expect(200);

      board = await ProjectBoard.findOne({ projectId: 8 });
      expect(board.tasks).toHaveLength(0);
      const deletionHistory = await TaskHistory.findOne({ taskId: 'owned-task', changeType: 'deleted' }).lean();
      expect(deletionHistory).toEqual(expect.objectContaining({
        field: 'task_deleted',
        changedBy: String(owner._id),
      }));
    });

    test('rolls board replacement back when task history persistence fails', async () => {
      const owner = await createUser('Rollback Task Owner');
      const agent = await createAuthenticatedAgent(owner);
      await createProject({ projectId: 18 });
      await ProjectBoard.create({
        projectId: 18,
        tasks: [{ task_id: 'atomic-task', title: 'Keep until history succeeds', createdBy: owner._id }],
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
        createdBy: String(owner._id),
      };
      const created = await agent
        .post('/api/projects/tracking')
        .send({ projectId: 1, tasks: [task] })
        .expect(200);

      expect(created.body.data.tasks).toEqual(expect.arrayContaining([
        expect.objectContaining({ task_id: 'history-task', title: 'Initial title' }),
      ]));
      await expect(TaskHistory.find({ taskId: 'history-task' }).lean()).resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ changeType: 'created', changedBy: String(owner._id) }),
      ]));

      await agent
        .put('/api/projects/update')
        .send({ projectId: 1, tasks: { ...task, title: 'Updated title', createdBy: 'spoofed@example.com' }, changedBy: 'forged actor' })
        .expect(200);

      const persistedBoard = await ProjectBoard.findOne({ projectId: 1 });
      expect(persistedBoard.tasks[0].title).toBe('Updated title');
      expect(String(persistedBoard.tasks[0].createdBy)).toBe(String(owner._id));
      const history = await agent.get('/api/projects/tasks/history-task/history').expect(200);
      expect(history.body.data).toEqual(expect.arrayContaining([
        expect.objectContaining({ changeType: 'updated', field: 'title', changedBy: String(owner._id) }),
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
        tasks: [{ task_id: 'protected-task', title: 'Protected title', createdBy: owner._id }],
      });

      const updateDenied = await memberAgent
        .put('/api/projects/update')
        .send({ projectId: 1, tasks: { task_id: 'protected-task', title: 'Unauthorized title', createdBy: String(owner._id) } })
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
