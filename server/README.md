# Airost Intranet Server

Express + Mongoose backend organized into modular vertical feature slices under `server/src/features/`.

## Architecture Overview

Backend contributor and AI coding rules are documented in
[AGENTS.md](../AGENTS.md).

```
server/
├── app.js                     # Compatibility export for src/app.js
├── server.js                  # Compatibility entry point for src/server.js
├── passport.js                # Google OAuth 2.0 strategy and session serialization
├── src/
│   ├── app.js                 # Express app factory and middleware
│   ├── server.js              # Connects to MongoDB and starts the HTTP server
│   ├── config/                # Environment validation, CORS, MongoDB connection, Google Calendar client
│   ├── middleware/            # Shared authenticate, authorize, validate, notFound, errorHandler
│   ├── routes/
│   │   └── index.js           # Central router mounting canonical (/api/*) and alias paths
│   ├── shared/
│   │   ├── constants/         # httpStatus, roles (PLATFORM_ROLES)
│   │   ├── errors/            # AppError
│   │   └── utils/             # apiResponse, asyncHandler, dateUtils, validators
│   └── features/              # Self-contained vertical feature slices
│       ├── auth/              # Google OAuth, session login/logout
│       ├── documentation/     # Documentation spaces, documents, search, access control
│       ├── events/            # Google Calendar integration
│       ├── members/           # User directory, profiles, admin verified-user management
│       └── projects/          # Projects, Kanban boards, tasks, task history
└── tests/                     # Unit, integration, migration, and architecture boundary tests
```

### Architectural Rules

1. **Vertical Slice Boundaries:** Cross-feature imports must target a feature's public `index.js` or `server/src/shared/`—never private internal files of another feature.
2. **Modularity:** Controllers, services, and route files under `server/src/` must remain under 400 lines.
3. **Error Handling & Roles:** Operational errors use `AppError` (handled by `globalErrorHandler`); platform role checks use `PLATFORM_ROLES` constants.
4. **Validation & Auth:** Route inputs are validated via `validate(...)` middleware, and protected endpoints enforce `authenticate` / `authorize` server-side.

Enforced automatically by `tests/unit/architecture.test.js`.

## Development Setup

```bash
cd server
npm install
cp .env.example .env   # configure MONGODB_URI, PASSPORT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
npm run dev            # starts nodemon on port 4000 (NODE_ENV=development)
```

For production:

```bash
cd server
npm start              # starts node server.js
# Or run the Docker entry point directly
node src/server.js
```

## Session lifetime

Express stores sessions in MongoDB. Each request with a valid session renews both the browser cookie and the MongoDB expiry for seven days. After seven days of inactivity, the session no longer authenticates, even if MongoDB has yet to remove the expired record.

## Running Tests

All tests run against an in-memory MongoDB instance (`mongodb-memory-server`) and never connect to remote databases.

```bash
# Run full test suite (unit, integration, migration, architecture guardrails)
cd server
npm test

# Run unit & architecture tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Run a specific integration test file
npm run test:integration -- projects.test.js
```
