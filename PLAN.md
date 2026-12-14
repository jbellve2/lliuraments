# Lliuraments — Build Plan

## Goal
A single-user web tool for one teacher to track practice submissions (*deliveries*) for a class group. One table: one row per student, one column per practice; each cell shows **on time**, **late** or **pending**. Runs locally on the teacher's machine, no login, zero dependencies, no build step: Node with only `node:http` and `node:fs` plus static files.

## Folder structure
```
/                      ← repo root (lliuraments/)
├── server.js          ← HTTP server: static file serving + /api JSON routes + data file I/O
├── package.json       ← "type": "module"; scripts: start, test
├── data/
│   └── lliuraments.json
├── tests/
│   ├── lliuraments.test.mjs ← unit tests for pure domain logic
│   └── api.test.mjs       ← HTTP tests against a real server on an ephemeral port
└── webs/
    ├── index.html         ← the single page
    ├── styles.css         ← clean, mobile-first, accessible styling
    ├── lliuraments.js     ← pure domain logic (ESM, no DOM, no fetch) — imported by server, page and tests
    └── main.js            ← page glue: DOM rendering + fetch calls
```
Key rule: `webs/lliuraments.js` holds all business rules (status derivation, counts, percentages, validation) so they are testable under `node --test` without installing anything. `server.js` and `main.js` stay thin layers around it.

## Data model
`data/lliuraments.json` — one object with three arrays; ids are auto-incrementing integers per list; dates are `YYYY-MM-DD`:
```json
{
  "practices": [{ "id": 1, "title": "UDA1 - Markdown", "dueDate": "2026-03-15" }],
  "students":  [{ "id": 1, "name": "Maria Puig", "group": "2DAM" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-03-10" }]
}
```
- A delivery is uniquely keyed by `(studentId, practiceId)` — no separate delivery id.
- Cell status is **derived, never stored**: no delivery → pending; `date ≤ dueDate` → on time; `date > dueDate` → late.
- Deleting a student or a practice cascade-deletes its deliveries.
- Writes are atomic (write temp file, rename over the original); the file is re-read on each request, so restarts never see a half-written file.

## API (JSON under `/api`)
| Method & route | Body | Effect |
|---|---|---|
| `GET /api/data` | – | full snapshot `{practices, students, deliveries}` |
| `POST /api/students` | `{name, group}` | create student with next integer id |
| `PUT /api/students/:id` | `{name, group}` | rename / change group |
| `DELETE /api/students/:id` | – | delete student + cascade its deliveries |
| `POST /api/practices` | `{title, dueDate}` | create practice |
| `PUT /api/practices/:id` | `{title, dueDate}` | edit title / due date |
| `DELETE /api/practices/:id` | – | delete practice + cascade its deliveries |
| `POST /api/deliveries` | `{studentId, practiceId, date}` | mark a delivery; **409** if one already exists (locked-cell rule enforced server-side too) |
| `DELETE /api/deliveries/:studentId/:practiceId` | – | undo a delivery (UI only offers it behind a confirm dialog) |

Unknown id → `404`; malformed body or date → `400`. Static file serving is jailed to `webs/`: any path resolving outside it answers `404` in JSON, so `data/lliuraments.json` can never be fetched over HTTP.

## Testing strategy
**Automated (`npm test` → `node --test`, nothing installed):**
- *Domain unit tests* (`tests/lliuraments.test.mjs`): status derivation incl. the boundary `date === dueDate` → on time; per-student on-time/late/pending counts; per-practice delivery percentage and days-remaining computation; payload and date validation; next-id allocation.
- *API tests* (`tests/api.test.mjs`): each test starts `createServer` on port 0 with a **temp copy** of the data file and hits it with `fetch` — happy path for every endpoint, plus `409` on double delivery, `404` on unknown ids, `400` on bad bodies, cascade deletes, and persistence (data survives a server restart; no test ever touches the real `data/lliuraments.json`).

**Checked by hand (not automatable):** mobile-width layout and general visual polish, keyboard-only operation and screen-reader semantics of the table, the confirm dialog before undoing a delivery, and a full click-through of the teacher's workflow end to end.

## Features (build order)
1. **Read-only table** — The teacher starts the app with `npm start` and sees, at http://localhost:3000, the real tracking table drawn from `data/lliuraments.json` (students as rows, practices as columns, each cell showing on time / late / pending), with no way to edit anything yet.
2. **Manage students** — The teacher can add (name + group), rename and delete students; the table redraws immediately and a deleted student's deliveries disappear with them.
3. **Manage practices** — The teacher can add (title + due date), edit and delete practices; deleting one removes its deliveries from every row, and editing a due date can flip that column's cell statuses.
4. **Mark deliveries** — The teacher clicks an empty cell and picks a date to mark the delivery; the cell becomes locked and immediately shows *on time* or *late* depending on the chosen date vs. the due date.
5. **Undo deliveries** — The teacher can undo a marked delivery through an undo button that asks for confirmation first; after confirming, the cell returns to *pending*.
6. **Summary & polish** — The teacher sees, per student, counts of delivered-on-time / late / pending practices, and per practice, the delivery percentage and days remaining until the due date, in a finished-looking, mobile-first, accessible layout.

## Tasks

1. [done] T01 — Read-only table — `tasks/T01-read-only-table.md`
2. [done] T02 — Manage students — `tasks/T02-manage-students.md` (Depends on: T01)
3. [done] T03 — Manage practices — `tasks/T03-manage-practices.md` (Depends on: T01)
4. [done] T04 — Mark deliveries — `tasks/T04-mark-deliveries.md` (Depends on: T01)
5. [done] T05 — Undo deliveries — `tasks/T05-undo-deliveries.md` (Depends on: T04)
6. [done] T06 — Summary & polish — `tasks/T06-summary-and-polish.md` (Depends on: T04, T05)
7. [done] T07 — Filter students by name — `tasks/T07-filter-students-by-name.md` (Depends on: T06)
