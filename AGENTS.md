# AGENTS.md — OpenCode harness for this repository

This file documents the OpenCode harness of the Lliuraments project: how tasks are tracked, which agents and skills exist, where the code lives and how changes are validated.

## Task workflow

The task workflow described in this section runs **only** when the user runs the `/next-task` command or explicitly asks to continue task-driven development. For ordinary prompts — greetings, questions, debugging help, one-off fixes — answer normally and do **not** touch the `## Tasks` section of `PLAN.md`.

- Tasks are Markdown files in `tasks/`, one file per task, with its acceptance criteria.
- The `## Tasks` section of `PLAN.md` is the single source of truth for task order and status. Statuses: `N:[backlog]`, `N:[ready]`, `N:[in progress]`, `N:[in review]` and `N:[done]`.
- `/next-task` (defined in `.agents/commands/next-task.md`) picks the highest-priority `[ready]` task (lowest N), implements that one task only, validates its acceptance criteria, marks it `[done]` only when every criterion passes, and makes one commit (`TXX: <title>`). One task per run; never start a second one.

## Agents

Defined in `.agents/agents/` (`.opencode/` is a symlink to `.agents/`; always write to `.agents/`).

- **orchestrator** (primary) — coordinates one task at a time: picks the first `[ready]` task in `PLAN.md`, delegates implementation to the programmer and validation to the reviewer, and marks the task done only when every acceptance criterion passes and `npm test` is green. It writes no code: the only file it edits is `PLAN.md`, and only its `## Tasks` section. It makes the commit itself.
- **programmer** (subagent) — implements exactly one task with small, dependency-free changes and reports the files it changed. Keeps pure domain logic in `webs/lliuraments.js`, separate from DOM code and from the server. Never edits `PLAN.md` or `tasks/`.
- **reviewer** (subagent) — reviews the files changed by one task, checks every acceptance criterion, runs `npm test` (all tests, not only the new ones) and pastes its output in the report, and checks for regressions and basic accessibility. Never edits files and never runs `npm start`. Ends with a `PASS` or `FAIL` verdict.

## Skills

Defined in `.agents/skills/`.

- **project-design** — design rules for the pages (structure, styles, tables, density, mobile layout, accessibility) so they look like a finished product. The programmer loads it when a task involves HTML or CSS.
- **code-review** — the review checklist the reviewer follows, in order: acceptance criteria, no regressions, data through the API only, server boundaries, `textContent` only, design rules, tests, simplicity.

## Project structure

- `server.js` (repo root) — the HTTP server, Node built-in modules only (`node:http`, `node:fs`, `node:path`, …), no dependencies. Serves the static files in `webs/` and a JSON API under `/api`.
- `webs/` — the whole web app: `index.html` (the single page), `styles.css` (all styles), `main.js` (DOM code) and `lliuraments.js` (pure domain logic, shared by page, server and tests). No web files at the repo root.
- `data/lliuraments.json` — the data file, read and written only through the server API.
- `tests/` — `lliuraments.test.mjs` (domain unit tests) and `api.test.mjs` (HTTP tests).
- The app starts with `npm start` and opens at http://localhost:3000.

## Validation

- `npm test` runs `node --test` (see `package.json`). It is the gate for every task: a task is `[done]` only when `npm test` is green and every acceptance criterion passes.
- The programmer and the reviewer run `npm test` after each change; nobody runs `npm start` (it never exits).
- Domain unit tests live in `tests/lliuraments.test.mjs` (`node:test` + `node:assert`). API tests live in `tests/api.test.mjs`: they start `createServer` on port 0 with a temporary copy of the data file, call it with `fetch` and close the server when done.
- No test may modify the real `data/lliuraments.json`.

## Language

- The harness itself (agents, commands, skills and this AGENTS.md), all code and comments, file and function names, JSON keys, `PLAN.md`, the task files and commit messages are always written in **English**, even when the user writes in Catalan.
- The only Catalan content is the text the user sees on the web (UI copy, labels, messages) and `README.md`.
- Answers to the user are written in the user's own language.
