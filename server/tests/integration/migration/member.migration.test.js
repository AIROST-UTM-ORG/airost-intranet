const request = require('supertest');
const mongoose = require('mongoose');
const session = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../../setup/mongoSetup');
const { createApp } = require('../../../app');
const User = require('../../../src/features/members/models/member.model');
const Project = require('../../../src/features/projects/models/project.model');

let app;
let sessionStore;

const createUser = (overrides = {}) => User.create({
  name: 'Member Migration User',
  email: `member-${new mongoose.Types.ObjectId()}@example.com`,
  positions: ['member'],
  featuredProjectIds: [],
  ...overrides,
});

const createAuthenticatedAgent = async (user) => {
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user.id }).expect(200);
  return agent;
};

beforeAll(async () => {
  await connect();
  sessionStore = new session.MemoryStore();
  app = createApp({ sessionStore });
});

afterEach(async () => {
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe('members feature migration integration', () => {
  describe('directory routes', () => {
    test.each(['/api/user/users', '/user/users'])(
      'requires an authenticated session at %s',
      async (path) => {
        const response = await request(app).get(path).expect(401);
        expect(response.body).toEqual({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Authentication is required' },
        });
      }
    );

    test('filters, sorts, paginates, counts, and formats active directory users', async () => {
      const viewer = await createUser({ isActive: false });
      await createUser({ name: 'Alice', email: 'alice-member@example.com', year: 'Year 2' });
      await createUser({ name: 'Alicia', email: 'alicia-member@example.com', year: 'Year 2' });
      await createUser({ name: 'Alina', email: 'alina-admin@example.com', positions: ['admin'], year: 'Year 2' });
      await createUser({ name: 'Alicia Old', email: 'alicia-old@example.com', year: 'Year 2', isActive: false });
      const agent = await createAuthenticatedAgent(viewer);

      const response = await agent
        .get('/api/user/users?search=Ali&role=member&year=Year%202&page=2&limit=1')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        meta: { page: 2, limit: 1, total: 2 },
      });
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0]).toEqual(expect.objectContaining({
        name: 'Alicia',
        positions: ['member'],
        year: 'Year 2',
      }));
      expect(response.body.data[0]).not.toHaveProperty('googleId');
      expect(response.body.data[0]).not.toHaveProperty('googleID');
      expect(response.body.data[0]).not.toHaveProperty('__v');
      expect(response.body.data[0]).not.toHaveProperty('isActive');
    });

    test('canonical directory routes return an envelope and legacy routes return the raw array', async () => {
      const viewer = await createUser({ isActive: false });
      await createUser({ name: 'Directory Member' });
      const agent = await createAuthenticatedAgent(viewer);

      const canonical = await agent.get('/api/user/users?page=1&limit=10').expect(200);
      const legacy = await agent.get('/user/users?page=1&limit=10').expect(200);

      expect(legacy.body).toEqual(canonical.body.data);
      expect(canonical.body).toMatchObject({
        success: true,
        meta: { page: 1, limit: 10, total: 1 },
      });
      expect(canonical.body.data[0].name).toBe('Directory Member');
    });

    test('returns a standard validation error for invalid query parameters', async () => {
      const viewer = await createUser();
      const agent = await createAuthenticatedAgent(viewer);

      const response = await agent.get('/api/user/users?page=0&limit=10').expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invalid page parameter.',
      });
    });

    test('matches search case-insensitively across name, email, course, year, and positions and escapes regex characters', async () => {
      const viewer = await createUser({ isActive: false });
      await createUser({
        name: 'Grace Hopper',
        email: 'grace.compiler@example.com',
        course: 'Software Engineering',
        year: 'Year 4',
        positions: ['project lead'],
      });
      await createUser({
        name: 'Alan (C++) Turing',
        email: 'alan.math@example.com',
        course: 'Computer Science',
        year: 'Year 1',
        positions: ['researcher'],
      });
      const agent = await createAuthenticatedAgent(viewer);

      const byName = await agent.get('/api/user/users?search=HOPPER').expect(200);
      expect(byName.body.data.map((u) => u.name)).toEqual(['Grace Hopper']);

      const byEmail = await agent.get('/api/user/users?search=COMPILER@EXAMPLE').expect(200);
      expect(byEmail.body.data.map((u) => u.name)).toEqual(['Grace Hopper']);

      const byCourse = await agent.get('/api/user/users?search=software').expect(200);
      expect(byCourse.body.data.map((u) => u.name)).toEqual(['Grace Hopper']);

      const byYear = await agent.get('/api/user/users?search=year%204').expect(200);
      expect(byYear.body.data.map((u) => u.name)).toEqual(['Grace Hopper']);

      const byPositions = await agent.get('/api/user/users?search=RESEARCHER').expect(200);
      expect(byPositions.body.data.map((u) => u.name)).toEqual(['Alan (C++) Turing']);

      const byEscapedRegex = await agent.get('/api/user/users?search=(C%2B%2B)').expect(200);
      expect(byEscapedRegex.body.data.map((u) => u.name)).toEqual(['Alan (C++) Turing']);
      expect(byEscapedRegex.body.meta).toEqual({ page: 1, limit: 20, total: 1 });

      await createUser({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        course: 'Mathematics',
        year: 'Year 2',
        positions: ['member'],
        description: 'unique-bio-only-token',
      });
      const byDescriptionOnly = await agent.get('/api/user/users?search=unique-bio-only-token').expect(200);
      expect(byDescriptionOnly.body.data).toEqual([]);
      expect(byDescriptionOnly.body.meta).toEqual({ page: 1, limit: 20, total: 0 });
    });

    test('applies allowlisted global sorting before pagination across page boundaries', async () => {
      const viewer = await createUser({ isActive: false });
      await createUser({ name: 'Charlie', email: 'c@example.com', course: 'Robotics', year: 'Year 3', positions: ['member', 'admin'] });
      await createUser({ name: 'alice', email: 'z@example.com', course: 'AI', year: 'Year 1', positions: ['Lead', 'member'] });
      await createUser({ name: 'Bob', email: 'a@example.com', course: 'Cybersecurity', year: 'Year 2', positions: ['admin'] });
      await createUser({ name: 'Dana', email: 'd@example.com', course: 'Data Science', year: 'Year 4', positions: [] });
      const agent = await createAuthenticatedAgent(viewer);

      const nameDescPage1 = await agent.get('/api/user/users?sort=name-desc&page=1&limit=2').expect(200);
      const nameDescPage2 = await agent.get('/api/user/users?sort=name-desc&page=2&limit=2').expect(200);
      expect(nameDescPage1.body.data.map((u) => u.name)).toEqual(['Dana', 'Charlie']);
      expect(nameDescPage2.body.data.map((u) => u.name)).toEqual(['Bob', 'alice']);
      expect(nameDescPage1.body.meta).toEqual({ page: 1, limit: 2, total: 4 });
      expect(nameDescPage2.body.meta).toEqual({ page: 2, limit: 2, total: 4 });

      const byRole = await agent.get('/api/user/users?sort=role').expect(200);
      expect(byRole.body.data.map((u) => u.name)).toEqual(['Dana', 'Bob', 'alice', 'Charlie']);

      const byRoleDesc = await agent.get('/api/user/users?sort=role-desc').expect(200);
      expect(byRoleDesc.body.data.map((u) => u.name)).toEqual(['Charlie', 'alice', 'Bob', 'Dana']);

      const byYearDesc = await agent.get('/api/user/users?sort=year-desc').expect(200);
      expect(byYearDesc.body.data.map((u) => u.name)).toEqual(['Dana', 'Charlie', 'Bob', 'alice']);

      const byEmailAsc = await agent.get('/api/user/users?sort=email-asc').expect(200);
      expect(byEmailAsc.body.data.map((u) => u.name)).toEqual(['Bob', 'Charlie', 'Dana', 'alice']);

      const byCourseAsc = await agent.get('/api/user/users?sort=course-asc').expect(200);
      expect(byCourseAsc.body.data.map((u) => u.name)).toEqual(['alice', 'Bob', 'Dana', 'Charlie']);
    });

    test('supports timestamp sorting, deterministic _id tie-breaking, and combined filter + sort + pagination', async () => {
      const viewer = await createUser({ isActive: false });
      const firstId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
      const secondId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439012');
      const thirdId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439013');

      await User.collection.insertMany([
        {
          _id: thirdId,
          name: 'Sam',
          email: 'sam-3@example.com',
          course: 'Robotics',
          year: 'Year 2',
          positions: ['member'],
          featuredProjectIds: [],
          isActive: true,
          createdAt: new Date('2025-01-03T00:00:00.000Z'),
          updatedAt: new Date('2025-02-01T00:00:00.000Z'),
        },
        {
          _id: firstId,
          name: 'Sam',
          email: 'sam-1@example.com',
          course: 'Robotics',
          year: 'Year 2',
          positions: ['Member'],
          featuredProjectIds: [],
          isActive: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-02-03T00:00:00.000Z'),
        },
        {
          _id: secondId,
          name: 'Sam',
          email: 'sam-2@example.com',
          course: 'Robotics',
          year: 'Year 2',
          positions: ['member'],
          featuredProjectIds: [],
          isActive: true,
          createdAt: new Date('2025-01-02T00:00:00.000Z'),
          updatedAt: new Date('2025-02-02T00:00:00.000Z'),
        },
      ]);
      const agent = await createAuthenticatedAgent(viewer);

      const tiePage1 = await agent.get('/api/user/users?sort=name-asc&page=1&limit=2').expect(200);
      const tiePage2 = await agent.get('/api/user/users?sort=name-asc&page=2&limit=2').expect(200);
      expect(tiePage1.body.data.map((u) => u._id)).toEqual([firstId.toString(), secondId.toString()]);
      expect(tiePage2.body.data.map((u) => u._id)).toEqual([thirdId.toString()]);

      const byCreatedDesc = await agent.get('/api/user/users?sort=createdAt-desc').expect(200);
      expect(byCreatedDesc.body.data.map((u) => u._id)).toEqual([thirdId.toString(), secondId.toString(), firstId.toString()]);

      const byUpdatedDesc = await agent.get('/api/user/users?sort=updatedAt-desc').expect(200);
      expect(byUpdatedDesc.body.data.map((u) => u._id)).toEqual([firstId.toString(), secondId.toString(), thirdId.toString()]);

      const combined = await agent
        .get('/api/user/users?search=robotics&role=member&year=Year%202&sort=email-desc&page=2&limit=1')
        .expect(200);
      expect(combined.body.meta).toEqual({ page: 2, limit: 1, total: 3 });
      expect(combined.body.data.map((u) => u.email)).toEqual(['sam-2@example.com']);
    });

    test.each([
      '/api/user/users?sort=googleId',
      '/api/user/users?sort=constructor',
      '/api/user/users?sort=',
      '/api/user/users?sort=-name',
      '/api/user/users?sort=name-asc&sort=name-desc',
      '/api/user/users?limit=101',
      '/api/user/users?limit=0x10',
      '/api/user/users?role=',
      '/api/user/users?role[]=member',
      '/api/user/users?year=',
      '/api/user/users?page[]=1',
      '/api/user/users?page=1e2',
    ])('rejects malformed or unallowlisted query %s with 400 VALIDATION_ERROR', async (url) => {
      const viewer = await createUser({ isActive: false });
      const agent = await createAuthenticatedAgent(viewer);

      const response = await agent.get(url).expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('profile update routes', () => {
    test('requires authentication before accepting a profile update', async () => {
      const user = await createUser();

      const response = await request(app)
        .patch(`/api/user/${user.id}`)
        .send({ name: 'Unauthenticated Change' })
        .expect(401);

      expect(response.body.error.code).toBe('UNAUTHENTICATED');
      expect((await User.findById(user.id)).name).toBe('Member Migration User');
    });

    test('allows a member to update their own profile and persists normalized fields', async () => {
      const user = await createUser();
      const project = await Project.create({ projectId: 21, title: 'Member Project', description: 'Featured project' });
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch(`/api/user/${user.id}`)
        .send({
          name: 'Updated Member',
          instagramUrl: '@updated.member',
          featuredProjectIds: [project.id],
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(expect.objectContaining({
        _id: user.id,
        name: 'Updated Member',
        instagramUrl: 'https://www.instagram.com/updated.member/',
        featuredProjectIds: [expect.objectContaining({ _id: project.id, title: 'Member Project' })],
      }));
      expect(response.body.data).not.toHaveProperty('googleId');
      expect(response.body.data).not.toHaveProperty('__v');

      const persisted = await User.findById(user.id);
      expect(persisted.name).toBe('Updated Member');
      expect(persisted.instagramUrl).toBe('https://www.instagram.com/updated.member/');
      expect(persisted.featuredProjectIds.map(String)).toEqual([project.id]);
    });

    test('preserves omitted origin fields when updating part of the origin object', async () => {
      const user = await createUser({ origin: { state: 'Selangor', country: 'Malaysia' } });
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch(`/api/user/${user.id}`)
        .send({ origin: { state: 'Johor' } })
        .expect(200);

      expect(response.body.data.origin).toEqual({ state: 'Johor', country: 'Malaysia' });
      const persisted = await User.findById(user.id);
      expect(persisted.origin.toObject()).toEqual({ state: 'Johor', country: 'Malaysia' });
    });

    test('rejects unsupported profile fields with a 400 validation error', async () => {
      const user = await createUser();
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch(`/api/user/${user.id}`)
        .send({ positions: ['admin'] })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          details: { unsupportedFields: ['positions'] },
        },
      });
      expect((await User.findById(user.id)).positions).toEqual(['member']);
    });

    test('rejects malformed social URLs without changing the profile', async () => {
      const user = await createUser();
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch(`/api/user/${user.id}`)
        .send({ linkedinUrl: 'https://example.com/not-linkedin' })
        .expect(400);

      expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
      expect((await User.findById(user.id)).linkedinUrl).toBe('');
    });

    test('rejects non-profile social URL paths, queries, and fragments', async () => {
      const user = await createUser();
      const agent = await createAuthenticatedAgent(user);
      const invalidLinks = [
        { githubUrl: 'https://github.com/ada/settings' },
        { instagramUrl: 'https://instagram.com/ada/reels' },
        { linkedinUrl: 'https://linkedin.com/company/ada' },
        { linkedinUrl: 'https://linkedin.com/in/ada/details' },
        { githubUrl: 'https://github.com/ada?tab=repositories' },
        { instagramUrl: 'https://instagram.com/ada#posts' },
      ];

      for (const profile of invalidLinks) {
        const response = await agent.patch(`/api/user/${user.id}`).send(profile).expect(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      }

      const persisted = await User.findById(user.id);
      expect(persisted.githubUrl).toBe('');
      expect(persisted.instagramUrl).toBe('');
      expect(persisted.linkedinUrl).toBe('');
    });

    test('returns 403 when a non-admin member attempts to update another profile', async () => {
      const member = await createUser();
      const target = await createUser({ name: 'Protected Member' });
      const agent = await createAuthenticatedAgent(member);

      const response = await agent
        .patch(`/api/user/${target.id}`)
        .send({ name: 'Unauthorized Change' })
        .expect(403);

      expect(response.body.error.code).toBe('FORBIDDEN');
      expect((await User.findById(target.id)).name).toBe('Protected Member');
    });

    test('legacy profile route also blocks a non-admin from changing another member', async () => {
      const member = await createUser();
      const target = await createUser({ name: 'Legacy Protected Member' });
      const agent = await createAuthenticatedAgent(member);

      const response = await agent
        .patch(`/user/${target.id}`)
        .send({ name: 'Legacy Unauthorized Change' })
        .expect(403);

      expect(response.body.error.code).toBe('FORBIDDEN');
      expect((await User.findById(target.id)).name).toBe('Legacy Protected Member');
    });

    test('legacy profile updates return the raw sanitized user', async () => {
      const user = await createUser({ googleId: 'legacy-secret' });
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch(`/user/${user.id}`)
        .send({ name: 'Legacy Updated Member' })
        .expect(200);

      expect(response.body).toEqual(expect.objectContaining({
        _id: user.id,
        name: 'Legacy Updated Member',
      }));
      expect(response.body).not.toHaveProperty('success');
      expect(response.body).not.toHaveProperty('googleId');
      expect(response.body).not.toHaveProperty('__v');
    });

    test('allows an administrator to update another member profile', async () => {
      const admin = await createUser({ positions: ['admin'] });
      const target = await createUser({ name: 'Admin Target' });
      const agent = await createAuthenticatedAgent(admin);

      const response = await agent
        .patch(`/api/user/${target.id}`)
        .send({ name: 'Updated by Admin' })
        .expect(200);

      expect(response.body.data.name).toBe('Updated by Admin');
      expect((await User.findById(target.id)).name).toBe('Updated by Admin');
    });

    test('returns 404 for malformed profile IDs', async () => {
      const user = await createUser();
      const agent = await createAuthenticatedAgent(user);

      const response = await agent
        .patch('/api/user/not-an-object-id')
        .send({ name: 'Updated Member' })
        .expect(404);

      expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
    });
  });
});
