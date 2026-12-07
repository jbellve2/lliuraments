# T06 · Summary & polish

Depends on: T04 and T05 (the per-student counts and per-practice percentage count on-time / late / pending cells produced by marking and undoing deliveries, and the days-remaining column sits next to the interaction added in T04/T05).

## Goal

The teacher sees, per student, counts of delivered-on-time / late / pending practices, and per practice, the delivery percentage and days remaining until the due date — all in a finished-looking, mobile-first, accessible layout.

## Context

All the data needed already travels in the `GET /api/data` snapshot, so this task adds **no new API route**: the summary is computed on the page from the snapshot, with the counting rules living as pure functions in `webs/lliuraments.js` (percentages and days-remaining are listed there in PLAN.md's testing strategy). Counts and percentages are derived from the same derived statuses as the cells, so a cell undone in T05 counts as pending again. The polish half of the task is presentation only: `styles.css` and markup structure, keeping the page readable at mobile width (the table already scrolls horizontally inside `#table-container` and cells carry a `data-label` with the practice title for the mobile layout) and keeping the table's screen-reader semantics (`th scope`, `caption`, `role="status"` regions) intact.

## Do not

- No new API routes and no change to the existing ones: everything this task shows is computed from `GET /api/data` and the current snapshot.
- No new data in `data/lliuraments.json` and no change to its shape: counts, percentages and days remaining are derived, never stored.
- No dependencies and no build step: no chart or date library, no CSS framework; `styles.css` and hand-written markup only.
- Do not touch `PLAN.md` or `tasks/`; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** No new route and no change to any existing route: `GET /api/data`, the student, practice and delivery routes and the jailed static-file behaviour from T01–T05 keep answering exactly as before (the summary needs no server data beyond the snapshot). The `400` and `404` behaviours of the existing routes are untouched.
2. **Logic.** `webs/lliuraments.js` exports `countByStudent(data, studentId)`, returning `{ onTime, late, pending }` counted over `data.practices` for that student (`pending` = practices with no delivery for the pair, `onTime` = deliveries with `date <= dueDate`, `late` = the rest; a student with no deliveries and no practices yields all zeros), and `practiceStats(data, practice, today)`, returning `{ percent, daysLeft }` where `percent` is the integer percentage of students with a delivery for that practice (`0` when `data.students` is empty) and `daysLeft` is the whole number of days from `today` to `practice.dueDate` (`"YYYY-MM-DD"` strings compared as calendar days; negative when the due date has passed, `0` when it is today). `main.js` calls both with the current snapshot and today's date instead of duplicating the rules.
3. **Page.** The `Taula de lliuraments` table gains a final column whose header `th` text is `Resum` and whose per-row summary cell shows exactly `Lliurats: n · Tardans: n · Pendents: n` for that student (e.g. `Lliurats: 2 · Tardans: 1 · Pendents: 3`). Each practice column header also shows, under the title and due date, `n% de lliuraments` and the days text: `Queden n dies` when more than 1 day remains, `Queda 1 dia` when one, `Venç avui` when none remain and the due date is today, `Fora de termini` when the due date has passed. Both summaries redraw with the table after every add/edit/delete/mark/undo action, without a reload. At ≤ 600px width the table stays fully readable (horizontal scroll inside its container, each data cell labelled with its practice title from its `data-label`), every summary cell and header keeps its text visible to screen readers (no information by color alone: statuses keep their `Lliurat`/`Tard`/`Pendent` text), and the page keeps its `th scope` attributes and `role="status"` message regions.
4. **Tests.** `npm test` passes, with every test written for T01–T05 still green (no route or behavior change). `tests/lliuraments.test.mjs` covers `countByStudent` (a fixture student with one on-time, one late and pending practices → `{ onTime: 1, late: 1, pending: n }`; the boundary `date === dueDate` counts as `onTime`; a student with no deliveries → all pending) and `practiceStats` (percentage of delivered over total students, `0` with no students, `100` when everyone delivered; `daysLeft` positive, `0` for today and negative for a past due date). `tests/api.test.mjs` gains no new route tests — this task adds no route — and its existing suites keep passing against `createServer(tempCopy)` on port 0 without touching the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: with a fixture of practices 1–4 (due dates around March 2026) and student 1 having deliveries `{ practiceId: 1, date: "2026-03-10" }` (on time), `{ practiceId: 2, date: "2026-03-20" }` (late, due 2026-03-15) and `{ practiceId: 3, date: "2026-03-15" }` (boundary, on time), `countByStudent(fixture, 1)` → `{ onTime: 2, late: 1, pending: 1 }`; a student with no deliveries → `{ onTime: 0, late: 0, pending: 4 }`. `practiceStats(fixture, practice2, "2026-03-10")` with 4 students and 1 delivery → `{ percent: 25, daysLeft: 5 }`; with `data.students` empty → `percent: 0`; `daysLeft` with `today` equal to the due date → `0`; with `today` after the due date → negative.
- `tests/api.test.mjs`: no new cases; the full `npm test` run (both files) must be green after the change.
