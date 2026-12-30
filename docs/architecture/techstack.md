# AIROST intranet tech stack and package management

This document provides an overview of the technical stack, packages, libraries, architecture, and deployment configurations used in the **AIROST Intranet** project.

---

## 1. High-level architecture

The repository is organized as a decoupled monorepo containing a React Single Page Application (SPA) frontend and a Node.js / Express REST API backend.

```mermaid
graph TD
    subgraph Client ["Frontend (client/) - Port 3000"]
        UI["React 19 + Tailwind CSS + DaisyUI / Ant Design"]
        Router["React Router DOM v6"]
        State["Redux Toolkit + TanStack Query + AuthContext"]
        HTTP["Axios Client"]
    end

    subgraph Server ["Backend (server/) - Port 4000"]
        Express["Express.js Server"]
        Auth["Passport.js (Google OAuth 2.0)"]
        Session["Express Session + Connect-Mongo"]
        ORM["Mongoose ODM"]
        GAPI["Google APIs (Google Calendar SDK)"]
    end

    subgraph Cloud ["External Services"]
        Atlas[("MongoDB Atlas")]
        GoogleCloud["Google Cloud Platform (OAuth & Calendar API)"]
    end

    HTTP -->|REST Requests / JSON| Express
    Router --> UI
    State --> UI
    Express --> Auth
    Auth -->|OAuth Verification| GoogleCloud
    Express --> Session
    Session --> Atlas
    ORM --> Atlas
    GAPI -->|JWT Service Account| GoogleCloud
```

---

## 2. Frontend tech stack (`client/`)

* **Directory:** [`client/`](../../client)
* **Configuration:** [`client/package.json`](../../client/package.json)
* **Port (dev):** `3000` (proxied to `http://localhost:4000/`)

### Core and framework
| Package | Version | Description |
| :--- | :--- | :--- |
| **React** | `^19.1.0` | Core UI library for component-based architecture. |
| **React DOM** | `^19.1.0` | React rendering engine for the web DOM. |
| **react-scripts** | `^5.0.1` | Create React App build pipeline, Webpack bundler, and Babel configuration. |

### Routing and navigation
| Package | Version | Description |
| :--- | :--- | :--- |
| **react-router-dom** | `^6.10.0` | Declarative routing, route protection (`RequireAuth`), and navigation. |

### State management and data fetching
| Package | Version | Description |
| :--- | :--- | :--- |
| **@reduxjs/toolkit** | `^2.6.1` | Modern Redux store for global complex state (e.g., Project Tracking boards). |
| **react-redux** | `^9.2.0` | React bindings for Redux. |
| **@tanstack/react-query** | `^5.32.0` | Server-state synchronization, caching, and mutation management. |
| **React Context API** | Native | Application-wide authentication state provider (`AuthProvider`). |

### UI, styling, and design systems
| Package | Version | Description |
| :--- | :--- | :--- |
| **tailwindcss** | `^3.4.3` | Utility-first CSS framework. |
| **daisyui** | `^4.10.2` | Tailwind CSS component library providing pre-styled utility components and themes. |
| **antd** | `^5.18.0` | Ant Design component system (used for Modals, inputs, and enterprise components). |
| **mdb-react-ui-kit** | `^6.0.0` | Material Design for Bootstrap React UI kit. |
| **framer-motion** | `^11.1.7` | Production-ready motion and gesture library for animations. |
| **react-icons** | `^4.12.0` | Unified icon library (Bootstrap Icons, FontAwesome, etc.). |

### Forms, rich text, and utilities
| Package | Version | Description |
| :--- | :--- | :--- |
| **axios** | `^1.5.1` | Promise-based HTTP client for REST API communication. |
| **react-hook-form** | `^7.51.4` | Performant form state management and validation. |
| **react-select** | `^5.7.7` | Flexible select and autocomplete input controls. |
| **react-quill** | `^2.0.0` | Rich text WYSIWYG editor for documentation creation. |
| **react-tailwindcss-datepicker** | `^1.6.6` | Date range picker designed for Tailwind CSS. |
| **date-fns** | `^3.1.0` | Lightweight modern JavaScript date utility library. |
| **moment** | `^2.30.1` | Legacy JavaScript date/time parser and formatter. |
| **lodash** | `^4.17.21` | Utility functions for array/object manipulation and debouncing. |
| **uuid** | `^11.1.0` | RFC-compliant UUID generator for unique IDs. |

---

## 3. Backend tech stack (`server/`)

* **Directory:** [`server/`](../../server)
* **Configuration:** [`server/package.json`](../../server/package.json)
* **Port (dev):** `4000` (configured via `.env` or defaulting to `4000`)

### Runtime, server, and routing
| Package | Version | Description |
| :--- | :--- | :--- |
| **Node.js** | `>=20.0.0` | JavaScript runtime (Docker and CI use Node 20; local env may run newer versions such as Node 24). |
| **express** | `^4.18.2` | Fast, unopinionated minimalist web framework for REST API endpoints. |
| **cors** | `^2.8.5` | Cross-Origin Resource Sharing middleware for client-server communication. |
| **dotenv** | `^16.3.1` | Environment variable loader from `.env` file. |
| **nodemon** | `^3.0.1` | Development utility to automatically monitor file changes and restart the process. |

