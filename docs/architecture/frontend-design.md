# Frontend Design Guidelines

These rules apply to code under `client/`. This document is the source of truth for frontend architecture, directory conventions, UI library usage, state management, reusable components, and testing rules in **Airost Intranet**.

- For visual design tokens, layout shell, responsive breakpoints, CSS styling, UI states, and accessibility rules, see [`ui-design.md`](ui-design.md).
- For backend conventions, see [`backend-design.md`](backend-design.md).

---

## 1. AI Coding Agent & Contributor Workflow

Before creating or modifying frontend code:

1. **Read this file and [`ui-design.md`](ui-design.md) first.** Follow the established architecture, layout shell, and state patterns. Preserve existing feature styling until the team approves the Figma design system.
2. **Reuse before creating.** Search `client/src/shared/` and the owning feature slice for existing components, modals, hooks, API wrappers, and styles before writing new primitives.
3. **Stay inside scope.** Do not refactor unrelated screens, restyle adjacent modules, or modify backend code during a UI task unless explicitly asked.
4. **Minimize edits to shared files.** Make additive, minimal changes to `client/src/App.js`, `client/src/app/layout/`, `client/tailwind.config.js`, and `client/package.json`.
5. **Do not add dependencies silently.** Propose and justify any new npm package before installing it.
6. **Flag discrepancies.** If this guide, another doc, and the live code disagree, report the discrepancy instead of silently picking one.

---

## 2. Frontend Architecture & Directory Structure

The client is a React 19 Single Page Application (Create React App) organized around a global `app/` shell, global `shared/` utilities, and vertical feature slices under `client/src/features/`.

```text
client/src/
├── app/                   # App shell (store.js, layout/Layout.js, layout/Sidepanel/, router/RequireAuth.js)
├── assets/                # Static images / SVGs imported by components
├── consts/                # App-wide constants
├── context/               # authContext.js (global auth/session state)
├── data/                  # Static/mock data (never use as real data source)
├── features/              # Feature-sliced frontend modules
│   ├── admin/             # Admin panel (pages/, styles/, index.js)
│   ├── dashboard/         # Dashboard overview (api/, components/, constants/,  pages/, styles/, utils/)
│   ├── documentation/     # Nested multi-subdomain feature slice
│   │   ├── index.js       # Public barrel
│   │   ├── pages/         # DocumentationPage.js
│   │   ├── spaces/        # api/spaceApi.js, components/, hooks/
│   │   ├── documents/     # api/documentApi.js, components/
│   │   ├── admin/         # api/adminApi.js, components/, hooks/, utils/, index.js
│   │   └── shared/        # api/, components/, constants.js, hooks/, styles/, utils/
│   ├── members/           # Member directory & profiles (pages/, styles/, ...)
│   ├── projects/          # Projects (api/, components/, hooks/, pages/, __tests__/)
│   └── project-tracking/  # Kanban board (components/, hooks/, pages/, styles/, __tests__/)
├── hooks/                 # Cross-feature hooks (e.g. useAuth.js)
├── pages/                 # Non-migrated route views (Events/, Login/, Unauthorized/)
├── shared/                # Global shared layer
│   ├── api/               # client.js, index.js, normalizeError.js, normalizeResponse.js
│   └── components/Dialog/ # Modal.js, CloseConfirmationModal.js
├── tests/unit/            # Centralized unit tests (e.g. documentation/, admin/, shared/)
├── App.js                 # Top-level routing and providers
├── App.css                # Tailwind directives and global base rules
└── index.js               # React DOM entry point
```

### `api/` vs `services/`

- **`api/`** modules handle HTTP transport, request/response normalization, `AbortSignal` forwarding, and mock/seed adapters (e.g.
`spaces/api/spaceApi.js`, `documents/api/documentApi.js`, `admin/api/adminApi.js`, `dashboard/api/dashboardApi.js`, `projects/api/projectApi.js`).
- **`services/`** modules are reserved exclusively for multi-endpoint frontend business orchestration.
- The existing `members/services/memberApi.js` is a legacy HTTP wrapper. Keep it working and place new HTTP wrappers in `api/`.
- Always use `axios` through `client/src/shared/api/` (`apiClient` / `apiRequest`). Never hardcode API base URLs in components.
- `features/documentation/shared/api/client.js` is the slice-level HTTP wrapper built on top of `src/shared/api/client.js`.

### Subdomain Nesting Rule

- Decompose a feature slice into nested subdomains **only** when it contains two or more domain entities (or independent role workspaces) that each possess their own dedicated `api/` module and UI screens; otherwise keep a single-level slice. (exp: `/documentation`)
- Component sub-folders (such as `project-tracking/components/cardDetails/`) are UI groupings, not subdomains.

### Unidirectional Subdomain Dependencies (inside nested slices)

Inside `features/documentation/`:

- `spaces/` may import from `spaces/`, `documents/`, and `shared/`.
- `documents/` may import from `documents/` and `shared/` only.
- `admin/` may import from `admin/` and `shared/` only.
- `shared/` may import from `shared/` (slice-level or global `src/shared/`) only.

### Where New Code Goes

- **One feature, one folder.** Place new feature slices under `client/src/features/<feature>/`. Place route views for non-migrated pages under `client/src/pages/<Feature>/`.
- Place HTTP endpoint wrappers in `<slice>/api/` (or `<slice>/<subdomain>/api/` inside a nested slice).
- Promote code to `<slice>/shared/` only when shared across subdomains, and to `client/src/shared/` only when shared across multiple features.
- Do not create new top-level folders under `client/src/` or reorganize directories without team agreement.

---

## 3. UI Library, State, and Utility Policy

