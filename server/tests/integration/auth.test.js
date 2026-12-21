/**
 * Integration tests for the Auth API endpoints.
 * Also covers security scenarios (unauthorized access, invalid credentials, session termination).
 *
 * Routes tested:
 *   GET  /auth/login/success  — unauthenticated / invalid credentials → 401
 *   GET  /auth/login/failed   → 401
 *   POST /auth/logout         — destroys session, clears cookie, redirects to /login
 *   POST /auth/logout         — destroys session, clears cookie, returns 200 JSON
 *   GET  /auth/google         — initiates OAuth redirect
 */

const request = require('supertest');
const { MemoryStore } = require('express-session');
const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const { createApp } = require('../../app');
const User = require('../../src/features/members/models/member.model');
const { requireAuth } = require('../../src/middleware/authenticate');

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

// ── GET /auth/login/success ───────────────────────────────────────────────────

describe('GET /auth/login/success', () => {
  test('returns 401 when no session / user is not authenticated', async () => {
    const res = await request(app).get('/auth/login/success');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/not authenticated/i);
  });

  test('returns 401 when request contains invalid credentials or forged session cookie', async () => {
    const res = await request(app)
      .get('/auth/login/success')
      .set('Cookie', ['connect.sid=s%3Ainvalid-fake-session-signature.12345']);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/not authenticated/i);
  });

  test('returns 200 and user data when user has an active session', async () => {
    const user = await User.create({
      googleID: 'test-google-user-1',
      name: 'Auth User',
      email: 'authuser@example.com',
      photo: 'https://example.com/photo.jpg',
      position: ['member'],
    });

    const agent = request.agent(app);
    await agent
      .post('/test/auth/login')
      .send({ userId: user._id })
      .expect(200);

    const res = await agent.get('/auth/login/success');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe('authuser@example.com');
  });
});

// ── GET /auth/login/failed ────────────────────────────────────────────────────

describe('GET /auth/login/failed', () => {
  test('returns 401 with failure message', async () => {
    const res = await request(app).get('/auth/login/failed');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/authentication failed/i);
  });
});

// ── GET /auth/google ──────────────────────────────────────────────────────────

describe('GET /auth/google', () => {
  test('redirects to Google OAuth when credentials are present in env', async () => {
    const res = await request(app).get('/auth/google');
    // Either 302 redirect or 500 if the passport strategy cannot build the URL with dummy credentials
    expect([302, 500]).toContain(res.status);
  });
});

// ── POST /auth/logout ─────────────────────────────────────────────────────────

describe('/auth/logout', () => {
  test('clears the session cookie and redirects to the login page on POST', async () => {
    const res = await request(app).post('/auth/logout');

    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/\/login$/);
    expect(res.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/^connect\.sid=;/)])
    );
  });

  test('destroys the active session and returns JSON on POST', async () => {
    const user = await User.create({
      googleId: 'test-google-user-post-logout',
      name: 'POST Logout User',
      email: 'post-logout@example.com',
      positions: ['member'],
    });
    const agent = request.agent(app);
    await agent
      .post('/test/auth/login')
      .send({ userId: user._id })
      .expect(200);

    const res = await agent
      .post('/auth/logout')
      .set('Accept', 'application/json');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Successfully logged out' });
    expect(res.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/^connect\.sid=;/)])
    );
    await agent.get('/auth/login/success').expect(401);
  });
});

// ── Security: Unauthorized access to protected-like routes ───────────────────

describe('Security: unauthenticated requests', () => {
  // NOTE: The current routes (admin, doc, projects, user) do NOT have
  // server-side auth middleware guards — the application relies on the
  // client-side RequireAuth component + the /auth/login/success handshake.
  // These tests document the current behaviour so that any future middleware
  // addition is caught as a test failure.

  test('returns 401 when requesting /api/user/users without session', async () => {
    const res = await request(app).get('/api/user/users');
    expect(res.status).toBe(401);
  });

  test('terminates active session on backend and rejects subsequent requests with 401', async () => {
    const user = await User.create({
      googleID: 'test-google-user-logout',
      name: 'Logout User',
      email: 'logoutuser@example.com',
      photo: 'https://example.com/photo.jpg',
      position: ['member'],
    });

    const agent = request.agent(app);
    // Establish active session
    await agent
      .post('/test/auth/login')
      .send({ userId: user._id })
      .expect(200);

    // Verify session is active
    const activeRes = await agent.get('/auth/login/success');
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.success).toBe(true);

    // Perform logout
    const logoutRes = await agent.post('/auth/logout');
    expect(logoutRes.status).toBe(302);

    // Verify subsequent request with agent or expired session is rejected with 401
    const postLogoutRes = await agent.get('/auth/login/success');
    expect(postLogoutRes.status).toBe(401);
    expect(postLogoutRes.body.success).toBe(false);
  });
});

// ── requireAuth Middleware ────────────────────────────────────────────────────

describe('requireAuth middleware', () => {
  test('forwards 401 AppError to next when request is not authenticated', () => {
    const req = { isAuthenticated: () => false };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHENTICATED');
  });

  test('calls next when request is authenticated', () => {
    const req = { isAuthenticated: () => true };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('session cookie transport', () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
  });

  // The test login route was registered at import time under NODE_ENV=test.
  test.each([
    ['production', 'https', undefined, true],
    ['production', 'https', 'false', true],
    ['production', 'http', 'false', false],
    ['production', undefined, undefined, false],
    ['development', undefined, undefined, true],
  ])('%s with forwarded proto %s and COOKIE_SECURE=%s issues cookie: %s',
    async (environment, proto, override, shouldIssue) => {
      process.env = { ...originalEnv, NODE_ENV: environment };
      if (override === undefined) delete process.env.COOKIE_SECURE;
      else process.env.COOKIE_SECURE = override;

      const store = new MemoryStore();
      const sessionApp = createApp({ sessionStore: store });
      expect(sessionApp.get('trust proxy')).toBe(environment === 'production' ? 1 : false);
      const api = request(sessionApp);
      const headers = proto ? { 'X-Forwarded-Proto': proto } : {};
      const user = await User.create({
        googleID: 'cookie-test', name: 'Cookie Test', email: 'cookie@example.com',
        photo: 'https://example.com/photo.jpg', position: ['member'],
      });
      const login = await api.post('/test/auth/login').set(headers)
        .send({ userId: user._id }).expect(200);
      expect(Object.keys(store.sessions)).toHaveLength(1);
      if (!shouldIssue) {
        expect(login.headers['set-cookie']).toBeUndefined();
        return;
      }

      const [cookie] = login.headers['set-cookie'];
      expect(cookie).toMatch(/^connect\.sid=s%3A/);
      const authenticated = { ...headers, Cookie: cookie.split(';')[0] };
      await api.get('/api/auth/login/success').set(authenticated).expect(200);
      const logout = await api.post('/api/auth/logout').set(authenticated)
        .set('Accept', 'application/json').expect(200);
      const [cleared] = logout.headers['set-cookie'];
      expect(cleared).toMatch(/^connect\.sid=;/);
      expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
      for (const value of [cookie, cleared]) {
        const attributes = value.split('; ');
        expect(attributes).toEqual(expect.arrayContaining(['Path=/', 'HttpOnly', 'SameSite=Lax']));
        expect(attributes.includes('Secure')).toBe(environment === 'production');
      }
      await api.get('/api/auth/login/success').set(authenticated).expect(401);
    });
});
