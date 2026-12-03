---
name: Code Review
description: Review code changes in the static web app under webs/ (plain HTML, CSS and browser JavaScript). Use when checking a diff or a finished task, verifying acceptance criteria, running the node:test suite with npm test, looking for regressions in existing features, judging readability of markup, styles or scripts, and checking that localStorage is used safely.
---

# Code Review

Use this skill to audit a change in `webs/`, not to rewrite it. The goal is a
verdict on the task, with the smallest useful fixes attached.

## Scope of a review

1. **Acceptance criteria first.** Take the criteria of the task under review and
   judge each one against the code. A criterion is met only when you can point at
   the file and line that proves it.
2. **No regressions.** Re-read what earlier tasks delivered and confirm the
   change did not break it: shared helpers, shared CSS classes, the data shape
   other views read, and any filter or export that reads the same state. Run
   `npm test` from the project root and read the failures one by one; a red test
   that predates this change is still a red test.
3. **Simple and readable.** Plain HTML, CSS and browser JavaScript only. Flag any
   framework, bundler, package installed into the project, generated asset, or
   build step. Then judge clarity: short functions, names that say what the thing
   is, no duplicated blocks, no dead code, no abstraction with one caller.
4. **Safe localStorage.** See the checklist below.

## Pure logic and its tests

- `webs/lliuraments.js` is one ES module. Its pure functions must stay pure: no
  `document`, no `window`, no `localStorage`, no `fetch` inside one, and no DOM
  or `fetch` call that runs while the module is merely imported — that is what
  lets `tests/lliuraments.test.mjs` import the file at all. If the page's DOM
  code has bled into the logic, or a function reaches for a global, a
  hard-coded path or a module-level cached array instead of its parameters, that
  is a finding: it cannot be tested with fixture data.
- A new or changed function needs a test in `tests/lliuraments.test.mjs` that
  passes its own fixture array. A test that reads `data/lliuraments.json` from
  disk is coupled to the sample data and breaks the moment that file is edited:
  report it.
- Tests assert on behaviour, not on implementation. `node:test` and
  `node:assert` only — a test framework added to `package.json` is a finding.

## localStorage rules

- Treat `data/lliuraments.json` as the source of truth, loaded with `fetch`.
  `localStorage` holds
  only what the person viewing the page chooses (a chosen filter, a collapsed
  section, a column order). Anything derived from data belongs in memory, not on
  disk.
- Never store personal data: no student names, no DNI, no emails. If a key would
  hold one, it is a finding.
- Always wrap access in `try/catch`: private browsing, a full quota and a blocked
  storage area all make `localStorage` throw. A throw must not blank the page.
- Read with a fallback (`const x = storage.get(key) ?? defaultValue`), never
  assume a stored value is the right shape or still valid.
- Write through one small helper, not scattered `localStorage.setItem` calls, so
  the key namespace and the version stay in one place.
- Version the key (`lliuraments.filters.v1`) and drop unknown versions instead
  of trusting an old payload.
- Clearing filters must not need a page reload, and clearing storage must never
  delete the source data.

## How to work

- Read the diff (`git status --short`, `git diff`) and the files it touches in
  full. Compare the changed files with the list the implementer reported; an
  undeclared change is a finding.
- Run the page: start a local server, load the page, and exercise the paths the
  task changed, plus one path the task did not touch to prove nothing else broke.
- Run `npm test` before you judge the diff, and again after the page check. Copy
  the real output into the report rather than summarising it.
- Prefer a one or two line fix that removes the defect. Say so plainly when a
  problem is real but out of scope, and leave it alone rather than pulling it
  into this task.

## Report

- `Verdict`: `PASS` when every acceptance criterion is verified, `npm test` is
  green and nothing is broken, otherwise `FAIL`.
- `Criteria`: one line per criterion, `MET` or `NOT MET`, with file and line.
- `Tests`: the `npm test` output, then the pass and fail counts. `not run` with a
  reason when the task changed no logic.
- `Findings`: real problems, most severe first, with file, line and the reason it
  matters. `none` if there are none.
- `Fixes`: the smallest change that clears each finding.
- `Checked`: what you read and ran, so the next reviewer can trust the scope.

## Refactor rules

- Do not rename, reformat or restructure code you did not have to touch.
- Do not split a file, introduce a class, or add a helper "for later".
- Do not add a dependency, a polyfill or a build step to fix a styling or
  layout problem, and do not add a `dependencies` or `devDependencies` entry to
  `package.json` to make a test easier to write.
- Do not fix a second issue in the same pass as the first unless one change
  genuinely needs the other.
- When a file has grown past about 200 readable lines, report it as a risk
  instead of restructuring it.
