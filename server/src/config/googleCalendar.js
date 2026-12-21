const { google } = require('googleapis');
const { getCalendarConfig } = require('./env');

const getCalendar = () => {
  const config = getCalendarConfig();
  if (!config) throw new Error('Google Calendar is not configured');

  const { calendarId, clientId, clientSecret, refreshToken } = config;
  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  const { events } = google.calendar({ version: 'v3' });
  return { events, calendarId, auth };
};

const getEvents = async (options = {}) => {
  try {
    const { events, calendarId, auth } = getCalendar();

    const today = new Date();
    const dateTimeStart = new Date(today);
    dateTimeStart.setDate(today.getDate() - 1);
    const dateTimeEnd = new Date(dateTimeStart);
    dateTimeEnd.setDate(dateTimeStart.getDate() + 28);

    const response = await events.list({
      timeMin: dateTimeStart,
      timeMax: dateTimeEnd,
      singleEvents: true,
      orderBy: 'startTime',
      ...options,
      auth,
      calendarId,
    });

    return response.data.items || [];
  } catch {
    throw new Error('Failed to fetch Google Calendar events');
  }
};

const writeEvent = async (operation, params) => {
  try {
    const { events, calendarId, auth } = getCalendar();
    const { status } = await events[operation]({ auth, calendarId, ...params });
    return status >= 200 && status < 300 ? 1 : 0;
  } catch {
    console.error(`Google Calendar ${operation} failed`);
    return 0;
  }
};

const insertEvent = (event) => writeEvent('insert', { resource: event });

const removeEvent = (eventId) => writeEvent('delete', { eventId });

// Google replaces the entire attendee list, including when clearing it with [].
const patchEventAttendees = async (eventId, attendees) => {
  if (typeof eventId !== 'string' || !eventId.trim() || !Array.isArray(attendees)) return 0;
  return writeEvent('patch', { eventId, requestBody: { attendees } });
};

module.exports = {
  getEvents,
  insertEvent,
  removeEvent,
  patchEventAttendees,
};
