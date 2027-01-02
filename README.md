# AIROST intranet

Internal operations portal for AIROST club members, managing project boards, documentation spaces, authentication, and member profiles.

## Architecture

The system consists of three components:

- **Client:** React single-page application built with Create React App and Tailwind CSS. Runs on port `3000`.
- **Server:** Express REST API with session authentication and Google OAuth 2.0. Runs on port `4000`.
- **Database:** MongoDB instance for member data, projects, and documents. Runs on port `27017`.

Architecture contracts and specifications are located in `docs/architecture/`:

- [Database schema](docs/architecture/database_schema.md) for data models and collections.
- [Frontend design guidelines](docs/architecture/frontend-design.md) for frontend architecture, libraries, and component conventions.
- [UI design system](docs/architecture/ui-design.md) for visual tokens, layout shell, styling, UI states, and accessibility rules.
- [Technology stack](docs/architecture/techstack.md) for frontend, backend, and infrastructure specifications.
- [Feature specifications](docs/architecture/features.md) for feature scope and implementation roadmap.

## Local development

Follow the step-by-step instructions in the developer guide to configure environment variables, run containers, seed mock data, and inspect logs:

- [Developer setup guide](docs/developer-setup.md)

Quick start with Docker Compose:

```bash
docker compose up --build
```

## Contributing and workflow

Refer to the project guidelines before opening pull requests or proposing changes:

- [Contributing guidelines](CONTRIBUTING.md) for branch naming rules, conventional commits, PR formats, and review approval policies.
- [Project context](AGENTS.md) for coding standards, project rules, and architectural expectations.

## Testing

Run test suites from the respective package directories:

### Client tests

```bash
cd client
npm test
```

For non-interactive CI test runs:

```bash
cd client
npm run test:ci
```

### Server tests

```bash
cd server
npm test
```

Server tests run in-band using Jest and in-memory MongoDB (`mongodb-memory-server`).
