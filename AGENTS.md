# AGENTS.md — OpenCode harness for this repository

This file documents the OpenCode harness of the Lliuraments project: how tasks are tracked, which agents and skills exist, where the code lives and how changes are validated.

## Task workflow

The task workflow described in this section runs **only** when the user runs the `/next-task` or `/run-tasks` command or explicitly asks to continue task-driven development. For ordinary prompts — greetings, questions, debugging help, one-off fixes — answer normally and do **not** touch the `## Tasks` section of `PLAN.md`.

- Tasks are Markdown files in `tasks/`, one file per task, with its acceptance criteria.
- The `## Tasks` section of `PLAN.md` is the single source of truth for task order and status. Statuses: `N:[backlog]`, `N:[ready]`, `N:[in progress]`, `N:[in review]` and `N:[done]`.
- `/next-task` (defined in `.agents/commands/next-task.md`) picks the highest-priority `[ready]` task (lowest N), implements that one task only, validates its acceptance criteria, marks it `[done]` only when every criterion passes, and makes one commit (`TXX: <title>`). One task per run; never start a second one.
- When a task fails validation it goes back to `[ready]` with the reason written on the line below it in `PLAN.md`, and nothing is committed. When it passes, the `[backlog]` tasks that depend on it move to `[ready]`.
- `/run-tasks` (defined in `.agents/commands/run-tasks.md`) runs that workflow in a loop: one task per cycle, `PLAN.md` re-read before and after every cycle, and it stops when no `[ready]` task is left, as soon as a cycle fails, or after the number of completed tasks given as its argument (10 by default). A failed cycle ends the whole loop, not just that cycle.

## Agents

Defined in `.agents/agents/` (`.opencode/` is a symlink to `.agents/`; always write to `.agents/`).

- **orchestrator** (primary) — coordinates one task at a time: picks the first `[ready]` task in `PLAN.md`, delegates implementation to the programmer and validation to the reviewer, and marks the task done only when every acceptance criterion passes and `npm test` is green. It writes no code: the only file it edits is `PLAN.md`, and only its `## Tasks` section. It makes the commit itself, and its only shell commands are `git status`, `git diff`, `git log`, `git add` and `git commit`, run one at a time.
- **programmer** (subagent) — implements exactly one task with small, dependency-free changes and reports the files it changed. Keeps pure domain logic in `webs/lliuraments.js`, separate from DOM code and from the server. Never edits `PLAN.md` or `tasks/`.
- **reviewer** (subagent) — reviews the files changed by one task, checks every acceptance criterion, runs `npm test` (all tests, not only the new ones) and pastes its output in the report, and checks for regressions and basic accessibility. Never edits files and never runs `npm start`. Ends with a `PASS` or `FAIL` verdict.

## Skills

Defined in `.agents/skills/`.

- **project-design** — design rules for the pages (structure, styles, tables, density, mobile layout, accessibility) so they look like a finished product. The programmer loads it when a task involves HTML or CSS.
- **code-review** — the review checklist the reviewer follows, in order: acceptance criteria, no regressions, data through the API only, server boundaries, `textContent` only, design rules, tests, simplicity.

## Project structure

