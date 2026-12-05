---
name: code-review
description: Reviews changes made to this app (plain HTML, CSS and JavaScript plus a dependency-free Node server). Use when reviewing changed files for a task, verifying its acceptance criteria, or checking that nothing previously working broke.
---

# Code review

Review only the files changed by the task under review. Prefer small, targeted fixes over large refactors: when something is imperfect but works and is out of scope, say nothing rather than suggest a rewrite.

## Checklist (in this order)

1. **Acceptance criteria.** Read the task file in `tasks/` and check every acceptance criterion against the diff. A criterion passes only with concrete evidence (file and line, or a test result). A feature that only exists in tests but is not visible on the page does not pass.
2. **No regressions.** Confirm that what already worked still works: callers of changed functions, shared helpers, and the full `npm test` run, not only the new tests.
3. **Data flows through the API only.** The page must fetch and save data exclusively through the server API (`GET /api/data` with `cache: "no-store"` for reads). Any data written into the front-end code (hard-coded lists, mock arrays, literals that belong in the API) is a defect.
4. **Server boundaries.** The server validates everything it receives (type, shape, required fields), answers with the correct HTTP status code (200 with the full updated data on a successful write, 400 for invalid data or malformed JSON, 404 for an unknown route or id, 5xx for its own failures), always with `{ "error": "missatge" }` on errors, rejects bodies over 100 kB, re-reads the data file on every request and writes it atomically (temp file + rename) with no in-memory copy, and never serves files from outside `webs/` — no path traversal, no absolute-path joins that escape the root.
5. **No `innerHTML` with data.** Text that comes from data must be inserted with `textContent` (or `createTextNode` / `insertAdjacentText`). Any `innerHTML` fed with fetched or user-supplied data is a defect, even when it looks escaped.
6. **Design rules.** The page must follow the `project-design` skill: semantic structure, styles only in `webs/styles.css`, CSS variables in `:root`, table density rules, badges with text plus color, labels on controls, and the mobile card layout below 700px.
7. **Tests.** Pure domain logic lives in `webs/lliuraments.js` (an ES module used by page, server and tests, free of DOM and `fetch`). Its unit tests live in `tests/lliuraments.test.mjs`; API tests live in `tests/api.test.mjs` and start `createServer` on port 0 with a temporary copy of the data file. No test may modify the real `data/lliuraments.json`.
8. **Simple, readable code.** Clear names, no dead code, no `console.log` left behind, no speculative abstractions.

## Reporting

- Report each finding as: file and line, what is wrong, why it matters, and the smallest fix that would resolve it.
- Do not propose changes unrelated to the task or to a concrete defect.
- End with an explicit verdict: PASS when `npm test` is green (paste its output in the report), every criterion passes and nothing previously working broke; FAIL otherwise.
