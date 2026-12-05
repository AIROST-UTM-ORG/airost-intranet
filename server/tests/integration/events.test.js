/**
 * Integration tests for Google Calendar event endpoints (/calendar alias).
 *
 * Routes tested:
 *   GET    /calendar/upcoming-events
 *   POST   /calendar/add
 *   DELETE /calendar/:id
 */

jest.mock('../../src/config/googleCalendar', () => ({
  getEvents: jest.fn(),
  insertEvent: jest.fn(),
  removeEvent: jest.fn(),
}));

const request = require('supertest');
const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const { createApp } = require('../../app');
const { getEvents, insertEvent, removeEvent } = require('../../src/config/googleCalendar');
const User = require('../../src/features/members/models/member.model');

let app;

beforeAll(async () => {
  await connect();
  app = createApp();
});

afterEach(async () => {
  jest.clearAllMocks();
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

const createAuthenticatedAgent = async () => {
  const user = await User.create({
    googleId: 'calendar-test-google-id',
    name: 'Calendar Test User',
    email: 'calendar-test@example.com',
    featuredProjectIds: [],
  });
  const agent = request.agent(app);
  await agent.post('/test/auth/login').send({ userId: user.id || user._id }).expect(200);
  return agent;
};

describe('GET /calendar/upcoming-events', () => {
  test('returns 200 and events list on success', async () => {
    const mockEvents = [
      { id: 'event-1', summary: 'Meeting 1' },
      { id: 'event-2', summary: 'Meeting 2' },
    ];
    getEvents.mockResolvedValueOnce(mockEvents);

    const res = await request(app).get('/calendar/upcoming-events');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: mockEvents });
    expect(getEvents).toHaveBeenCalledTimes(1);
  });

  test('returns 502 UPSTREAM_ERROR when getEvents rejects with error', async () => {
    getEvents.mockRejectedValueOnce(new Error('Google API failure'));

    const res = await request(app).get('/calendar/upcoming-events');
    expect(res.status).toBe(502);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'UPSTREAM_ERROR', message: 'Google API failure' },
    });
  });
});

describe('POST /calendar/add', () => {
  test('returns 401 when unauthenticated', async () => {
    const res = await request(app).post('/calendar/add').send({
      summary: 'New Event',
      start: '2026-10-15T10:00:00Z',
      end: '2026-10-15T11:00:00Z',
    });
    expect(res.status).toBe(401);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  test('returns 201 and result when event is inserted successfully', async () => {
    const agent = await createAuthenticatedAgent();
    const createdEvent = { id: 'evt-new', summary: 'New Event' };
    insertEvent.mockResolvedValueOnce(createdEvent);

    const eventPayload = {
      summary: 'New Event',
      start: '2026-10-15T10:00:00Z',
      end: '2026-10-15T11:00:00Z',
    };

    const res = await agent.post('/calendar/add').send(eventPayload);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, data: createdEvent });
    expect(insertEvent).toHaveBeenCalledTimes(1);
  });

  test('returns 500 when insertEvent rejects', async () => {
    const agent = await createAuthenticatedAgent();
    insertEvent.mockRejectedValueOnce(new Error('Insert error'));

    const res = await agent.post('/calendar/add').send({
      summary: 'New Event',
      start: '2026-10-15T10:00:00Z',
      end: '2026-10-15T11:00:00Z',
    });
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

describe('DELETE /calendar/:id', () => {
  test('returns 401 when unauthenticated', async () => {
    const res = await request(app).delete('/calendar/evt-123');
    expect(res.status).toBe(401);
    expect(removeEvent).not.toHaveBeenCalled();
  });

  test('returns 200 and result when event is deleted', async () => {
    const agent = await createAuthenticatedAgent();
    removeEvent.mockResolvedValueOnce(1);

    const res = await agent.delete('/calendar/evt-123');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: 1 });
    expect(removeEvent).toHaveBeenCalledWith('evt-123');
  });

  test('returns 500 when removeEvent rejects', async () => {
    const agent = await createAuthenticatedAgent();
    removeEvent.mockRejectedValueOnce(new Error('Delete error'));

    const res = await agent.delete('/calendar/evt-123');
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});
