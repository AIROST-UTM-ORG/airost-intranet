const request = require('supertest');
const mongoose = require('mongoose');
const session = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../../setup/mongoSetup');
const { createApp } = require('../../../app');
const User = require('../../../src/features/members/models/member.model');

let app;
let sessionStore;

const createUser = (overrides = {}) =>
  User.create({
    googleId: `google-${new mongoose.Types.ObjectId()}`,
    name: 'Admin Test User',
    email: `user-${new mongoose.Types.ObjectId()}@example.com`,
    positions: ['member'],
    photoUrl: 'https://example.com/photo.jpg',
    ...overrides,
  });

const createAuthenticatedAgent = async (user) => {
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user.id || user._id.toString() }).expect(200);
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

describe('Member Admin feature migration integration', () => {
  describe('POST /api/admin/users/verified and POST /admin/users/verified', () => {
    test.each(['/api/admin/users/verified', '/admin/users/verified'])(
      'returns 401 when unauthenticated at %s',
      async (path) => {
        const res = await request(app)
          .post(path)
          .send({ name: 'Dave', email: 'dave@airost.com', position: 'member' });
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('UNAUTHENTICATED');
      }
    );

    test.each([
      ['member role', ['member']],
      ['project lead role', ['project lead']],
      ['advisor role', ['advisor']],
      ['empty positions', []],
    ])('returns 403 when non-admin calls POST (%s)', async (_label, positions) => {
      const nonAdmin = await createUser({ positions });
      const agent = await createAuthenticatedAgent(nonAdmin);

      for (const path of ['/api/admin/users/verified', '/admin/users/verified']) {
        const res = await agent
          .post(path)
          .send({ name: 'Dave', email: 'dave@airost.com', position: 'member' });
        expect(res.status).toBe(403);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    });

    test('validates payload and rejects invalid inputs with 400 VALIDATION_ERROR', async () => {
      const admin = await createUser({ positions: ['admin'] });
      const agent = await createAuthenticatedAgent(admin);

      // Unsupported fields
      const res1 = await agent
        .post('/api/admin/users/verified')
        .send({ name: 'Dave', email: 'dave@airost.com', position: 'member', extra: 'bad' });
      expect(res1.status).toBe(400);
      expect(res1.body.error.code).toBe('VALIDATION_ERROR');

      // Invalid email
      const res2 = await agent
        .post('/api/admin/users/verified')
        .send({ name: 'Dave', email: 'invalid-email', position: 'member' });
      expect(res2.status).toBe(400);
      expect(res2.body.error.code).toBe('VALIDATION_ERROR');

      // Missing position
      const res3 = await agent
        .post('/api/admin/users/verified')
        .send({ name: 'Dave', email: 'dave@airost.com' });
      expect(res3.status).toBe(400);
      expect(res3.body.error.code).toBe('VALIDATION_ERROR');

      // Name exceeding 100 chars
      const res4 = await agent
        .post('/api/admin/users/verified')
        .send({ name: 'a'.repeat(101), email: 'dave@airost.com', position: 'member' });
      expect(res4.status).toBe(400);
      expect(res4.body.error.code).toBe('VALIDATION_ERROR');

      // Unassignable position
      const res5 = await agent
        .post('/api/admin/users/verified')
        .send({ name: 'Dave', email: 'dave@airost.com', position: 'developer' });
      expect(res5.status).toBe(400);
      expect(res5.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('accepts max name length boundary (100 chars) with valid platform role', async () => {
      const admin = await createUser({ positions: ['admin'] });
      const agent = await createAuthenticatedAgent(admin);

      const boundaryPayload = {
        name: 'n'.repeat(100),
        email: 'boundary.user@airost.com',
        position: 'ADMIN',
      };

      const res = await agent.post('/api/admin/users/verified').send(boundaryPayload);
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      const created = await User.findOne({ email: 'boundary.user@airost.com' });
      expect(created.name).toHaveLength(100);
      expect(created.positions).toEqual(['admin']);
    });

    test('canonical endpoint creates a new user and returns 201 with envelope', async () => {
      const admin = await createUser({ positions: ['admin'] });
      const agent = await createAuthenticatedAgent(admin);

      const payload = {
        name: 'New Member',
        email: 'newmember@airost.com',
        position: 'member',
      };

      const res = await agent.post('/api/admin/users/verified').send(payload);
      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        success: true,
        data: { createStatus: 'success' },
      });

      const created = await User.findOne({ email: 'newmember@airost.com' });
      expect(created).not.toBeNull();
      expect(created.name).toBe('New Member');
      expect(created.positions).toEqual(['member']);
      expect(created.googleId).toBeUndefined();
    });

    test('legacy endpoint creates a new user and returns 201 raw data', async () => {
      const admin = await createUser({ positions: ['admin'] });
      const agent = await createAuthenticatedAgent(admin);

      const payload = {
        name: 'Legacy Member',
        email: 'legacymember@airost.com',
        position: 'admin',
      };

      const res = await agent.post('/admin/users/verified').send(payload);
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ createStatus: 'success' });

      const created = await User.findOne({ email: 'legacymember@airost.com' });
      expect(created).not.toBeNull();
      expect(created.name).toBe('Legacy Member');
      expect(created.positions).toEqual(['admin']);
    });

    test('normalizes uppercase emails and trimmed strings and updates existing user (200)', async () => {
      const admin = await createUser({ positions: ['admin'] });
      await createUser({
        name: 'Existing Member',
        email: 'existing@airost.com',
        positions: ['member'],
      });
      const agent = await createAuthenticatedAgent(admin);

      // Add 'admin' position via canonical endpoint with uppercase email and whitespace
      const res1 = await agent.post('/api/admin/users/verified').send({
        name: '  Existing Member  ',
        email: '  EXISTING@AIROST.COM  ',
        position: '  Admin  ',
      });
      expect(res1.status).toBe(200);
      expect(res1.body).toEqual({
        success: true,
        data: { createStatus: 'success' },
      });

      let updated = await User.findOne({ email: 'existing@airost.com' });
      expect(updated.positions).toContain('member');
      expect(updated.positions).toContain('admin');

      // Add 'admin' again via legacy endpoint -> $addToSet prevents duplicate
      const res2 = await agent.post('/admin/users/verified').send({
        name: 'Existing Member',
        email: 'EXISTING@AIROST.COM',
        position: 'admin',
      });
      expect(res2.status).toBe(200);
      expect(res2.body).toEqual({ createStatus: 'success' });

      updated = await User.findOne({ email: 'existing@airost.com' });
      expect(updated.positions.filter((p) => p === 'admin')).toHaveLength(1);
    });
  });
});
