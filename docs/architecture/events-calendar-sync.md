---
status: proposed
---

# Events source of truth and phased Google Calendar sync

The current Events module proxies directly to Google Calendar, which has no fields for event categories, attendee capacity, featured highlights, lifecycle status, or registration records (`EVENT_ATTENDANCE`). We decided to make MongoDB (`EVENT` and `EVENT_ATTENDANCE`) the source of truth for Events and ship 1-way push sync (`Intranet -> Google Calendar`) in v1, deferring 2-way pull sync (`Google Calendar -> Intranet`) to Phase 2.

## Considered options

- **Keep Google Calendar as the sole store.** Rejected because Google Calendar only supports `summary`, `description`, `location`, `start`, and `end`, and cannot enforce club capacity limits, role-based access control, or attendance tracking.
- **Build full 2-way sync in v1.** Rejected for v1 because Google Calendar `watch` webhooks require a public HTTPS callback and 7-day channel renewal, external edits in Google Calendar bypass intranet admin RBAC and can create events missing required fields (`category`, `capacity`), and external deletions risk orphaning active member registrations.
- **MongoDB source of truth with 1-way push in v1, scheduled pull in Phase 2 (chosen).** Ships full Events and Club Event Gallery functionality immediately while preserving phone calendar subscriptions for members.

## Consequences

- `EVENT` stores `googleCalendarEventId` and `googleCalendarSyncStatus` (`synced`, `pending`, `failed`, `disabled`).
- On push to Google Calendar, `location` maps to `venue` for `in_person` and `hybrid` events (with `meetingUrl` appended to `description` for `hybrid`), and maps to `meetingUrl` for `online` events.
- **Participant list sync (attendees):** When a member registers (`POST /api/events/:id/register`) or cancels (`DELETE /api/events/:id/register`), the server syncs active `registered` member emails to the linked Google Calendar event's `attendees` array via `events.patch` (best-effort, non-blocking).
- **Google auth prerequisite:** Standard Google Service Account JWTs cannot set `attendees` (`403 forbiddenForServiceAccounts`). `server/src/config/googleCalendar.js` must be upgraded to either Google Workspace Domain-Wide Delegation (impersonating an Airost Workspace account) or an OAuth 2.0 refresh token for the official club Google account before attendee sync is enabled in production.
- Calendar push on create, edit, delete, and RSVP runs as a best-effort side effect. Google API failures or missing local credentials mark `googleCalendarSyncStatus: 'failed'` instead of blocking intranet writes.
- When Phase 2 pull sync is added, it will use a scheduled `syncToken` poll job (keeping the API container stateless), link records via `extendedProperties.private.intranetEventId`, limit pulled fields to `title`, `description`, `venue`, `startAt`, and `endAt`, and convert Google-side deletions to `status = 'cancelled'` rather than hard-deleting registrations.