### UI & Styling Libraries

| Library | Status | Rule |
| :--- | :--- | :--- |
| **Tailwind CSS** (`^3.4.3`) | Primary | Default choice for layout, spacing, typography, colors, and responsive behavior. |
| **DaisyUI** (`^4.10.2`) | Primary | Use for standard UI primitives (`btn`, `modal`, `loading`, `badge`, form controls) with the configured `light` theme. |
| **Ant Design** (`antd ^5.18.0`) | Legacy / restricted | Do not introduce in new features. Only use where the surrounding file already uses it (currently `project-tracking/components/AddCard.js` and `BurnBarrel.js`). |
| **MDB React UI Kit** (`mdb-react-ui-kit`) | Prohibited | Zero active imports remain in `client/src/`. Do not introduce new usage. |
| **react-icons** (`^4.12.0`) | Primary | Use for UI icons. Preserve existing feature styling. Icon sizes and stroke guidance are pending the [visual design review](ui-design.md#2-visual-design-system--to-be-discussed). |
| **framer-motion** (`^11.1.7`) | Optional | Use sparingly for meaningful transitions; respect reduced-motion preferences. |

### State Management, Forms, and Dates

- **Server state:** Use **TanStack Query** (`@tanstack/react-query`) for API fetching, caching, mutations, loading, and error state.
- **Complex client state:** Use **Redux Toolkit** only where needed (e.g., Project Tracking Kanban boards). Do not add a third state library.
- **Auth/session state:** Read via `useAuth()` (`client/src/hooks/useAuth.js`).
- **Forms:** Use **`react-hook-form`** for new forms and validation.
- **Dates:** Use **`date-fns`**. Do not add new `moment` usage. Existing imports are in `project-tracking/components/Card.js`, `ActivityTimeline.js`, and `cardDetails/CardDueDate.js`.

---

## 4. Component Design & Reusability

### Existing Shared Components (prioritize reusing these)

| Component / Module | Path | Purpose |
| :--- | :--- | :--- |
| `Modal` | `client/src/shared/components/Dialog/Modal.js` | Accessible native `<dialog>` wrapper with DaisyUI styling, sizes (`sm`, `md`, `lg`, `xl`), focus trap, focus restoration, Escape/backdrop handling, and scrollbar compensation. |
| `CloseConfirmationModal` | `client/src/shared/components/Dialog/CloseConfirmationModal.js` | Standard "Discard unsaved changes?" confirmation dialog built on `Modal`. |
| `apiClient`, `apiRequest`, `normalizeResponse`, `normalizeError` | `client/src/shared/api/` | Standardized HTTP client, response unwrapping, and error normalization. |
| `RequireAuth` | `client/src/app/router/RequireAuth.js` | UX route guard for authenticated and role-restricted routes. |
| `DashboardState` | `client/src/features/dashboard/components/DashboardState.js` | Reusable loading/empty/error box with optional retry button (good pattern for feature-level state panels). |
| Documentation shared UI | `client/src/features/documentation/shared/components/` | `AreaSelectDropdown`, `AreaTabs`, `DeleteConfirmModal`, `InfoBanner`, `MemberPicker`. |

### Component Authoring Principles

- **Single responsibility:** Split large screens into cohesive, readable components (presentational UI vs data-fetching/hooks).
- **Avoid duplication:** If a modal, empty state, filter control, or API helper exists, extend it cleanly with props rather than copy-pasting.
- **No dead props or premature abstraction:** Wait until a pattern is used in two or more places before promoting it to `client/src/shared/`.
- **Prop safety:** Provide sensible defaults for optional callbacks and arrays; guard against missing/null backend fields in display components.
- **Forms:** Wire inputs with `react-hook-form`, show clear inline field errors, and disable submit while submitting.

---

## 5. Security & UX Guardrails

- `RequireAuth` and hidden/disabled buttons are **UX guards only**, never security. Authorization must always be enforced on the server and database.
- Do not trust client-supplied roles or user IDs.
- Only environment variables prefixed with `REACT_APP_` may appear in client code, and they must hold public values only. Never place secrets, tokens, or service keys in frontend code or `.env` commits.

---

## 6. Testing & Verification

- Use **Jest + React Testing Library** (test user-visible behavior and accessible roles/labels rather than implementation details).
- Run commands from `client/`:
  - Interactive tests: `npm test`
  - CI non-interactive run: `npm run test:ci`
  - Production build check: `npm run build`
- Cover loading, empty, error, and disabled states for data-driven screens and important interactive flows (including negative/unauthorized UI states).
- Place new unit tests under `client/src/tests/unit/<feature>/` unless adding to a feature that already co-locates tests (see Known Technical Debt below).

---

## 7. Known Technical Debt & Discrepancies

Only address these when an assigned issue explicitly requests it. For visual, palette, theme, and contrast discrepancies, see
[`ui-design.md`](ui-design.md#8-known-visual-discrepancies--review-items).

1. **Multiple UI libraries:** `daisyui` and `antd` are installed. `mdb-react-ui-kit` is absent from `client/package.json` and has zero imports in `client/src/`. `antd` is used only in `project-tracking/components/AddCard.js` and `BurnBarrel.js`.
2. **Duplicate date libraries:** Both `date-fns` and `moment` are installed. `moment` imports occur in `project-tracking/components/Card.js`, `ActivityTimeline.js`, and `cardDetails/CardDueDate.js`.
3. **Test co-location inconsistency:** `features/projects/__tests__/`, `features/project-tracking/__tests__/`, and `features/members/__tests__/` co-locate tests, whereas other modules use `client/src/tests/unit/`.
