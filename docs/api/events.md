# Events API contract

## 1. Overview and rules

The Events module manages club meetings, workshops, and competitions, along with member registration and attendance tracking.

Core rules for v1:
- **Storage.** `EVENT` and `EVENT_ATTENDANCE` are separate Mongoose collections matching `docs/architecture/database_schema.md`. See `docs/architecture/events-calendar-sync.md` for the MongoDB source-of-truth and Google Calendar sync decision.
- **Management permissions.** Platform admins (`admin` position) manage events and attendance in v1. Authenticated members can view published events and manage their own registrations.
- **Time handling.** Store `startAt` and `endAt` as UTC `Date` values. Enforce `endAt > startAt` strictly on create and update (matching Figma `3092:446`). Display times in Malaysia Time (`GMT+8` / `Asia/Kuala_Lumpur`).
- **Server-side identity and capacity.** Derive `createdBy`, `updatedBy`, and `userId` from `req.user._id`. Enforce capacity limits and duplicate-registration checks on the server.

---

## 2. Data models (MongoDB and Mongoose)

### 2.1 `EVENT` collection

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK, auto-generated | Unique event identifier |
| `title` | `String` | Required, trimmed, 1 to 120 chars | Event title (e.g., `"App Dev Workshop"`) |
| `description` | `String` | Required, trimmed, 1 to 2000 chars | Event details shown on cards and detail views |
| `category` | `String` | Required, enum: `meeting`, `workshop`, `competition` | Event category |
| `highlight` | `Boolean` | Default `false` | Marks an event as Featured in Club Event Gallery |
| `startAt` | `Date` | Required | Event start timestamp (UTC) |
| `endAt` | `Date` | Required, strictly `> startAt` | Event end timestamp (UTC) |
| `locationType` | `String` | Required, enum: `in_person`, `online`, `hybrid`, default `in_person` | Delivery mode for the event |
| `venue` | `String` | Required if `locationType` is `in_person` or `hybrid`; optional (nullable) for `online`; trimmed, 1 to 200 chars | Physical location (e.g., `"P19 Cairo Lab"`, `"KTC Makerspace"`) |
| `meetingUrl` | `String` | Required if `locationType` is `online` or `hybrid`; optional (nullable) for `in_person`; trimmed, max 2048 chars, `https:` URL | Online meeting link (e.g., Google Meet, Zoom, Discord) |
| `imageUrl` | `String[]` | Default `[]`, valid `https:` URLs | Optional gallery image URLs |
| `capacity` | `Number` | Optional (nullable), integer `>= 1` | Maximum attendees; `null` means unlimited |
| `status` | `String` | Required, enum: `draft`, `published`, `cancelled`, `completed`, default `published` | Lifecycle status |
| `googleCalendarEventId` | `String` | Optional, nullable, indexed | Linked Google Calendar event ID |
| `googleCalendarSyncStatus` | `String` | Enum: `synced`, `pending`, `failed`, `disabled`, default `disabled` | Last calendar push status |
| `createdBy` | `ObjectId` | Required, ref `User`, immutable | Admin who created the event |
| `updatedBy` | `ObjectId` | Required, ref `User` | Admin who last updated the event |
| `createdAt` | `Date` | Auto timestamp | Creation timestamp |
| `updatedAt` | `Date` | Auto timestamp | Last modification timestamp |

#### Location rules (`in_person`, `online`, `hybrid`)
- `in_person`: `venue` is required; `meetingUrl` is cleared to `null`.
- `online`: `meetingUrl` is required and must parse as an `https:` URL; `venue` is optional (defaults to `"Online"` in UI display if `null`).
- `hybrid`: both `venue` and `meetingUrl` (`https:`) are required.
- `meetingUrl` is returned only to authenticated club members (all `/api/events` routes require authentication). Note: `locationType` and `meetingUrl` extend `docs/architecture/database_schema.md` section 2.4 to support online and hybrid club events.

### 2.2 `EVENT_ATTENDANCE` collection

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK, auto-generated | Unique attendance record identifier |
| `eventId` | `ObjectId` | Required, ref `Event` | Target event |
| `userId` | `ObjectId` | Required, ref `User` | Registered member |
| `status` | `String` | Required, enum: `registered`, `attended`, `cancelled`, `no_show`, default `registered` | Registration and attendance state |
| `registeredAt` | `Date` | Required, default `Date.now` | Registration timestamp |

Indexes:
- Unique compound index `{ eventId: 1, userId: 1 }`.
- Index `{ userId: 1, status: 1 }` for Dashboard attendance counts.

---

## 3. Authorization matrix

All `/api/events` routes require an authenticated session (`401 UNAUTHENTICATED` otherwise).

