---
name: build
description: Build a scoped issue on its own branch — types, pure logic and tests, components, screens, translations, states, motion with reduced-motion, test IDs, E2E, analytics — in small conventional commits, identical to the mockups. Use after /pilot:scope.
argument-hint: "#issue"
---

# Build an issue

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

- Workstream file status: "in progress". Comment on the issue: "plan ready, in progress".
- Branch `feat/<issue>-<slug>` or `fix/<issue>-<slug>` from the up-to-date base (`PROJECT.md`). Check the branch's PR was not already merged before pushing to an existing branch.
- **Order**: types and schema → pure logic + tests → components → screens → translations (every language) → states (empty, loading, error, offline) → motion and reduced motion → accessibility labels → test IDs → E2E of the journey → analytics.
- **Identical to the mockups.** If you must deviate (platform constraint, a better native component), note it in the file with the reason and before/after captures; the owner accepts it and a `design-sync` issue is opened.
- **A visible detail that nothing settles** (request, mockup, charter, `docs/pilot/TASTE.md`): choose, go on, and write it at once under "Choices made alone" in the workstream file, with the options you set aside (`../../reference/method.md`, "Choices made without the owner").
- No hard-coded user-facing text, colours, fonts, radii or spacing: translations and design tokens only. Layout driven by available space, never by device model.
- Every platform the ticket covers (iOS and Android, or every browser size), unless it says otherwise.
- **Several platforms**: read `docs/pilot/DEVIATIONS.md` (if it exists) before changing a shared behaviour, and leave the recorded differences alone. Never carry an internal optimisation from one platform to another without measuring it on the target. A new deviation, once decided, is recorded there in the same PR (missing file: create it from `../setup/templates/DEVIATIONS.md`).
- **No silent bypass**: a lint, type, boundary or test exception carries `pilot-exception(#issue, until YYYY-MM-DD): <reason>` (`../../reference/codex-review.md`, "Expiring exceptions"). Fix the cause first; the exception is for what cannot be fixed in this ticket.
- **Replace, don't add beside**: a new helper, component or API that replaces an old one moves every caller and deletes the old one in the same PR. Too big for one PR: the last PR of the stack deletes it, with its issue open from the start. The next agent copies whatever it finds, the old way and "temporary" workaround comments included.
- **Delete only what the ticket names or what you replaced**; list the deleted files in the PR.
- **Solve the problem, not the test**: no tested value written in the code, no branch for the test environment. A test you cannot satisfy honestly goes to the pilot.
- Small conventional commits; the project compiles at every commit.
- Every 30–45 minutes, or before the context gets long, update the workstream file's log and read the ticket's acceptance criteria again: is the work still going there?
- Missing or contradictory information: question in the file, tell the pilot, keep going on another part.
- When everything is built: `/pilot:verify`.
