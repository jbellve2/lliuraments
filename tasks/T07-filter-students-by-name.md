# T07 · Filter students by name

Depends on: T06 (the table with the `Resum` column and the per-practice headers must exist; this task adds a name filter on top of the rendered table).

## Goal

The teacher can type a name in a filter field and the students table shows only the students whose name contains that text, case-insensitively and in real time. Clearing the field shows every student again; when nobody matches, the page says so clearly.

## Context

GitHub issue #1: "Filtrar la taula d'alumnes pel nom". Filtering is a presentation concern computed on the page from the snapshot already fetched with `GET /api/data`: it adds no route, no server change and no change to `data/lliuraments.json`. The matching rule lives as a pure function `filterStudentsByName(students, query)` in `webs/lliuraments.js` so it can be tested under `node --test`; `main.js` calls it and renders only the returned students, while `Resum` counts (`countByStudent`) and the per-practice headers keep coming from the current snapshot. Filtering never edits or deletes data: emptying the field restores the full table.

## Do not

- No new API route and no change to the existing routes or to the data file: the filter is computed on the page from the snapshot already loaded.
- No change to `Resum` counts, practice headers or any existing summary behaviour; they must stay correct for the students that remain visible.
- No persistence of the filter value and no mutation of the snapshot, the students list or any stored data.
- Do not touch `PLAN.md` or `tasks/`; do not add dependencies or a build step; keep `webs/lliuraments.js` free of DOM code and `fetch`.

## Acceptance criteria

1. **Server.** No new route and no change to any existing route or to `data/lliuraments.json`: `GET /api/data` and the student, practice and delivery routes from T01–T05 keep answering exactly as before, and the filter sends no request.
2. **Logic.** `webs/lliuraments.js` exports `filterStudentsByName(students, query)`, returning a new array with the students whose `name` contains the trimmed `query` as a case-insensitive substring; an empty or whitespace-only `query` returns a new array with all students; no match returns `[]`; the input array and its student objects are never mutated. `main.js` uses this function instead of duplicating the matching rule.
3. **Page.** After the table, `webs/index.html` has a filter field with an accessible Catalan `label` `Filtra pel nom` (an `input` with no form submit button). Typing in the field filters the rendered rows in real time on the `input` event, without pressing any button: rows whose student name contains the typed text (case-insensitive) remain visible and the rest are hidden or omitted; an empty field shows all students again. When no student matches, the page shows the message `Cap alumne coincideix amb el filtre.` in a `role="status"` region and clears it when matches return. The visible rows keep their correct `Resum` cell and the practice headers stay correct; clearing the filter restores every row without a reload. The control follows the project's design and accessibility rules (visible label, keyboard operation, readable at mobile width).
4. **Tests.** `npm test` passes, with every test written for T01–T06 still green. `tests/lliuraments.test.mjs` covers `filterStudentsByName`: case-insensitive substring match, partial and full-name matches, empty and whitespace-only query returning all students, query with no match returning `[]`, and the input fixture remaining unchanged. `tests/api.test.mjs` gains no new route tests — this task adds no route — and its existing suites keep passing against `createServer(tempCopy)` on port 0 without touching the real `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs`: with a fixture of students `[{ id: 1, name: "Maria Puig", group: "2DAM" }, { id: 2, name: "Joan Serra", group: "2DAM" }, { id: 3, name: "maria López", group: "1DAW" }]`, `filterStudentsByName(fixture, "maria")` returns students 1 and 3 (case-insensitive) and not 2; `filterStudentsByName(fixture, " Puig ")` matches the trimmed query and returns student 1; `filterStudentsByName(fixture, "")` and `filterStudentsByName(fixture, "   ")` return all three; `filterStudentsByName(fixture, "zzz")` returns `[]`; the fixture array and its objects are unchanged afterwards.
- `tests/api.test.mjs`: no new cases; the full `npm test` run (both files) must be green after the change.