| Action | Unauthenticated | Member | Admin |
| :--- | :--- | :--- | :--- |
| List published events | 401 | Allowed | Allowed |
| List `draft` events | 401 | Hidden | Allowed |
| View published event | 401 | Allowed | Allowed |
| View `draft` event | 401 | 404 | Allowed |
| Create / edit / cancel / delete event | 401 | 403 | Allowed |
| Register / cancel own registration | 401 | Allowed | Allowed |
| View full attendee list | 401 | 403 (sees count + own status on event) | Allowed |
| Mark attendance (`attended` / `no_show`) | 401 | 403 | Allowed |
| View own attendance stats | 401 | Allowed | Allowed |

---

## 4. REST endpoints

Mounted at `/api/events`. Responses use `server/src/shared/utils/apiResponse.js`:
- Success: `{ "success": true, "data": ..., "meta": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

### Event CRUD

| Method | Path | Auth | Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Member+ | `200` | List events. Query params: `scope` (`upcoming` \| `past` \| `all`), `from`, `to`, `category`, `status` (admin only for `draft`), `highlight`, `page`, `limit`. Includes `attendeeCount` and `currentUserStatus`. |
| `GET` | `/api/events/:id` | Member+ | `200` | Get single event with `attendeeCount`, `remainingSpots`, and `currentUserStatus`. |
| `POST` | `/api/events` | Admin | `201` | Create event. Validates required fields, `endAt > startAt`, `category`, `locationType` (`venue` / `meetingUrl` rules), and `capacity >= 1`. Pushes to Google Calendar if enabled. |
| `PATCH` | `/api/events/:id` | Admin | `200` | Update event fields or `status`. Re-validates `endAt > startAt` and `locationType` location requirements against merged fields. Returns `409 CAPACITY_CONFLICT` if new `capacity` is below active `registered` count. |
| `DELETE` | `/api/events/:id` | Admin | `200` | Hard-delete event, cascade-delete its `EVENT_ATTENDANCE` records, and remove linked Google Calendar event if present. |

### Registration and attendance

| Method | Path | Auth | Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/events/:id/register` | Member+ | `201` / `200` | Register current user (`req.user._id`). Re-activates a `cancelled` record if present. Syncs active `registered` member emails to the linked Google Calendar event's `attendees` list (best-effort). Rejects with `409 EVENT_FULL` at capacity, `409 ALREADY_REGISTERED` if active, or `400 EVENT_CLOSED` if event is `draft`, `cancelled`, `completed`, or past `endAt`. |
| `DELETE` | `/api/events/:id/register` | Member+ | `200` | Sets current user's attendance record to `status = 'cancelled'` and removes their email from the linked Google Calendar event's `attendees` list (best-effort). |
| `GET` | `/api/events/:id/attendees` | Admin | `200` | Lists attendees populated with `name`, `email`, `photoUrl`, `status`, and `registeredAt`. |
| `PATCH` | `/api/events/:id/attendees/:userId` | Admin | `200` | Updates a member's attendance status (`registered`, `attended`, `cancelled`, `no_show`). |
| `GET` | `/api/events/me/stats` | Member+ | `200` | Returns `{ attendedCount, upcomingRegisteredCount }` for the current user. |

### Error codes

| Status | Code | Trigger |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Missing field, invalid enum, `endAt <= startAt`, missing `venue`/`meetingUrl` for `locationType`, non-HTTPS `meetingUrl` or `imageUrl`, invalid `capacity`, or unknown fields |
| `400` | `INVALID_ID` | Malformed MongoDB `ObjectId` |
| `400` | `EVENT_CLOSED` | Registration attempted on a `draft`, `cancelled`, `completed`, or ended event |
| `401` | `UNAUTHENTICATED` | No active session |
| `403` | `FORBIDDEN` | Non-admin calling an admin route |
| `404` | `NOT_FOUND` | Missing event/attendance record, or member requesting a `draft` event |
| `409` | `EVENT_FULL` | Active `registered` count equals `capacity` |
| `409` | `ALREADY_REGISTERED` | User already has an active registration |
| `409` | `CAPACITY_CONFLICT` | Admin lowered `capacity` below active `registered` count |

---

## 5. Events Definition of Done (DoD)

1. **API contract.** Endpoints match this document, return the standard response envelope, and reject unknown fields and invalid `ObjectId`s.
2. **Server-side auth.** Every route enforces `authenticate`; admin routes enforce admin RBAC. Negative tests (`401`, `403`) pass.
3. **Domain rules.** `endAt > startAt`, duplicate registration prevention, and capacity enforcement are verified by automated tests.
4. **Frontend structure.** Code lives in `client/src/features/events/` (`api/`, `components/`, `hooks/`, `pages/`) using TanStack Query, `react-hook-form`, and Tailwind CSS + DaisyUI, with loading, empty, and error states.
5. **Responsive UX.** Works from `360px` mobile width (agenda mode, no horizontal overflow) through desktop `>= 768px`.
6. **Tests.** `cd server && npm test` and `cd client && npm test` pass locally without external Atlas or live Google Calendar access.
7. **Git workflow.** PR follows `CONTRIBUTING.md` (template, `Closes #<issue>`, phase + `module:events` labels, Project #6 link, required approvals).
