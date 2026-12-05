# T03 · Manage practices

Depends on: T01 (the read-only table and the `GET /api/data` snapshot must exist; this task adds practice editing on top of them). Independent of T02.

## Goal

The teacher can add (title + due date), edit and delete practices. Deleting a practice removes its deliveries from every row; editing a due date can flip that column's cell statuses, because statuses are re-derived from the server's answer on every redraw.

## Context

Practices live in `data/lliuraments.json` as `{ id, title, dueDate }` with `dueDate` stored as `YYYY-MM-DD` and auto-incrementing integer ids. Cell status is derived, never stored (PLAN.md, Data model), so changing a `dueDate` or deleting a practice changes the cells through the same `deriveStatus` logic from T01. Deleting a practice cascade-deletes its deliveries. Every write goes through the API and answers `200` with the full updated snapshot, which the page re-renders without a reload.

## Do not

- No student management (add/rename/delete students): that is T02.
- No delivery marking or undoing (clicking cells, date pickers, undo buttons): that is T04 and T05.
- No summary columns (delivery percentage, days remaining): that is T06.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** `POST /api/practices` with body `{ "title": string, "dueDate": string }` creates a practice with the next integer id; `PUT /api/practices/:id` with the same body replaces that practice's `title` and `dueDate`; `DELETE /api/practices/:id` deletes the practice and every delivery whose `practiceId` is that id. A successful write answers `200` with the full updated `{ "practices": [...], "students": [...], "deliveries": [...] }` and persists it atomically (temp file + rename). A malformed body — missing, empty or non-string `title`, or a `dueDate` that is not a real date in `YYYY-MM-DD` format — answers `400`; an unknown `:id` in `PUT`/`DELETE` answers `404`; both with `{ "error": "..." }` and no change to the data file.
2. **Logic.** `webs/lliuraments.js` exports `validatePractice({ title, dueDate })`, returning `null` for a valid payload (non-empty trimmed `title` and a `dueDate` matching `YYYY-MM-DD` that names a real calendar date) or a short English error string, and `removePractice(data, practiceId)`, returning a new `data` object with that practice and all deliveries with that `practiceId` removed (original object untouched). `server.js` uses these functions instead of duplicating the rules.
3. **Page.** `webs/index.html` gains, after the students section, a `section` whose `h2` is `Gestió de pràctiques` with a form containing the `label` `Títol`, the `label` `Data de lliurament` (a date input) and a `button` `Afegeix pràctica`. Each practice column header in the table shows the title, the due date as DD/MM/AAAA, and two text-only `button`s, `Edita` and `Esborra`: `Edita` turns the header into a title input, a date input and the buttons `Desa` and `Cancel·la`; `Esborra` first asks for confirmation with the exact message `Segur que vols suprimir la pràctica <títol>?` before calling `DELETE`. After any successful action the table redraws from the server's answer without a reload — a deleted practice's column disappears with its deliveries, and an edited due date re-derives every cell in that column; on failure the page shows the server's error or `S'ha produït un error. Torna-ho a provar.`; an empty practice list shows `Encara no hi ha cap lliurament.`.
4. **Tests.** `npm test` passes. `tests/lliuraments.test.mjs` covers `validatePractice` (valid, empty title, non-string title, `dueDate` in `DD/MM/YYYY` form, `dueDate` like `2026-02-30`) and `removePractice` (practice removed, its deliveries cascade, other practices' deliveries untouched, input not mutated). `tests/api.test.mjs` covers `POST /api/practices` (200 + new practice in the snapshot), `PUT /api/practices/:id` (200 + edited fields, and the redrawn statuses of that column flip where the new `dueDate` changes them), `DELETE /api/practices/:id` (200 + cascade of that practice's deliveries), `400` on a malformed body for POST and PUT, and `404` on an unknown id for PUT and DELETE; every test runs against `createServer(tempCopy)` on port 0 and never writes the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: `validatePractice({ title: "UDA4", dueDate: "2026-04-01" })` → `null`; `{ title: "", dueDate: "2026-04-01" }`, `{ dueDate: "2026-04-01" }`, `{ title: "UDA4", dueDate: "01/04/2026" }` and `{ title: "UDA4", dueDate: "2026-02-30" }` → error string. `removePractice(fixture, 2)` removes practice 2 and only its deliveries, and the fixture object is unchanged afterwards.
- `tests/api.test.mjs`: POST valid → `200`, snapshot contains the new practice with `id = max+1`; POST `{ "title": "X", "dueDate": "31/12/2026" }` → `400` with `error` key and file unchanged; PUT on id `999` → `404`; PUT a `dueDate` earlier than a delivery's `date` → `200` and that cell's derived status is `"late"` in the answer; DELETE a real practice → `200` and no delivery keeps that `practiceId`; DELETE on id `999` → `404`. Servers are closed after each test.
