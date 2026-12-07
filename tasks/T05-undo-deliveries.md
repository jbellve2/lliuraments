# T05 · Undo deliveries

Depends on: T04 (the marking interaction and the `POST /api/deliveries` route must exist; this task adds the undo path for an already-marked cell).

## Goal

The teacher can undo a marked delivery through an undo button that asks for confirmation first. After confirming, the delivery is deleted through the API and the cell returns to *Pendent* on the next redraw, without a page reload.

## Context

A marked cell is locked against *changing* its date (T04), but the teacher can still undo the whole delivery: the UI offers the undo only behind a confirm dialog (PLAN.md, API: "UI only offers it behind a confirm dialog"). Undoing removes the unique `(studentId, practiceId)` delivery from the snapshot; the cell then re-derives to *pending* because a cell without a delivery is pending (T01's `cellStatus`). A successful write answers `200` with the full updated snapshot and persists atomically (temp file + rename).

## Do not

- No re-marking or date editing of an already-marked cell: a marked cell can only be undone back to *pending*, never changed in place (that is T04's locked-cell rule).
- No summary columns (per-student counts, per-practice percentage, days remaining): that is T06.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** `DELETE /api/deliveries/:studentId/:practiceId` (no body) deletes the delivery whose pair is `(studentId, practiceId)` and answers `200` with the full updated `{ "practices": [...], "students": [...], "deliveries": [...] }`, persisted atomically (temp file + rename). If `:studentId` or `:practiceId` is not an existing id, or no delivery exists for that pair, it answers `404` with `{ "error": "..." }` and no change to the data file. This route takes no body, so it has no `400` case.
2. **Logic.** `webs/lliuraments.js` exports `removeDelivery(data, studentId, practiceId)`, returning a new `data` object whose `deliveries` array no longer contains the pair `{ studentId, practiceId }` (original object untouched; other deliveries untouched). `server.js` uses this function instead of duplicating the removal, and answers `404` before calling it when either id is unknown or the pair has no delivery.
3. **Page.** A cell that shows `Lliurat` or `Tard` contains a text-only `button` `Desfés`. Clicking it first asks for confirmation with the exact message `Segur que vols desfer el lliurament de <nom de l'alumne>?` before calling `DELETE /api/deliveries/<studentId>/<practiceId>`; if the teacher cancels, no request is sent and the cell keeps its status. After a confirmed undo the table redraws from the server's answer and the cell shows exactly `Pendent` again, without a page reload. On failure the cell keeps its status and the page shows the server's `error` text or `S'ha produït un error. Torna-ho a provar.` in the table's status element.
4. **Tests.** `npm test` passes. `tests/lliuraments.test.mjs` covers `removeDelivery` (the pair's delivery is removed from the returned object, the other deliveries and both other arrays are untouched, the input fixture is not mutated; calling it for a pair with no delivery returns the deliveries unchanged). `tests/api.test.mjs` covers `DELETE /api/deliveries/:studentId/:practiceId` (200 + the pair gone from the answered snapshot and re-read from the temp file on a second `GET /api/data`), `404` on an unknown `studentId`, `404` on an unknown `practiceId`, and `404` on a pair whose two ids exist but has no delivery; every test runs against `createServer(tempCopy)` on port 0 and never writes the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: `removeDelivery(fixture, 1, 1)` on a fixture whose deliveries include `{ studentId: 1, practiceId: 1, date: "2026-03-10" }` returns an object whose `deliveries` no longer contain that pair, keeps every other delivery, and keeps `practices` and `students` equal to the fixture's; the fixture is unchanged afterwards. `removeDelivery(fixture, 2, 3)` with no such delivery → `deliveries` deep-equal the fixture's.
- `tests/api.test.mjs`: DELETE `/api/deliveries/1/1` on a temp copy containing that pair → `200` and the answered snapshot has no delivery with that pair, confirmed by a second `GET /api/data`; DELETE `/api/deliveries/999/1` → `404` with `error` key and file unchanged; DELETE `/api/deliveries/1/999` → `404`; DELETE `/api/deliveries/1/2` when student 1 and practice 2 exist but have no delivery between them → `404`. Servers are closed after each test.
