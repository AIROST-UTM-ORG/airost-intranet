// Keep OAuth2, request serialization and HTTP error handling real. Cut off disk
// configuration and network access before loading the Calendar module.
jest.mock('dotenv', () => ({ config: jest.fn() }));
jest.mock('node-fetch', () => jest.fn());

const fetch = require('node-fetch');
const { Response } = jest.requireActual('node-fetch');
const { validateEnv } = require('../../src/config/env');
const {
  getEvents, insertEvent, removeEvent, patchEventAttendees,
} = require('../../src/features/events/event.repository');

const config = {
  CALENDAR_ID: 'sandbox@example.invalid',
  CALENDAR_CLIENT_ID: 'calendar-client',
  CALENDAR_CLIENT_SECRET: 'calendar-secret',
  CALENDAR_REFRESH_TOKEN: 'sandbox-refresh',
};
const attendees = [{ email: 'member@example.invalid' }];
const originalEnv = process.env;
const reply = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json' },
});
const authorize = () => fetch.mockResolvedValueOnce(reply(200, {
  access_token: 'sandbox-access', token_type: 'Bearer', expires_in: 3600,
}));

beforeEach(() => {
  process.env = {
    ...originalEnv, ...config,
    GOOGLE_CLIENT_ID: 'login-client', GOOGLE_CLIENT_SECRET: 'login-secret',
    CREDENTIALS: 'invalid legacy JSON',
  };
  fetch.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  process.env = originalEnv;
  jest.restoreAllMocks();
});

test.each([['replace', attendees], ['clear', []]])('refreshes OAuth2 to %s attendees', async (_, list) => {
  authorize();
  fetch.mockResolvedValueOnce(reply(200, {}));
  expect(await patchEventAttendees('event123', list)).toBe(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  const [[tokenUrl, token], [url, patch]] = fetch.mock.calls;
  expect(String(tokenUrl)).toBe('https://oauth2.googleapis.com/token');
  expect(token.method).toBe('POST');
  expect(Object.fromEntries(new URLSearchParams(token.body))).toEqual({
    grant_type: 'refresh_token',
    client_id: config.CALENDAR_CLIENT_ID,
    client_secret: config.CALENDAR_CLIENT_SECRET,
    refresh_token: config.CALENDAR_REFRESH_TOKEN,
  });
  expect(decodeURIComponent(new URL(url).pathname)).toBe('/calendar/v3/calendars/sandbox@example.invalid/events/event123');
  expect(patch.method).toBe('PATCH');
  expect(patch.headers.Authorization).toBe('Bearer sandbox-access');
  expect(JSON.parse(patch.body)).toEqual({ attendees: list });
});

test.each([...Object.keys(config).flatMap(key => [[key, undefined], [key, '  ']]), ['CALENDAR_ID', 'none']])(
  'disabled %s (%s) permits startup and prevents all traffic', async (key, value) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    expect(validateEnv({ ...process.env, NODE_ENV: 'production', PASSPORT_SECRET: 'test', MONGO_URI: 'test' })).toEqual([]);
    await expect(getEvents()).rejects.toThrow('Failed to fetch Google Calendar events');
    expect(await insertEvent({})).toBe(0);
    expect(await removeEvent('event123')).toBe(0);
    expect(await patchEventAttendees('event123', attendees)).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  }
);

test('revoked refresh token stops before PATCH and keeps provider details private', async () => {
  fetch.mockImplementation(() => Promise.resolve(reply(400, {
    error: 'invalid_grant', error_description: config.CALENDAR_REFRESH_TOKEN,
  })));
  expect(await patchEventAttendees('event123', attendees)).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(console.error.mock.calls)).not.toContain(config.CALENDAR_REFRESH_TOKEN);
});

test('denied Calendar permission returns failure', async () => {
  authorize();
  fetch.mockResolvedValueOnce(reply(403, { error: { message: 'Forbidden' } }));
  expect(await patchEventAttendees('event123', attendees)).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('missing event or non-array attendees cannot clear registrations', async () => {
  expect(await patchEventAttendees('', attendees)).toBe(0);
  expect(await patchEventAttendees('  ', attendees)).toBe(0);
  expect(await patchEventAttendees(123, attendees)).toBe(0);
  expect(await patchEventAttendees('event123', null)).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
});

test('list preserves filters and items while pinning the configured Calendar and account', async () => {
  authorize();
  const items = [{ id: 'event123' }];
  fetch.mockResolvedValueOnce(reply(200, { items }));
  expect(await getEvents({ maxResults: 3, calendarId: 'other', auth: 'other' })).toEqual(items);
  const [url, options] = fetch.mock.calls[1];
  expect(decodeURIComponent(new URL(url).pathname)).toContain(config.CALENDAR_ID);
  expect(new URL(url).searchParams.get('maxResults')).toBe('3');
  expect(options.headers.Authorization).toBe('Bearer sandbox-access');
});

test('insert and empty delete responses retain numeric success contracts', async () => {
  authorize();
  fetch.mockResolvedValueOnce(reply(201, { id: 'event123' }));
  expect(await insertEvent({ summary: 'Meeting' })).toBe(1);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ summary: 'Meeting' });
  authorize();
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect(await removeEvent('event123')).toBe(1);
  expect(fetch.mock.calls[3][1].method).toBe('DELETE');
});
