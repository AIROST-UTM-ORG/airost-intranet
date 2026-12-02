const request = require('supertest');
const { connect, clearDatabase, closeDatabase } = require('../../setup/mongoSetup');
const { createApp } = require('../../../app');
const User = require('../../../src/features/members/models/member.model');
const Project = require('../../../src/features/projects/models/project.model');
const DocumentationSpace = require('../../../src/features/documentation/models/documentationSpace.model');
const Document = require('../../../src/features/documentation/models/document.model');

jest.mock('../../../src/config/googleCalendar', () => ({
  getEvents: jest.fn(),
  insertEvent: jest.fn(),
  removeEvent: jest.fn(),
}));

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

const createUser = (name, { position = 'member' } = {}) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return User.create({
    googleId: `documentation-migration-${slug}`,
    name,
    email: `${slug}@example.com`,
    positions: [position],
    featuredProjectIds: [],
  });
};

const createAuthenticatedAgent = async (user) => {
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user.id }).expect(200);
  return agent;
};

const createSpace = (agent, overrides = {}) =>
  agent.post('/api/airost/doc/spaces').send({
    title: 'Architecture Handbook',
    description: 'Documentation migration test space',
    accessType: 'all',
    updateType: 'all',
    ...overrides,
  });

describe('documentation feature migration integration', () => {
  test('requires an authenticated session on the canonical spaces endpoint', async () => {
    const response = await request(app).get('/api/airost/doc/spaces').expect(401);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required',
      },
    });
  });

  test('returns complete space metadata when listing spaces', async () => {
    const admin = await createUser('Space List Admin', { position: 'admin' });
    const agent = await createAuthenticatedAgent(admin);
    const project = await Project.create({
      projectId: 909,
      title: 'Documentation Project',
      description: 'Project for documentation metadata test',
      lead: admin.name,
    });
    const createdSpace = await createSpace(agent, { projectId: project.id }).expect(201);

    const response = await agent.get('/api/airost/doc/spaces').expect(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      _id: createdSpace.body.data._id,
      title: 'Architecture Handbook',
      description: 'Documentation migration test space',
      projectId: { _id: project.id, title: project.title },
      createdBy: admin.id,
      accessType: 'all',
      updateType: 'all',
      accessMembers: [],
      updateMembers: [],
      canUpdate: true,
      canManage: true,
      isManager: true,
      documentCount: 0,
      activeDocumentCount: 0,
      myAccess: 'update',
    });
    expect(response.body.data[0].createdAt).toEqual(expect.any(String));
    expect(response.body.data[0].updatedAt).toEqual(expect.any(String));
  });

  test('creates link-only spaces and documents, searches them, and retains legacy API aliases', async () => {
    const admin = await createUser('Documentation Admin', { position: 'admin' });
    const agent = await createAuthenticatedAgent(admin);

    const spaceResponse = await createSpace(agent).expect(201);
    expect(spaceResponse.body.success).toBe(true);
    const space = spaceResponse.body.data;
    expect(space.title).toBe('Architecture Handbook');
    expect(space).not.toHaveProperty('content');

    const documentResponse = await agent
      .post(`/api/airost/doc/spaces/${space._id}/documents`)
      .send({
        title: 'Architecture Decision Record',
        url: 'https://docs.google.com/document/d/example/edit',
        area: 'design',
        provider: 'external_url',
      })
      .expect(201);

    expect(documentResponse.body.success).toBe(true);
    expect(documentResponse.body.data).toMatchObject({
      title: 'Architecture Decision Record',
      url: 'https://docs.google.com/document/d/example/edit',
      provider: 'google_doc',
      area: 'design',
      archived: false,
    });
    expect(documentResponse.body.data).not.toHaveProperty('content');

    const listResponse = await agent
      .get(`/api/airost/doc/spaces/${space._id}/documents`)
      .expect(200);
    expect(listResponse.body.data).toHaveLength(1);
    expect(listResponse.body.data[0]._id).toBe(documentResponse.body.data._id);

    const searchResponse = await agent
      .get('/api/airost/doc/search')
      .query({ q: 'Architecture' })
      .expect(200);
    expect(searchResponse.body.data.documents).toMatchObject([
      {
        title: 'Architecture Decision Record',
        provider: 'google_doc',
        space: { _id: space._id, title: 'Architecture Handbook' },
      },
    ]);

    const alternateAliasResponse = await agent.get('/airost/doc/spaces').expect(200);
    expect(Array.isArray(alternateAliasResponse.body)).toBe(true);
    expect(alternateAliasResponse.body.map(({ _id }) => _id)).toContain(space._id);
  });

  test('preserves Documentation Spaces routes and response shape under the /doc alias', async () => {
    const admin = await createUser('Documentation Alias Admin', { position: 'admin' });
    const agent = await createAuthenticatedAgent(admin);

    const createResponse = await agent
      .post('/doc/spaces')
      .send({
        title: 'Legacy Alias Handbook',
        description: 'Testing the legacy documentation alias',
      })
      .expect(201);

    expect(createResponse.body).not.toHaveProperty('success');

    const spaceId = createResponse.body._id;
    const listResponse = await agent.get('/doc/spaces').expect(200);

    expect(Array.isArray(listResponse.body)).toBe(true);
    expect(listResponse.body.map(({ _id }) => _id)).toContain(spaceId);
  });

  test('preserves space-level view access while denying document writes and admin access to members', async () => {
    const admin = await createUser('Space Admin', { position: 'admin' });
    const member = await createUser('Space Member');
    const adminAgent = await createAuthenticatedAgent(admin);
    const memberAgent = await createAuthenticatedAgent(member);

    const spaceResponse = await createSpace(adminAgent, {
      updateType: 'selected',
      updateMembers: [],
    }).expect(201);
    const spaceId = spaceResponse.body.data._id;

    const visibleSpaces = await memberAgent.get('/api/airost/doc/spaces').expect(200);
    expect(visibleSpaces.body.data.map(({ _id }) => _id)).toContain(spaceId);

    const writeResponse = await memberAgent
      .post(`/api/airost/doc/spaces/${spaceId}/documents`)
      .send({ title: 'Unauthorized', url: 'https://example.com/unauthorized' })
      .expect(403);
    expect(writeResponse.body.error.code).toBe('FORBIDDEN');

    const adminResponse = await memberAgent.get('/api/airost/doc/admin/spaces').expect(403);
    expect(adminResponse.body.error.code).toBe('FORBIDDEN');
  });

  test('returns field validation details for invalid space and document payloads', async () => {
    const admin = await createUser('Validation Admin', { position: 'admin' });
    const agent = await createAuthenticatedAgent(admin);

    const invalidSpace = await createSpace(agent, {
      projectId: 'not-an-object-id',
    }).expect(400);
    expect(invalidSpace.body.error.code).toBe('INVALID_ID');
    expect(invalidSpace.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'projectId' })])
    );

    const spaceResponse = await createSpace(agent).expect(201);
    const invalidDocument = await agent
      .post(`/api/airost/doc/spaces/${spaceResponse.body.data._id}/documents`)
      .send({ title: 'Insecure link', url: 'http://example.com/handbook' })
      .expect(400);
    expect(invalidDocument.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidDocument.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'url' })])
    );
  });

  test('returns not found for removed blog endpoints without creating modern documentation records', async () => {
    const legacyRoutes = [
      ['GET', '/doc'],
      ['GET', '/doc/legacy-document-id'],
      ['POST', '/doc'],
      ['PATCH', '/doc/legacy-document-id'],
      ['DELETE', '/doc/legacy-document-id'],
      ['GET', '/airost/doc'],
      ['GET', '/api/airost/doc/legacy-document-id'],
    ];

    for (const [method, path] of legacyRoutes) {
      await request(app)[method.toLowerCase()](path).expect(404);
    }

    expect(await DocumentationSpace.countDocuments()).toBe(0);
    expect(await Document.countDocuments()).toBe(0);
  });
});
