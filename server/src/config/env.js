/**
 * This file is used to validate the environment variables required for the application to run in production.
 */
require('dotenv').config();

const validateEnv = (env = process.env) => {
  if (env.NODE_ENV !== 'production') return [];

  const missing = [];
  if (!(env.MONGODB_URI || env.MONGO_URI)) missing.push('MONGODB_URI (or MONGO_URI)');
  for (const key of ['PASSPORT_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']) {
    if (!env[key]) missing.push(key);
  }
  if (missing.length) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
  return [];
};

validateEnv();

const getCalendarConfig = (env = process.env) => {
  const calendarId = env.CALENDAR_ID?.trim();
  const clientId = env.CALENDAR_CLIENT_ID?.trim();
  const clientSecret = env.CALENDAR_CLIENT_SECRET?.trim();
  const refreshToken = env.CALENDAR_REFRESH_TOKEN?.trim();
  if (!calendarId || calendarId === 'none' || !clientId || !clientSecret || !refreshToken) {
    return null;
  }
  return { calendarId, clientId, clientSecret, refreshToken };
};

module.exports = { validateEnv, getCalendarConfig };
