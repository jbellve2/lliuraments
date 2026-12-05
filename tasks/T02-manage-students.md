# T02 · Manage students

Depends on: T01 (the read-only table and the `GET /api/data` snapshot must exist; this task adds student editing on top of them).

## Goal

The teacher can add (name + group), rename and delete students. After each change the table redraws immediately with the data the server answers, without a page reload, and a deleted student's deliveries disappear with them.

## Context

Students live in `data/lliuraments.json` as `{ id, name, group }` with auto-incrementing integer ids. Deleting a student cascade-deletes their deliveries (PLAN.md, Data model). Every write goes through the API: the page never edits the JSON itself. A successful write answers `200` with the full updated snapshot, which the page re-renders; a failure shows a visible message instead of failing silently.

## Do not

- No practice management (add/edit/delete practices): that is T03.
- No delivery marking or undoing (clicking cells, date pickers, undo buttons): that is T04 and T05.
- No summary columns (counts, percentages, days remaining): that is T06.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** `POST /api/students` with body `{ "name": string, "group": string }` creates a student with the next integer id; `PUT /api/students/:id` with the same body replaces that student's `name` and `group`; `DELETE /api/students/:id` deletes the student and every delivery whose `studentId` is that id. A successful write answers `200` with the full updated `{ "practices": [...], "students": [...], "deliveries": [...] }` and persists it atomically (temp file + rename). A malformed body — missing, empty or non-string `name` or `group` — answers `400`; an unknown `:id` in `PUT`/`DELETE` answers `404`; both with `{ "error": "..." }` and no change to the data file.
2. **Logic.** `webs/lliuraments.js` exports `validateStudent({ name, group })`, returning `null` for a valid payload (both fields non-empty trimmed strings) or a short English error string, and `removeStudent(data, studentId)`, returning a new `data` object with that student and all their deliveries removed (original object untouched). `server.js` uses these functions instead of duplicating the rules.
3. **Page.** `webs/index.html` gains, after the table, a `section` whose `h2` is `Gestió d'alumnes` with one form per purpose and no `style` attributes: an add form with `label` `Nom`, `label` `Grup` and a `button` `Afegeix alumne`; and on every student row a text-only `button` `Edita` (turns the row into name/group inputs with buttons `Desa` and `Cancel·la`) and a visually distinct text-only `button` `Esborra` that first asks for confirmation with the exact message `Segur que vols suprimir l'alumne <nom>?` before calling `DELETE`. After any successful action the table redraws from the server's answer without a reload; on failure the page shows the server's error or `S'ha produït un error. Torna-ho a provar.`; deleting with no deliveries shows no special message, and an empty student list shows `Encara no hi ha cap lliurament.`.
4. **Tests.** `npm test` passes. `tests/lliuraments.test.mjs` covers `validateStudent` (valid, empty name, empty group, non-string) and `removeStudent` (student removed, their deliveries cascade, other students' deliveries untouched, input not mutated). `tests/api.test.mjs` covers `POST /api/students` (200 + new student in the snapshot), `PUT /api/students/:id` (200 + renamed), `DELETE /api/students/:id` (200 + cascade of that student's deliveries), `400` on a malformed body for POST and PUT, and `404` on an unknown id for PUT and DELETE; every test runs against `createServer(tempCopy)` on port 0 and never writes the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: `validateStudent({ name: "Maria Puig", group: "2DAM" })` → `null`; `{ name: "", group: "2DAM" }`, `{ name: "   ", group: "2DAM" }`, `{ name: "Maria" }` and `{ name: 42, group: "2DAM" }` → error string. `removeStudent(fixture, 1)` removes student 1 and only its deliveries, and the fixture object is unchanged afterwards.
- `tests/api.test.mjs`: POST valid → `200`, snapshot contains the new student with `id = max+1`; POST `{ "name": "" }` → `400` with `error` key and file unchanged; PUT on id `999` → `404`; DELETE on a real id → `200` and no delivery keeps that `studentId`; DELETE on id `999` → `404`. Servers are closed after each test.
