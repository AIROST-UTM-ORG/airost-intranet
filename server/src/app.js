const express = require('express');
const passport = require('passport');
const cors = require('cors');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');

require('./config/env');
require('../passport');

const { corsOptions } = require('./config/cors');
const routes = require('./routes');
const { globalErrorHandler } = require('./middleware/errorHandler');
const { notFoundHandler } = require('./middleware/notFound');

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const createSessionStore = () => {
  const { connection } = mongoose;
  // The server creates the app before it starts the database connection.
  const clientPromise = connection.readyState === 1
    ? Promise.resolve(connection.getClient())
    : new Promise((resolve) => {
        connection.once('connected', () => resolve(connection.getClient()));
      });

  return MongoStore.create({
    clientPromise,
    ttl: SESSION_TTL_SECONDS,
    autoRemove: 'native',
  });
};

const createApp = ({ sessionStore } = {}) => {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(cors(corsOptions));

  const isProduction = process.env.NODE_ENV === 'production';
  app.use(
    session({
      secret: process.env.PASSPORT_SECRET || 'airost-intranet-test-secret',
      store: sessionStore || createSessionStore(),
      rolling: true,
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: SESSION_TTL_SECONDS * 1000,
        httpOnly: true,
        secure: isProduction && process.env.COOKIE_SECURE !== 'false',
        sameSite: isProduction ? 'none' : 'lax',
      },
      proxy: isProduction,
    })
  );

  app.use(passport.initialize());
  app.use(passport.session());
  app.use(routes);
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
};

module.exports = { createApp };