### Database and ODM
| Package | Version | Description |
| :--- | :--- | :--- |
| **MongoDB Atlas** | Cloud | Managed cloud NoSQL database cluster. |
| **mongoose** | `^6.10.0` | Object Data Modeling (ODM) library for MongoDB validation, models, and queries. |
| **mongodb** | `^5.7.0` | Official MongoDB native driver for Node.js. |

### Authentication and sessions
| Package | Version | Description |
| :--- | :--- | :--- |
| **passport** | `^0.5.3` | Authentication middleware for Node.js. |
| **passport-google-oauth20** | `^2.0.0` | Passport strategy for authenticating with Google OAuth 2.0. |
| **express-session** | `^1.17.3` | Session middleware for Express. |
| **connect-mongo** | `^5.0.0` | MongoDB-backed session storage for Express sessions. |
| **cookie-session** | `^2.1.0` | Cookie-based session handling utility. |

### Cloud integrations and external services
| Package | Version | Description |
| :--- | :--- | :--- |
| **googleapis** | `^130.0.0` | Official Google APIs client library (used for Google Calendar synchronization). |

---

## 4. Package management and deployment

### Monorepo setup
The project functions as an independent two-tier repository without monorepo tooling (no npm workspaces, Lerna, or Turborepo).
* Each package (`client/` and `server/`) maintains its own `package.json` and `package-lock.json`.
* Both directories require separate `npm install` runs before starting development.

### Development scripts

#### Backend (`server/`)
* **`npm run dev`:** Starts the server using `nodemon` with `NODE_ENV=development`.
* **`npm start`:** Runs `node server.js` directly.

#### Frontend (`client/`)
* **`npm start`:** Starts React development server on port 3000 (`set PORT=3000 && react-scripts start`).
* **`npm run build`:** Compiles production static assets via Webpack.
* **`npm test`:** Runs unit and integration test suites using Jest and React Testing Library.

### Containerization and deployment
* **Dockerfiles:** [`server/Dockerfile`](../../server/Dockerfile) (`node:20-alpine`, API on port `8080`) and [`client/Dockerfile`](../../client/Dockerfile) (`node:20-alpine` build, `nginx:alpine` runtime on port `80`). Nginx serves the SPA and proxies `/api/` and `/auth/` to `http://server:8080` ([`client/nginx.conf`](../../client/nginx.conf)).
* **Host and Compose stacks:** Self-hosted Docker Compose on `ideacentre-a`, using [`docker-compose.prod.yml`](../../docker-compose.prod.yml) as the base layout (the tracked template hardcodes `:latest` tags, `airost-*-prod` container names, port `80:80`, and a local `mongo:7.0` service; host stack configs supply environment-specific names and image tags). Two stacks run side by side:
  * **Staging:** `intranet-staging` at `intranet-staging.airost.dev`
  * **Production:** `intranet-prod` at `intranet.airost.dev`
* **Ingress:** Cloudflare Tunnel terminates public HTTPS and routes traffic to each stack's Nginx container.
* **Image publishing and updates:** [`.github/workflows/docker-publish.yml`](../../.github/workflows/docker-publish.yml) builds and pushes `ghcr.io/airost-utm-org/airost-intranet-server` and `ghcr.io/airost-utm-org/airost-intranet-client` to GHCR. Pushes to `main` publish `latest` and `staging` tags; `v*.*.*` release tags publish `prod`. Watchtower on `ideacentre-a` pulls new images and recreates containers.
* **Secret sync:** Dopbase runs on `ideacentre-a` via `dopbase-sync.timer` to sync runtime `.env` values into each stack. Never commit host secrets, tokens, or `.env` files to this repository.

---

## 5. Technical review and recommendations

1. **Misplaced server dependencies:**
   `@tanstack/react-query` is listed in [`server/package.json`](../../server/package.json#L14). It is a frontend library and should be removed from the server dependencies.
   `git-filter-repo` is listed in [`server/package.json`](../../server/package.json#L21) and is not needed as a runtime dependency.

2. **Frontend UI library duplication:**
   The client combines three UI frameworks: Tailwind CSS with DaisyUI, Ant Design, and MDB React UI Kit. Standardizing on Tailwind CSS and DaisyUI reduces bundle size and avoids style collisions.

3. **Date library redundancy:**
   Both `date-fns` and `moment` are installed. Because `moment` is in maintenance mode, migrating remaining date calls to `date-fns` eliminates bundle overhead.

4. **Node.js version alignment:**
   Dockerfiles and CI target Node 20 (`node:20-alpine`), while local development machines may run newer Node releases (such as Node 24). Aligning local Node versions (for example via `.nvmrc` or `engines` in `package.json`) prevents environment-only drift.