- `server.js` (repo root) — the HTTP server, Node built-in modules only (`node:http`, `node:fs`, `node:path`, …), no dependencies. It serves the static files in `webs/` and the JSON API under `/api`, and it imports the validation and derivation helpers from `webs/lliuraments.js` instead of duplicating them.
- The API: `GET /api/data` (the whole snapshot), `POST`/`PUT`/`DELETE /api/students[/:id]`, `POST`/`PUT`/`DELETE /api/practices[/:id]`, `POST /api/deliveries` and `DELETE /api/deliveries/:studentId/:practiceId`. Unknown ids answer `404`, malformed bodies `400` and a second delivery for the same student/practice pair `409`; any other `/api` path is a `404` in JSON. Static serving is jailed to `webs/`, so `data/lliuraments.json` can never be fetched over HTTP. `createServer` is exported so the tests can build their own server over a temporary data file; run directly, the server listens on `PORT` or 3000.
- `webs/` — the whole web app: `index.html` (the single page), `styles.css` (all styles), `main.js` (DOM code: renders the table, the per-practice headers and the `Resum` column and talks to the API) and `lliuraments.js` (pure domain logic — status derivation, per-student counts, per-practice stats, payload validation, cascade deletes — shared by page, server and tests, imported in the browser as an ES module). No web files at the repo root.
- `data/lliuraments.json` — the data file, read and written only through the server API; the CLI in `cli/` reads it read-only and never writes it.
- `cli/` — a standalone command-line program, separate from the web app: its own `package.json` (private, `"type": "module"`, no dependencies), no web server and no tests. `src/app.js` is the entry point: it loads `settings.env` into `process.env`, takes the question from `process.argv` (`npm start -- "question"`), runs the function-calling loop (at most 5 model calls) and prints the final answer. `src/llm.js` (`callModel`) POSTs the conversation to the OpenAI-compatible endpoint in `OPENAI_BASE_URL` with Node's built-in `fetch`. `src/tools.js` holds the three read-only tools (`get_student_by_name`, `get_student_summary`, `get_pending_practices`), the `TOOLS` map and the `TOOL_DEFINITIONS` array. Settings live in `cli/settings.env` (ignored by git via the `*.env` rule); `cli/settings.env.example` is the committed template.
- `tests/` — `lliuraments.test.mjs` (domain unit tests) and `api.test.mjs` (HTTP tests).
- `tasks/` — one Markdown file per task, `TXX-<slug>.md`, written from the matching feature in `PLAN.md`. T01–T06 exist, one per feature, and all six are `[done]`.
- `package.json` — `private`, `"type": "module"` and no dependencies; the only scripts are `start` (`node server.js`) and `test` (`node --test`).
- `opencode.json` — the OpenCode config: `default_agent` is `build` and `git push*` is an `ask` permission, so pushing always waits for the user.
- `.idea/` — JetBrains IDE state, not part of the app: never edit or copy it, and keep it out of task commits. `.gitignore` covers `.opencode/`, `.secrets/`, `*.env`, `node_modules/`, `.DS_Store` and `keys.env`.
- The web app starts with `npm start` and opens at http://localhost:3000; the CLI starts with `cd cli && npm start -- "question"`.

## Validation

- `npm test` runs `node --test` (see `package.json`). It is the gate for every task: a task is `[done]` only when `npm test` is green and every acceptance criterion passes.
- The reviewer runs `npm test` after each implementation and pastes the output in its report; nobody runs `npm start` (it never exits). The programmer's permissions allow `npm test *`, but subagent shell calls are denied at runtime here, so in practice only the reviewer executes the suite.
- Domain unit tests live in `tests/lliuraments.test.mjs` (`node:test` + `node:assert`). API tests live in `tests/api.test.mjs`: they start `createServer` on port 0 with a temporary copy of the data file, call it with `fetch` and close the server when done. Since T06 the two suites are 38 + 29 tests: a run with fewer tests than before has lost coverage.
- No test may modify the real `data/lliuraments.json`.
- The CLI has no tests: it is validated by running it (`cd cli && npm start -- "question"`) and checking the printed logs (`USER MESSAGE`, `TOOL CALL DETECTED`, `FUNCTION EXECUTED`, `FINAL MODEL RESPONSE`, …) and the final answer.

## Language

- The harness itself (agents, commands, skills and this AGENTS.md), all code and comments, file and function names, JSON keys, `PLAN.md`, the task files and commit messages are always written in **English**, even when the user writes in Catalan.
- The only Catalan content is the text the user sees on the web (UI copy, labels, messages) and `README.md`.
- Answers to the user are written in the user's own language.
