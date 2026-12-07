# T04 · Mark deliveries

Depends on: T01 (the read-only table, `deriveStatus`/`cellStatus` and the `GET /api/data` snapshot must exist; this task turns pending cells into an editable, locked-after-marking interaction). Independent of T02 and T03.

## Goal

The teacher clicks an empty (pending) cell and picks a date to mark the delivery. The cell becomes locked and immediately shows *Lliurat* or *Tard* depending on the chosen date vs. the practice's due date, without a page reload.

## Context

A delivery is uniquely keyed by `(studentId, practiceId)` — there is no separate delivery id (PLAN.md, Data model). Cell status is derived, never stored: the page re-renders from the full snapshot the server answers after the write, so the locked cell shows the status re-derived from the stored `date` and the practice's `dueDate`. The locked-cell rule (one delivery per pair, no overwrite) is enforced server-side with `409`, not only in the UI. A successful write answers `200` with the full updated snapshot and persists atomically (temp file + rename).

## Do not

- No undoing a marked delivery (undo button, `DELETE /api/deliveries/...`): that is T05.
- No summary columns (per-student counts, per-practice percentage, days remaining): that is T06.
- No editing an already-marked delivery: a marked cell is locked, there is no way to change its date.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** `POST /api/deliveries` with body `{ "studentId": number, "practiceId": number, "date": string }` creates a delivery `{ studentId, practiceId, date }` and answers `200` with the full updated `{ "practices": [...], "students": [...], "deliveries": [...] }`, persisted atomically (temp file + rename). A `date` that is not a real calendar date in `YYYY-MM-DD` form, a missing `date`, or a `studentId`/`practiceId` that is missing or not an integer answers `400`. An unknown `studentId` or unknown `practiceId` answers `404`. A delivery that already exists for that `(studentId, practiceId)` pair answers `409` (locked-cell rule), with `{ "error": "..." }` and no change to the data file in every error case.
2. **Logic.** `webs/lliuraments.js` exports `validateDelivery({ studentId, practiceId, date })`, returning `null` for a valid payload (integer `studentId` and `practiceId`, and a `date` that names a real calendar date in `YYYY-MM-DD` form, reusing the same date rule as `validatePractice`) or a short English error string; and `addDelivery(data, studentId, practiceId, date)`, returning a new `data` object whose `deliveries` array contains the added `{ studentId, practiceId, date }` (original object untouched). `server.js` uses these functions — and a lookup of the existing `(studentId, practiceId)` pair for the `409` — instead of duplicating the rules.
3. **Page.** In the `Taula de lliuraments` table, clicking a cell that shows `Pendent` turns it into a date input (a `label` `Data de lliurament` and two text-only `button`s, `Marca` and `Cancel·la`). `Marca` sends `POST /api/deliveries` with the row's `studentId`, the column's `practiceId` and the chosen date; on success the table redraws from the server's answer and the cell shows exactly `Lliurat` (date ≤ due date) or `Tard` (date after the due date) and is locked: clicking it again opens nothing. `Cancel·la` closes the picker without any request and the cell stays `Pendent`. On failure the cell stays `Pendent` and the page shows the server's `error` text or `S'ha produït un error. Torna-ho a provar.` in the table's status element.
4. **Tests.** `npm test` passes. `tests/lliuraments.test.mjs` covers `validateDelivery` (valid payload → `null`; missing `date`; `date` like `01/04/2026` or `2026-02-30`; non-integer or missing `studentId`/`practiceId` → error string) and `addDelivery` (delivery added to the returned object, input fixture not mutated). `tests/api.test.mjs` covers `POST /api/deliveries` (200 + the delivery present in the answered snapshot and re-read from the temp file on a second `GET /api/data`), `409` on marking the same pair twice, `404` on an unknown `studentId` and on an unknown `practiceId`, and `400` on a malformed body (missing `date`, `date` not in `YYYY-MM-DD` form); every test runs against `createServer(tempCopy)` on port 0 and never writes the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: `validateDelivery({ studentId: 1, practiceId: 1, date: "2026-03-10" })` → `null`; `{ studentId: 1, practiceId: 1 }`, `{ studentId: 1, practiceId: 1, date: "01/04/2026" }`, `{ studentId: 1, practiceId: 1, date: "2026-02-30" }`, `{ studentId: "1", practiceId: 1, date: "2026-03-10" }` and `{ practiceId: 1, date: "2026-03-10" }` → error string. `addDelivery(fixture, 2, 3, "2026-03-10")` returns an object whose `deliveries` include `{ studentId: 2, practiceId: 3, date: "2026-03-10" }` and whose other arrays equal the fixture's; the fixture is unchanged afterwards.
- `tests/api.test.mjs`: POST `{ "studentId": 1, "practiceId": 1, "date": "2026-03-10" }` on a temp copy without that pair → `200` and the snapshot contains the delivery; the same POST twice → second answer `409` with `error` key and file unchanged; POST with `studentId` `999` or `practiceId` `999` → `404` with `error` key; POST `{ "studentId": 1, "practiceId": 2, "date": "31/12/2026" }` → `400`. Servers are closed after each test.
