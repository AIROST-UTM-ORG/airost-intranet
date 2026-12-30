# Backend Design Rules

These rules apply to code under `server/`. The active backend is a CommonJS
Express application organized as vertical feature slices in `server/src/`.
Follow the existing implementation and API contracts; do not treat archived
paths in older documents as active code.

## Current Architecture

- `server.js` is the process entry point: it connects to MongoDB and starts the
  HTTP listener.
- `app.js` creates the Express application and configures middleware, sessions,
  Passport, routes, not-found handling, and global error handling. Keep it
  usable as an app factory for tests.
- `src/config/` owns environment validation and external integrations/config
  such as database, CORS, and Google Calendar.
- `src/middleware/` contains cross-cutting Express middleware.
- `src/shared/` contains reusable constants, errors, and utilities.
- `src/features/<feature>/` owns domain-specific routes, controllers, services,
  repositories, models, and validation.
- `src/routes/index.js` composes feature routers under canonical `/api/...`
  paths and maintains existing legacy aliases.

Put new backend application code under `server/src/`, in the owning feature
slice. Do not add a parallel implementation under old top-level `routes/`,
`services/`, `models/`, or `controller/` paths.

## Layer Responsibilities

Use the existing layers where they fit; keep each layer focused:

1. **Routes** declare HTTP methods and paths, and compose authentication,
   authorization, validation, and controller middleware. Keep routes thin.
2. **Middleware** handles reusable request concerns such as identity checks,
   role checks, validation dispatch, and error normalization.
3. **Controllers** translate HTTP requests into service calls and service
   results into HTTP responses. They should not contain database queries or
   domain workflows.
4. **Services** implement domain behavior, authorization decisions that depend
   on domain data, and orchestration across repositories or integrations.
5. **Repositories** encapsulate Mongoose queries and persistence details.
   Controllers and unrelated features must not reach into another feature's
   models or repositories.
6. **Models** define persistence schemas and model-level constraints; do not
   use them as a substitute for request validation or authorization.
7. **Validation modules** validate and normalize untrusted route, query, and
   body input before it reaches business logic.

Not every feature currently has every layer. Do not add empty or redundant
layers solely to match a template.

## Feature Boundaries

- Keep feature-private imports inside the same feature.
- A feature importing another feature must use that feature's public
  `index.js` interface. If the needed functionality is not exported, add a
  deliberate public export rather than importing a private controller, service,
  repository, or model.
- Cross-cutting code belongs in `src/shared/` only when it is genuinely shared
  across features. Do not move feature-specific policy or behavior there.
- The route composition root may import feature routers to mount them.
- Keep controllers, services, and route files under 400 lines. Split by
  responsibility when approaching this limit.
- `tests/unit/architecture.test.js` enforces cross-feature import boundaries
  and the 400-line limit. Run it when changing feature structure.

## Request, Validation, and Response Flow

For a typical endpoint, follow:

`route -> authentication/authorization -> validate(...) -> controller -> service -> repository`

- Protect every endpoint that requires a signed-in user on the server. Use
  `authenticate` (also exported as `requireAuth`) from
  `src/middleware/authenticate.js`.
- Use `requireRole(...)` or `requireAdmin` from
  `src/middleware/authorize.js` for platform-role gates. Use
  `PLATFORM_ROLES` constants rather than role string literals.
- Enforce project membership, document access, ownership, and other
  resource-level permissions in the relevant service/domain policy as well as
  route-level authentication. A hidden UI control is not authorization.
- Attach `validate(validator)` to routes for untrusted input. Validators receive
  the Express request and should return normalized data (or
  `{ sanitizedData }`); `validate` exposes it as `req.sanitizedData`. Services
  and controllers should consume this validated value rather than trusting
  arbitrary `req.body` fields.
- Allowlist writable fields and validate IDs, types, ranges, and URL formats.
  Do not accept client-supplied identity or role values when those must come
  from the authenticated user.
- Wrap asynchronous controller handlers with
  `src/shared/utils/asyncHandler.js` so rejected promises reach Express error
  middleware. The documentation feature has its own response-compatibility
  wrapper; preserve that established pattern when changing those handlers.
- Use `sendSuccess` and `sendError` from `src/shared/utils/apiResponse.js` for
  the standard response envelope. Keep status codes and response payloads
  consistent with the endpoint's existing contract.
- Preserve existing legacy response formats and route aliases unless an issue
  explicitly requests a breaking change. In particular, auth, member, project,
  and documentation handlers include compatibility behavior for legacy paths.

## Errors

- Represent expected operational failures with
  `new AppError(status, code, message, details)` from
  `src/shared/errors/AppError.js`. Use HTTP status constants from
  `src/shared/constants/httpStatus.js` and stable, uppercase error codes.
- Throw errors from services/validators or pass them to `next`; let
  `src/middleware/errorHandler.js` produce the standard error response.
- Do not swallow errors, return a success-shaped fallback, or expose internal
  exception details to clients. The global handler logs server errors and
  hides unexpected internal messages.
- The global handler already maps common Mongoose validation, cast, and
  duplicate-key errors. Do not duplicate this mapping in individual
  controllers.

## Persistence and Domain Invariants

- MongoDB/Mongoose is the current backend persistence layer. Do not introduce a
  second data layer or begin a module migration without an assigned issue and
  team approval. Keep database access behind the owning feature's repository
  where that layer exists.
- Use Mongoose sessions/transactions where an operation must update related
  records atomically; ensure sessions are ended in `finally`.
- Task mutations must go through the task service/history service so creation,
  edits, and deletion are recorded in task history. Do not write task changes
  directly through a controller or repository while bypassing history.
- Respect the domain and data contracts in the root `AGENTS.md` and
  `docs/architecture/` before changing roles, project membership, events, or
  documentation permissions and models.
- Keep secrets in environment variables. Do not log credentials, tokens, or
  private user data.

## Tests and Changes

- Add or update focused tests for behavior changes, especially authorization
  denial cases and API compatibility.
- Server tests use an in-memory MongoDB instance; do not point them at a
  production or shared database.
- Run backend tests from `server/` with `npm test`; use
  `npm run test:unit` or `npm run test:integration` when appropriate.
- Do not modify lockfiles by hand, add dependencies without need, or reformat
  unrelated files.

## Compatibility Note

Some older API documentation still describes pre-refactor backend paths such
as `server/services/`. The active implementation is under `server/src/`; when
documentation and code differ, verify the live route and feature implementation
and flag the discrepancy rather than copying the obsolete path into new code.
