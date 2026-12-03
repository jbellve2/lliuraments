---
description: Run the spec driven loop for the first pending task in docs/tasks.json
agent: orchestrator
---

Run the delivery loop for one task. You coordinate only: you never write product
code yourself, and you are the only role allowed to update `docs/tasks.json`.

1. Read `docs/tasks.json` and take the first task whose `"status"` is `"pending"`,
   in array order. If there is none, say so and stop.
2. Pass the `programmer` subagent only this task's `title` and its
   `acceptanceCriteria`. Nothing else: no other tasks, no shared context, no
   extra scope. If the task changes how anything looks or is read on screen,
   tell it to load the `project-design` skill first.
3. Do not skip tasks and do not implement more than one task per run. Keep the
   changes small.
4. When the programmer reports, pass the task and the list of changed files to
   the `reviewer` subagent and ask it to load the `code-review` skill, plus
   `project-design` when the task touched presentation, to verify every
   acceptance criterion, and to run `npm test` and paste the output.
5. If every acceptance criterion is met and `npm test` is green, change only this
   task's `"status"` to `"done"` and write `docs/tasks.json` back. Otherwise leave
   it `"pending"` and report what is still missing.

Never mark a task `"done"` while any acceptance criterion is unverified or while
`npm test` fails or was not run.
