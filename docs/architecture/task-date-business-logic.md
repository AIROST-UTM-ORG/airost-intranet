# Task date business logic

## Fields and storage

Tasks in `PROJECT_BOARD.tasks` have two optional fields.

| Field | Meaning |
|---|---|
| `startDate` | Calendar day work is planned to start |
| `dueDate` | Calendar day work is due |

Either field may be unset or `null`. When both are present, the start date
must be on or before the due date. Same-day tasks are allowed.

The API accepts valid `YYYY-MM-DD` strings or `null` for these fields.
Impossible dates and timestamp strings are rejected. Mongoose stores dates
as BSON dates at UTC midnight, for example
`2026-12-28T00:00:00.000Z` for `2026-12-28`. Board responses return the
calendar date as `YYYY-MM-DD` or `null`.

## Creation and editing

- A new task may omit either date. If a start date is supplied, it must be
  today or later in Asia/Kuala_Lumpur.
- Editing an existing task permits a past start date, including corrections
  to historical dates. The date range must still be valid.
- A single-task update preserves fields omitted from the request. Send
  `null` to clear a date. The resulting task is checked against both dates,
  including any date already stored.
- The date editor stays open while saving. If the request fails, it displays
  an inline error and lets the user retry or cancel the change.
- Board updates preserve omitted fields on retained tasks. Tasks absent from
  the submitted board list are treated as deletions, subject to authorization.
  Existing tasks without dates remain usable.

## Time zone and display

The frontend and backend determine today using Asia/Kuala_Lumpur, regardless
of the browser or server time zone. For example, at 01:00 on December 28 in
Kuala Lumpur, a new task cannot start on December 27, even though UTC is still
December 27.

The frontend displays and compares the selected calendar day without shifting
it into the browser's time zone. UTC midnight is the storage representation.
Legacy UTC date values are read using their UTC calendar day.

## API usage

The canonical routes in PR #264 use `POST /api/projects/:projectId/board`
and `PUT /api/projects/:projectId/board` with a `tasks` array. A single-task
update uses `PUT /api/projects/:projectId/tasks/:taskId` with the changed
fields. For example, the body can be

```json
{
  "startDate": "2026-12-28",
  "dueDate": "2027-01-05"
}
```

Board reads use `GET /api/projects/:projectId/board`. The existing client
uses `GET /api/projects/tracking/:projectId` and the `/api/projects/tracking`
and `/api/projects/update` mutation routes with the project ID in the request
body. PR #264 retains these as compatibility aliases.
The backend validates date input and
range constraints before saving. Existing task modification permissions
continue to apply.

## History

Task creation and deletion produce task-created and task-deleted history
entries. Editing a date records the field and its previous and new values,
including when a date is cleared. Date comparisons use calendar days, so
submitting the same day in its API and stored forms does not create a change
entry. History descriptions show dates as `YYYY-MM-DD`.
