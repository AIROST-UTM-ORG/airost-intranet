const express = require('express');
const passport = require('passport');
const cors = require('cors');
const session = require('express-session');

require('./config/env');
require('../passport');

const { corsOptions } = require('./config/cors');
const routes = require('./routes');
const { globalErrorHandler } = require('./middleware/errorHandler');
const { notFoundHandler } = require('./middleware/notFound');

const createApp = ({ sessionStore } = {}) => {
  const app = express();

  const isProduction = process.env.NODE_ENV === 'production';
  // Nginx validates Cloudflare and replaces forwarding headers.
  app.set('trust proxy', isProduction ? 1 : false);
  app.use(express.json());
  app.use(cors(corsOptions));

  app.use(
    session({
      secret: process.env.PASSPORT_SECRET || 'airost-intranet-test-secret',
      ...(sessionStore ? { store: sessionStore } : {}),
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
      },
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