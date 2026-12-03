# AGENTS.md

OpenCode agent harness for this repository. It describes the agents, the skills
and the task loop, and when they are allowed to run.

## Layout

```
opencode.json          project config (model, default_agent, instructions)
AGENTS.md              this file, loaded as project instructions
.agents/               same tree as .opencode/ (`.opencode` is a symlink here)
├── agents/            orchestrator.md, programmer.md, reviewer.md
├── commands/          next-task.md
├── skills/            project-design/, code-review/
└── plugins/           empty
docs/                  docs/tasks.json is the task board
webs/                  the static web app: index.html and lliuraments.js
data/                  data/lliuraments.json, the single data file
tests/                 tests/lliuraments.test.mjs, the node:test suite
```

`webs/index.html` is the only page. Open it through a local server started at
the repository root, so `../data/lliuraments.json` resolves; a `file://` double
click cannot work because `fetch` is blocked there.

## Task loop: when it runs

The task loop runs **only** when you run `/next-task` or explicitly ask to
continue task development, for example "continue", "next task" or "work on the
next task".

Every other prompt is an ordinary request: a greeting, a question about the
code, an explanation, a bug to investigate, a one-off fix. Answer it normally,
stay in the current session and do not open, edit or reorder `docs/tasks.json`
for it. Reading the file to answer a question is fine; changing it is not.

Never start the loop on your own because a task looks easy or because a task
appears to be pending.

## Task loop: what it does

`/next-task` (`.agents/commands/next-task.md`, runs as the `orchestrator`
agent) does one pass:

1. Read `docs/tasks.json` and take the first task whose `"status"` is
   `"pending"`, in array order. If there is none, report that and stop.
2. Hand that single task to the `programmer` subagent: title and acceptance
   criteria only, nothing else.
3. Hand the task and the changed files to the `reviewer` subagent, which
   verifies every acceptance criterion.
4. If every criterion is met, set that task's `"status"` to `"done"`. If not,
   leave it `"pending"` and report what is missing.

One task per run, no skipping, small changes.

## Validation

A task is validated, not just reviewed.

- `webs/lliuraments.js` is one ES module that holds the app logic as pure
  functions, kept separate from the DOM code that renders `webs/index.html`. No
  pure function touches `document`, `window`, `localStorage` or `fetch`, and
  each one takes its data as a parameter, so a test can hand it fixture data
  instead of `data/lliuraments.json`. The page loads it as a module script
  (`src="lliuraments.js"`) and fetches the data file as
  `../data/lliuraments.json`: no bundler, no build step, a flat module graph.
- Tests live in `tests/lliuraments.test.mjs` and use `node:test` and
  `node:assert`. Every function in `webs/lliuraments.js` has a test beside it.
- `package.json` stays minimal: `"type": "module"` and
  `"scripts": { "test": "node --test" }`, with no `dependencies` and no
  `devDependencies`. Tests are run with `npm test`; there is no build step and
  nothing is installed.
- The `reviewer` runs `npm test` and pastes the real output into its report.
- A task is `done` only when `npm test` passes and the reviewer says `PASS`.
  Red or missing tests keep the task `"pending"`.

## Roles

| Agent | Mode | Job |
| --- | --- | --- |
| `orchestrator` | `primary` | Coordinates. Picks the pending task, briefs the other two, and is the only role allowed to edit `docs/tasks.json`. Never writes product code. |
| `programmer` | `subagent` | Implements the one task with the smallest change that satisfies every criterion. Keeps the logic as pure functions in `webs/lliuraments.js` and writes the matching tests in `tests/`. No dependencies, no build step, no files outside the task's `scope`. |
| `reviewer` | `subagent` | Audits the changed files, verifies each acceptance criterion, runs `npm test` and pastes the output, checks the project still runs, checks basic accessibility, and reports `PASS` or `FAIL`. |

A task is `done` only when every acceptance criterion is verified and `npm test`
is green. A partial implementation, or one with no tests, stays `pending`.

## Skills

Load a skill with the `skill` tool, by the ID below.

| Skill | Who uses it | What it covers |
| --- | --- | --- |
| `project-design` | `programmer` (and the `reviewer` when auditing presentation) | Visual and usability standard: simple layouts, enough whitespace, readable type sizes, buttons that are easy to see and hit, coherent colour, status never carried by colour alone. |
| `code-review` | `reviewer` | Audit checklist: acceptance criteria, regressions in existing features, readable HTML, CSS and JavaScript, and safe `localStorage` use. Prefers small targeted fixes over large refactors. |

## Working rules

- Plain HTML, CSS and browser JavaScript only. No framework and no build step.
  `package.json` is a test runner entry point, not a dependency manifest: there
  is no `node_modules`, nothing is installed and `npm install` is never run.
- `docs/tasks.json` is the task board and the source of truth for what is
  finished. Its `"status"` values are `pending`, `in_progress` and `done`;
  change only the status you were asked to change and keep the file valid JSON.
- Keep the file names, folder names, function and variable names and JSON keys
  in English, even when the conversation is in another language.
- Ask before starting a second task while one is still unfinished.
