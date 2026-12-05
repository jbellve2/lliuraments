# T01 · Read-only table

Depends on: —

## Goal

Start the server with `npm start` and open http://localhost:3000 to see the real tracking table drawn from `data/lliuraments.json`: one row per student, one column per practice, and each cell showing Lliurat, Tard or Pendent. Nothing can be edited yet.

## Context

The data file already exists with its three arrays (`practices`, `students`, `deliveries`); its shape is defined in PLAN.md. Cell status is derived, never stored: no delivery → Pendent, `date <= dueDate` → Lliurat, `date > dueDate` → Tard. The page fetches the snapshot from `GET /api/data` with `fetch` and `cache: "no-store"` and renders it; it never reads the JSON file directly and hard-codes no data. `server.js` exports `createServer(dataFile)` and only listens when run directly (port from `PORT` or 3000), so tests can start it on port 0 with a temp copy of the data.

## Do not

- No write API routes and no editing UI: adding, renaming or deleting students, practices or deliveries belongs to T02–T05.
- No summary columns (counts, percentages, days remaining): that is T06.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies or a build step; `server.js` uses Node built-in modules only.

## Acceptance criteria

1. **Server.** `createServer(dataFile)` (exported from `server.js`, listening only when run directly, on `PORT` or 3000) serves the static files in `webs/` and answers `GET /api/data` with `200` and the full snapshot `{ "practices": [...], "students": [...], "deliveries": [...] }` re-read from the data file on every request, with `Content-Type: application/json`. Any `/api` route that is not `GET /api/data` and any id-shaped path segment answer `404` with the JSON body `{ "error": "..." }`; any path resolving outside `webs/` (including `/../data/lliuraments.json` and percent-encoded variants) answers `404` with the same JSON body and never serves the file. There are no write routes in this task, so no `400` case exists yet.
2. **Logic.** `webs/lliuraments.js` (ES module, no DOM, no `fetch`) exports `deriveStatus(delivery, practice)` — `delivery` is the matching delivery or `null`, `practice` is `{ id, title, dueDate }` — and returns `"on-time"` when there is no delivery, `"on-time"` when `delivery.date <= practice.dueDate`, `"late"` when `delivery.date > practice.dueDate`; and `formatDate(isoDate)`, which converts `"YYYY-MM-DD"` to `"DD/MM/AAAA"`.
3. **Page.** `webs/index.html` shows, in this order: a `header` with the app name `Lliuraments` in an `h1`; a `main` with one `section` whose `h2` is `Taula de lliuraments`, containing the table — one `th scope="col"` per practice showing the title and the due date formatted as DD/MM/AAAA, one row per student whose first cell is a `th scope="row"` with the full name and group, and one data cell per practice whose text is exactly `Lliurat`, `Tard` or `Pendent` (all cell text inserted with `textContent`); and a `footer` with the text `Fet per a l'assignatura de Programació`. While loading, the page shows `Carregant dades…`; if the fetch fails, it shows `No s'han pogut carregar les dades.` instead of a blank page; if the data has no students or no practices, it shows `Encara no hi ha cap lliurament.`.
4. **Tests.** `npm test` passes. `tests/lliuraments.test.mjs` covers `deriveStatus` (pending, on time, late, and the boundary `date === dueDate` → on time) and `formatDate` (day/month/year split, zero padding). `tests/api.test.mjs` covers `GET /api/data` (200 + full snapshot from a temp copy), `404` on an unknown `/api` route, and `404` on a path traversal attempt against `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: `deriveStatus` with `delivery = null` → `"on-time"`; `date < dueDate` → `"on-time"`; `date === dueDate` → `"on-time"`; `date > dueDate` → `"late"`. `formatDate("2026-03-05")` → `"05/03/2026"`; zero-padded parts preserved.
- `tests/api.test.mjs`: `GET /api/data` on a server started with `createServer(tempCopy)` on port 0 → `200`, `content-type: application/json`, body deep-equals the temp copy; `GET /api/no-res` → `404` with `{ "error": ... }`; `GET /../data/lliuraments.json` and `GET /%2e%2e/data/lliuraments.json` → `404` and no file content in the body. Every test closes the server and uses a temp copy; the real `data/lliuraments.json` is never written.
