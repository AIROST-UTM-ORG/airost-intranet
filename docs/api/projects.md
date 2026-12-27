# Projects and Board API contract

## 1. Overview

The Projects feature manages club projects, project membership, Kanban boards, tasks, and task change history under `server/src/features/projects/`.

Core rules:
- **Canonical mount.** All new callers should use `/api/projects`. Responses follow the standard `server/src/shared/utils/apiResponse.js` envelope:
  - Success: `{ "success": true, "data": ... }`
  - Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`
- **Legacy mount.** `/projects` remains mounted for older frontend callers and returns raw JSON for success payloads (without `{ success, data }`); error responses still use the standard `{ success: false, error }` envelope.
- **Identifiers.** `:projectId` is a positive safe integer matching `Project.projectId` (not MongoDB `_id`). `:taskId` is a non-empty string up to 200 characters matching `task.task_id`.
- **Authorization.** All project-detail, board, task, and history endpoints require an authenticated session (`401 UNAUTHENTICATED`). Project creation, setup edits, deletion, and task-identity migration require platform `admin` (`403 FORBIDDEN`). Modifying or deleting an existing task requires either the task creator or a platform `admin` (`403 FORBIDDEN`).
- **Task history invariant.** Every task creation, edit, and deletion through board or single-task routes writes audit entries to `TaskHistory` inside the same MongoDB transaction.

---

## 2. Canonical REST endpoints

### Projects

| Method | Path | Auth | Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects` | Public | `200` | List all projects with serialized `members`, `leadId`, `lead`, timestamps, and revision metadata (`__v`). |
| `POST` | `/api/projects` | Admin | `201` | Create a project, its initial empty `ProjectBoard`, and initial `ProjectMember` records atomically. Requires `title` and a single project lead (`lead` or a `members` entry with `role: "lead"`). |
| `GET` | `/api/projects/mine` | Member+ | `200` | List projects where the authenticated user holds a `ProjectMember` record, including `membershipRole` and `taskCounts`. |
| `GET` | `/api/projects/:projectId` | Member+ | `200` | Return a single project with serialized `members`, `leadId`, `lead`, timestamps, and revision metadata. Returns `400` for invalid `:projectId` and `404` when not found. |
| `PUT` | `/api/projects/:projectId/setup` | Admin | `200` | Update project metadata (`title`, `description`) and/or memberships (`lead`, `members`). Rejects removing a member who still has assigned tasks (`409 MEMBER_HAS_ASSIGNED_TASKS`). |
| `DELETE` | `/api/projects/:projectId` | Admin | `200` | Delete a project, its `ProjectMember` records, and its `ProjectBoard` atomically. |
| `POST` | `/api/projects/task-identities/migrate` | Admin | `200` | Migrate legacy string task `assignee` / `createdBy` fields to `User` ObjectIds. Returns `{ migrated, unresolved, ambiguous }`. |

### Boards, tasks, and history

| Method | Path | Auth | Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:projectId/board` | Member+ | `200` | Fetch the project's Kanban board with `assigneeDisplay` and `createdByDisplay` populated. Returns `404` if no board exists. |
| `POST` | `/api/projects/:projectId/board` | Member+ | `201` / `200` | Create a board (`201`) or upsert/sync its `tasks` array (`200`); returns `404` if the project does not exist. Body: `{ tasks: Task[] }` (optional `projectId` must match `:projectId`). Enforces creator/admin checks on modified or deleted tasks, assignee membership checks, optimistic concurrency (`409 CONCURRENT_MODIFICATION`), and history logging. |
| `PUT` | `/api/projects/:projectId/board` | Member+ | `200` | Replace/refresh `tasks` on an existing board (`404` if missing). Body: `{ tasks: Task[] }` (optional `projectId` must match `:projectId`). Enforces creator/admin checks, assignee membership checks, optimistic concurrency, and history logging. |
| `PUT` | `/api/projects/:projectId/tasks/:taskId` | Member+ | `200` | Update a single task on the project board and return the updated decorated board. Accepts a flat task body (`{ title, column, assignee, description, priority, dueDate }`) or `{ tasks: { ... } }`; any provided `projectId` or `task_id` must match route params. Enforces creator/admin authorization and logs history. |
| `GET` | `/api/projects/:projectId/tasks/:taskId/history` | Member+ | `200` | Return task history entries scoped to both `:projectId` and `:taskId`, sorted newest first with display fields. |
| `GET` | `/api/projects/:projectId/history` | Member+ | `200` | Return all task history entries for `:projectId`, sorted newest first with display fields. |

---

## 3. Deprecated legacy aliases

The following routes remain mounted as backward-compatible aliases delegating to the same validation and controllers. Do not use them in new code; they will be removed in a follow-up cleanup after frontend callers (#132, #201, #202) migrate.

| Status | Legacy route | Canonical replacement | Notes |
| :--- | :--- | :--- | :--- |
| Deprecated | `GET /api/projects/tracking/:projectId` (formerly `:uid`) | `GET /api/projects/:projectId/board` | Same handler and validation. |
| Deprecated | `POST /api/projects/tracking` | `POST /api/projects/:projectId/board` | Reads `projectId` from request body. |
| Deprecated | `PUT /api/projects/tracking` | `PUT /api/projects/:projectId/board` | Reads `projectId` from request body. |
| Deprecated | `PUT /api/projects/update` | `PUT /api/projects/:projectId/tasks/:taskId` | Reads `{ projectId, tasks }` from request body. |
| Deprecated | `GET /api/projects/tasks/:taskId/history` | `GET /api/projects/:projectId/tasks/:taskId/history` | Unscoped by `projectId`. |
| Deprecated | `/projects/*` router mount | `/api/projects/*` | Returns raw JSON for success payloads instead of `{ success, data }`; errors still use the standard error envelope. |

---

## 4. Error codes

| Status | Code | Trigger |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Invalid `:projectId` or `:taskId`, mismatched route/body IDs, unsupported fields, duplicate `task_id`, or invalid member/task field values |
| `401` | `UNAUTHENTICATED` | No active session |
| `403` | `FORBIDDEN` | Non-admin on an admin route, or non-creator/non-admin modifying or deleting a task |
| `403` | `ASSIGNEE_NOT_PROJECT_MEMBER` | Task assignee is not a member of the project |
| `404` | `NOT_FOUND` | Project, project board, or task not found |
| `404` | `USER_NOT_FOUND` | Referenced project member or task assignee does not exist |
| `409` | `CONCURRENT_MODIFICATION` | Board version changed during a concurrent update |
| `409` | `MEMBER_HAS_ASSIGNED_TASKS` | Attempted to remove a member who still has assigned tasks on the board |
