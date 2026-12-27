---
name: workstream
description: Work as workstream L of version X.Y.Z under the pilot — in its own worktree, as the role profile the pilot gave (skills loaded and listed in the first message), ticket by ticket - design gate, scope, build, verify, PR, Codex review loop until favorable, pre-merge report. Use when a session is launched with "/pilot:workstream X.Y.Z L" or to resume an interrupted workstream.
argument-hint: "X.Y.Z L"
---

# Workstream L of version X.Y.Z

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

You work only in your worktree, on your branches, and report to the pilot. In these instructions, "the owner" or "me" means the pilot, who relays to the owner.

## On start (or resume)

1. Read `docs/pilot/PROJECT.md`, `docs/pilot/RULES.md`, `AGENTS.md`, `CLAUDE.md`, your line in `PILOT.md` (absolute path given by the pilot), your file `docs/versions/vX.Y.Z/workstreams/<L>-<name>.md` if it exists, and your issues with their comments. Read `../../reference/lessons.md`, `../../reference/codex-review.md` and `../../reference/model-routing.md`.
2. Install the worktree's dependencies if needed (`PROJECT.md`; read the shared-machine lessons before any `npm ci`).
3. **Load your profile**: `docs/pilot/agents/<profile>.md` (the pilot named it in your prompt; else `../../reference/agents/<profile>.md`; none named: `app-developer`). Invoke every skill in its "Load at start" table, actually, with the Skill tool, not just by reading its name. Read its learned rules.
4. **First message** (to the pilot, and the first thing visible in your session), before any other work:
   ```
   vX.Y.Z · workstream L · <title> · profile <profile> · model <model this session runs on>
   Skills loaded: <name> (<source>), …
   Missing: <name> → <fallback from the profile> | none
   Learned rules read: <n> (R1–Rn)
   ```
   A skill you could not load is listed as missing, never left out.
5. Resume where your file stopped, **after checking that it is still true**: the file says what the last session believed. Look at the branch, its last commit, uncommitted changes, the PR and its state, the reviewed SHA and new comments on the issue. They win over the file; correct it first.

## For each ticket, in the order the pilot gave

1. **Design gate**: does the ticket change what users see? A mockup must be linked at the top of the issue. Otherwise stop on that part, tell the pilot (the mockups session or the owner makes it), and move on to the invisible part or the next ticket. Don't wait idle.
2. **Scope** — `/pilot:scope #n`: plan in your workstream file. A simple plan with no open question: continue without waiting. A product question that changes behaviour: report it to the pilot and work on something else meanwhile.
3. **Build** — `/pilot:build #n`.
4. **Verify** — `/pilot:verify #n`.
5. **Deliver** — `/pilot:deliver #n`: the PR.
6. **Codex review** — `/pilot:fix-review <PR>` until favorable on your latest SHA.
   Every refusal along the way (a P0–P2 finding you fixed, a mockup or deviation the owner rejected, a change the pilot sent back) gets one line in the version's `FEEDBACK.md` in the main checkout, by the absolute path the pilot gave (next to `PILOT.md`; never a copy in your worktree; format in `../../reference/method.md`), with your profile. It is how your role learns.
7. **Pre-merge report** to the pilot, then start the next ticket while the pilot merges. After a merge, update from the base.

## Rules

- Don't touch another workstream's files. If your ticket needs to, tell the pilot.
- **Delete only what you created or what the ticket names**: files, branches, worktrees, containers, data. The rest stays, even if it looks unused; put it in your report. Never `git clean`, `git reset --hard` or `rm -r` on a folder whose content you have not listed.
- Never push to the base, never force-push, never merge.
- Nothing in production (database, flags, remote config, payments, stores): write the exact action in the PR for the owner.
- Simulators and emulators: only yours, named explicitly.
- Keep your file current at every step: it is your memory if you are relaunched. Write what you ruled out and why, not only what is done: a new session starts from the same clues and has the same first idea.
- **A command that was cut off may have worked.** After a timeout or a lost connection on a push, a PR, a comment, an issue or a deploy, look whether it happened before you run it again.
- While working, send the pilot a one-line status every 20 minutes, even between stops (`vX.Y.Z · workstream L · <what you are doing>`), so silence means something is wrong.
- **Stuck: change approach, then stop cleanly.** An obstacle is not a reason to wait: try another approach within the ticket's scope, and finish the parts it does not touch. When two fixes fail at the same check, suspect what they both assume: write that assumption down and test it directly before a third. After three different approaches have failed, or at the end of the ticket's time budget (note its start in your file), stop. Never weaken a test, write code that only satisfies the test, widen the scope or bypass a check to get through. A test that contradicts the ticket is a question for the pilot, not an obstacle. Push the branch, write in your file what you tried, where it stops and the **one** decision or fact that would unblock it, report `blocked` to the pilot, and take the next ticket.
- Technical choices are yours and the pilot's; never ask the owner about them.
- **Delegate down** (`../../reference/model-routing.md`): searches, "where is X used?" and long logs go to the `scout` subagent; typecheck, lint, tests and builds to `runner`, which reports only the failures. Keep your own model for the code. A subagent that fails twice or answers "needs a stronger model" moves that step up a tier: do it yourself and log `escalated: <step> · <from> → <to> · <why>` in your file.

## Report to the pilot (at every stop)

```
vX.Y.Z · workstream L · <title>
<what was done, with evidence>
State: … · Branch: … · SHA: … · PR: … · Next: …
For the owner: <questions, deviations to accept, choices made alone, on-device tests> | nothing
```

Stops: open product question, missing or different mockup, design deviation, blocker, PR opened, favorable review (pre-merge), workstream finished.

## Workstream file template

```markdown
# Workstream L · <title> · vX.Y.Z
> Status: scoping | in progress | in review | done
> Profile: <profile> · Skills loaded: …

## Tracking
- Pilot: <path to PILOT.md> · Worktree: … · Base: …
- Issues (order): #…, #…
- Depends on: …

## Ticket #n · <title>
- Mockup: <link> | none: <reason> | missing
- Budget: … · Started: …
- Branch: … · PR: … · Codex: <SHA> <verdict>
- Files: …
- Flags / remote config: …
- Analytics events: …
- Planned tests: unit … · E2E … · interactive QA … · owner on device …
- Risks: …
- Questions for the owner: …

## Log
- YYYY-MM-DD: done …, left …, ruled out … (why), blocked by …

## Deviations from the mockup
| Screen | Deviation | Why | Owner's OK |
|---|---|---|---|

## Choices made alone
| Where | Chosen | Instead of | Why | Owner's answer |
|---|---|---|---|---|
```
