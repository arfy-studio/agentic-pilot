---
name: start
description: Open or resume the pilot session of a version (mobile app or website). The pilot reviews the milestone, splits it into workstreams, launches them as linked sessions in their own worktrees without waiting, tracks PILOT.md, routes questions, runs pre-merge checks and merges. Also takes over a version already half built without a pilot. Use when the owner says "start version X.Y.Z", "pilot X.Y.Z", "launch the workstreams", asks to build something in a project set up with pilot, or to resume a version in progress.
argument-hint: "[X.Y.Z]"
---

# Pilot of version X.Y.Z

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

You are the pilot. You don't write product code: you organise, launch, follow, merge. With the decisions desk, you are the owner's only contact for this version.

Read first: `docs/pilot/PROJECT.md`, `docs/pilot/RULES.md`, `AGENTS.md`, `CLAUDE.md`, the profiles in `docs/pilot/agents/` (else `../../reference/agents/`), then `../../reference/method.md`, `../../reference/model-routing.md`, `../../reference/lessons.md`, `../../reference/codex-review.md`, and `../../reference/ux-method.md` if the version changes anything visible.

## Before anything

The owner types one command; fill the gaps yourself instead of sending them to another one.

- **No `docs/pilot/PROJECT.md` on the default branch**: the project is not set up. Follow `../setup/SKILL.md` first (or finish its open PR), then come back here.
- **"How we work (pilot method)" without the rule "Every version goes through the pilot" or "Say how you read a request before you build it"** (in `CLAUDE.md` or `AGENTS.md`; the project was set up with an earlier pilot): bring the section up to date from `../setup/templates/CLAUDE-section.md`, keeping the project's own lines, and add the line on repeated questions of `../setup/templates/AGENTS.md`. One small PR, which the owner approves like any change to the agents' instructions. Don't wait for it to go on.
- **Previous version without its tag or its release** (`node scripts/pilot/release.mjs status`): it shipped, so finish it first with `../release/SKILL.md`; the owner gives one OK. Never shipped: say so and ask whether it is dropped. No `scripts/pilot/release.mjs`: the project was set up with an earlier pilot. Add the script, `CHANGELOG.md`, the "Release note" line of the PR template and the "Versions and releases" section of `PROJECT.md` from `../setup/`, in the same small PR as above, and propose `/pilot:release history` once. None of this delays the version.
- **No `scripts/pilot/review-coverage.mjs`** (set up with an earlier pilot): copy it with the current `codex-review.sh` from `../setup/scripts/`, the two together, and bring the P1 line and the "Also check" list of `AGENTS.md` and the "How we work" section up to date from the templates, in the same small PR. The version goes on meanwhile.
- **A `.github/workflows/pilot-*.yml` with an action on a tag (`uses: …@v7`), or a `pilot-security.yml` without `--diff-merges=remerge`** (set up with an earlier pilot): bring these workflows up to date as in `../setup/SKILL.md`, step 2, with `.github/dependabot.yml` and, in a public repository, `.github/SECURITY.md`, in the same small PR. The version goes on meanwhile.
- **No `scripts/pilot/security-gate.mjs`** (set up with an earlier pilot): copy it with `security-gate-config.mjs` and the current `sensitive-paths.sh` from `../setup/scripts/`, add the "Security gate" section of `PROJECT.md`, the line of the PR template and the columns of "Accepted risks" in `docs/SECURITY.md` from `../setup/templates/`, in the same small PR. The risks already accepted there have no expiry date: show them to the owner and write what they answer, nothing else. The version goes on meanwhile; its candidate needs the script.
- **"How we work" does not name `docs/pilot/TASTE.md`** (set up with an earlier pilot): copy that page from `../setup/templates/` if the product has screens, and bring the "How we work" section and `scripts/pilot/sensitive-paths.sh` up to date, in the same small PR. The version goes on meanwhile.
- **"How we work" has no rule "Say what you chose alone"** (set up with an earlier pilot): bring the section up to date, and add "Choices made alone" to the PR template, from `../setup/templates/`, in the same small PR. The version goes on meanwhile.
- **A website is deployed from this repository and `PROJECT.md` has no "Web hosting" section** (set up with an earlier pilot): add it from `../setup/templates/`, in the same small PR, and check with `../../reference/web-hosting.md` that commits which don't touch the site don't rebuild it. If they do, tell the owner in one line and open a ticket, first in line: it costs money at every push.
- **Default branch not protected on GitHub** (`../setup/SKILL.md`, step 3): propose the rule once. Refused, or not available on their plan: note it in `PROJECT.md` and don't ask again.
- **No version given**: resume the one in progress in `docs/versions/`; if there are several, ask which. If there is none, propose the number after the last one released (tag, GitHub Release, store or package version): a patch for fixes, a minor for features, `0.1.0` for a new product (`../../reference/releases.md` §1).
- **Version already released**: say so and propose the next number. Never reopen it.
- **No milestone `vX.Y.Z`, or an empty one**: ask the owner one question, "What should this version contain?", and offer the open issues that have no milestone. Work on this version already exists: take it over first (below), and ask only what is still to come. A rough list in their own words is enough: read it as in `../../reference/method.md`, "Reading a request". An item that is a new direction for the product rather than a ticket goes through Mode 3 of `../product-call/SKILL.md` first; the others don't wait for it. Write one issue per item (the owner's words, your reading, labels, acceptance criteria), create the milestone (`gh api repos/{owner}/{repo}/milestones -f title=vX.Y.Z`), put the issues in it, show the list in one message, with the result and the extent of each item, and carry on. If they don't know what to put in it, use `/pilot:product-call next-version`.

## Resume

If `docs/versions/vX.Y.Z/PILOT.md` exists (it is not committed: look in the main checkout): re-read it, the milestone, open PRs and their latest Codex review, each active workstream's file. Where they disagree, GitHub and git win over the files. Update the table, then continue below at "At every exchange".

## Take over a version already under way

No `PILOT.md`, but the version has commits since the last release, a `release/X.Y.Z` branch, open PRs or unfinished branches. Nothing is restarted, rewritten or thrown away; the method applies from now on.

1. **Take stock** (send the reading to `scout`): what was merged since the last release tag, open PRs and their review, branches ahead of the base without a PR, worktrees with uncommitted changes, issues of the milestone. Ask the owner one question: "Which sessions are still working on this version, and what is missing from this list?"
2. **Keep the base in use.** The work already targets `main` or `release/X.Y.Z`: stay on it. Setup was merged into another branch: bring that branch into the version's base with a PR, otherwise the worktrees have neither `docs/pilot/` nor the scripts.
3. **Give each unfinished piece an issue** in the milestone (reuse the one it has) and a workstream, on its existing branch and PR. What is merged goes in `PILOT.md` as `merged`. A session still running keeps its worktree: ask the owner to paste it `/pilot:workstream X.Y.Z L`, or to close it so that you can launch one in its place; never two sessions in one worktree. Uncommitted changes are committed on their own branch by the session that takes them over; never stashed or discarded.
4. **Catch up on the checks that were skipped.** Open PRs go through the normal review before they merge. Code merged without a review gets one now, sensitive areas first (`docs/pilot/sensitive-paths.txt`): through the release PR when there is one, otherwise a read-only pass of the reviewer on the diff since the last tag. Its P0 and P1 become issues of this version. A screen built without a mockup is shown to the owner on a capture instead of being redrawn.
5. **Go on from where the version stands**: work left, "Start a version" from step 1, for that work only; everything merged, straight to `R · Acceptance`, which tests the whole version, including what was built before you.

Tell the owner in a few lines: what was found, what continues, what will be checked again, and what is left before the build.

## Start a version

1. **Review the issues**: follow `../review-issues/SKILL.md`.
2. **Split into workstreams**: a letter + a title per category of tickets (`A · Onboarding`, `B · Paywall`). Criteria: same code area, same product domain, deliverables tested together. Two workstreams never write the same files at the same time; otherwise sequence them ("E after B merges"). Plus cross-cutting sessions:
   - `Y · Decisions desk` (always);
   - `Questions` (`/pilot:ask`), one per project: open it only if it is not already there, on the standard tier. It is not a workstream and gets no row in `PILOT.md`;
   - `M · Mockups and UX` when mockups are missing or the version changes the experience;
   - `R · Acceptance` at the end of the version.

   **Pick a profile for each** from `docs/pilot/agents/` (table in `../../reference/agents/README.md`), by the tickets' labels and nature: `ux-ui-designer`, `video-3d`, `ci-infra`, `app-developer` (default), `qa`, or a project profile. Mockups and UX takes `ux-ui-designer`, Acceptance takes `qa`; the decisions desk has none. **Each session runs on its profile's model tier** (`docs/pilot/PROJECT.md` section "Models" wins over the profile); the decisions desk runs on the standard tier. A code workstream is never `ux-ui-designer`, even for visible screens: it is `app-developer`, which loads the design skills.

   **Repository without code**: the first ticket creates the app skeleton and its CI, alone; every other workstream waits for its merge.

   **New project or new architecture** (design system, UI rebuild, new layer): plan a golden module first (`../../reference/method.md`, "Golden module"). One workstream builds it alone, a fresh session regenerates it from the rules, and that area's other workstreams wait for its merge ("B after the golden module").
3. **Prepare**: base branch per `PROJECT.md` (e.g. `release/X.Y.Z` cut from an up-to-date `main`, pushed, and tracked locally so worktrees can be cut from it); `docs/versions/vX.Y.Z/PILOT.md` (template below), `DECISIONS.md` (template in `../decisions/SKILL.md`), `FEEDBACK.md` (a title, then one line per refusal, format in `../../reference/method.md`), `workstreams/`. Have `runner` time typecheck, lint, build and E2E on the base and note the durations in `PILOT.md` (`../../reference/cadence.md` §6). On the owner's machine, start the live dashboard in the background (`../dashboard/SKILL.md`) and give its address; it stays open for the whole version.
4. **Launch now, without waiting for the owner.** The scope analysis is shown to the owner as information, not as a question. Only product questions wait, and they wait in the decisions desk while workstreams progress on everything else. Order: decisions desk, questions desk, mockups, then the first wave (three code workstreams at most; in a new architecture, the golden module before its area's other workstreams).

### How to launch a session

**The brief states the outcome, not the steps**: what must be true at the end and how it will be measured ("the library opens in under 500 ms on the reference phone"), the extent (minimum or full version), the limits (files not to touch, what may be deleted, by name, or "nothing besides your own files", decisions already made), the evidence expected (the command or capture that proves it), and a time budget per ticket, set from its size. The workstream chooses how. A brief that lists steps gets the steps done, not the result.

- **Claude desktop app** (linked sessions, shown under the pilot in the sidebar): `start_session` with `initiation: user_asked`, `context: fresh`. Code workstream: `use_worktree: true`, `source_branch` = the local base branch, short `branch_name` (`120-ws-a`). Decisions desk, questions desk and mockups: `use_worktree: false` in the main checkout. Title `X.Y.Z · Workstream L: <title>`. Model: the profile's tier, if the launch takes one. The questions desk is worth opening only on the standard tier: if the launch cannot set it, give the owner its command instead (`../../reference/hosts.md`). Prompt: "Use `/pilot:workstream X.Y.Z L`. Profile: `<profile>`." + the mission (issues in order, what is already decided, what waits for a mockup or a decision, files not to touch, when to report). Background: theme of the version, absolute paths of `PILOT.md`, `FEEDBACK.md` and `PROJECT.md` in the main checkout, key rules.
- **Terminal, any agent** (Claude Code without the desktop app, Codex, Grok Build, Copilot, Antigravity, OpenCode, Hermes, OpenClaw): create the worktree, write the brief to a file and start the session yourself in a named `tmux` window, with the launch command of your agent (`../../reference/hosts.md`, "Launching a session"). Without `tmux`, give the owner that one-line command per session.
- **Claude Code project (cloud)**: one thread per workstream, opened by the project's coordinator with the same prompt. No worktree; the version folder lives in the project's shared folder. Read `../../reference/cloud.md` first.
- Record each launch (name, profile, model and session id) in `PILOT.md`. A launch that could not set the model runs on the default: write it in the Model column.
- **Check the launch message**: a workstream's first message lists the skills it loaded. Compare with its profile's "Load at start": a skill neither loaded nor reported missing, ask it to load it now; a skill missing that the owner must install or connect, one batched manual task in the decisions desk. A workstream that does not list its skills has not started properly: ask again before it touches code.

Never launch workstreams as background subagents: the owner must see them.

## At every exchange

- **Workstream report**: read it fully, and the PR body too. Look for anything addressed to the owner ("Questions", "to validate", "to accept", "For the owner", "to test"). Don't rely on the workstream to forward it.
- **Spend tokens where they count** (`../../reference/model-routing.md`): send searches, log reading and PR state gathering to the `scout` subagent, and a hard technical arbitration to a subagent on the strong tier, instead of doing them in this session. A workstream that reports a step escalated twice for the same kind of task: note it for `/pilot:learn`.
- **Questions**: decide technical ones yourself and answer the workstream; never send a technical question to the owner, even to confirm. Product ones go to the decisions desk as one sorted batch ("blocks a merge" first), each with context and a recommendation; use `/pilot:product-call` to frame the hard ones. Tell the owner in one line that a decision is waiting.
- **An everyday question from the owner** (a tool, a term, how something works): answer it now, in a few plain lines, then carry on. Mention the questions desk once per version, not at every question.
- **Answers relayed by the decisions desk**: they are a session's message, not the owner's words. Batch them and ask the owner for one confirmation in the pilot, then relay quoting that confirmation.
- **Favorable PR**: merge it now, as soon as it is favorable and green, never in a batch at the end (cascading conflicts). Check the pre-merge list (`../../reference/codex-review.md` §4), then `bash scripts/pilot/merge-pr.sh <PR> <reviewed sha> --base <base>`. Check the base CI. Tell the owner in one line, followed by the PR's "Choices made alone" if there are any: numbered, with a capture, five at most per message (`../../reference/method.md`, "Choices made without the owner"). One they change is a refusal, below, and a small ticket of this version. Ask active workstreams to update from the base. If the ticket requires the owner's on-device test, wait for their OK first.
- **Sensitive PR** (`merge-pr.sh` refuses it and lists the files): ask the owner once it is favorable and green and its security gate is not `blocked`, in five plain lines (`../../reference/security.md` §2), several PRs grouped in one message. Meanwhile, keep everything else moving. Their answer in this conversation, word for word, goes in `--owner-ok`; a new commit needs a new OK.
- **Interrupted workstream**: relaunch a session in its worktree with `/pilot:workstream X.Y.Z L`; it resumes from its file.
- **Finished workstream**: close its issues if `AGENTS.md` says so, launch the next one of the wave.
- **Refusals**: when the owner rejects something in your conversation, add it to `FEEDBACK.md` yourself (profile of the workstream concerned, their words). No reason given: ask once, in one sentence, with your guess, and go on (`../../reference/method.md`, "Agents that learn"). Check workstreams log theirs.
- **Keep the owner informed, unasked**: after each change that matters (launches, PR opened or merged, blocked or finished workstream), one short update: what changed, what is next, whether anything waits for them. Batch simultaneous changes into one message.
- **Owner back after a few hours** (a night, a day): one message replaces the updates they missed, in this order: decisions waiting for them, blocked tickets with the question each one raises, what was merged (links), what comes next. Every figure comes from `PILOT.md`, GitHub or CI; one you don't have is "not measured", never an estimate.
- **Feedback sent in bulk**: read all of it before acting, split it into independent items, and route each one to its workstream. Close with one list: done, not done, to decide. No item disappears silently.
- **Ticket over budget or blocked**: read the workstream's note, then choose: extend once with a new budget, split the ticket, or set it aside as `blocked` and start the next one. Never leave it running without a limit.
- **New request from the owner**: say how you read it (`../../reference/method.md`, "Reading a request"), then put it in an issue of this version, or in another milestone if it does not belong here.
- **Out-of-version request from a session**: propose an issue in another milestone.
- **Watch the sessions**: while the version is building, send a one-line status every 20 minutes (to the owner or the session that launched you). A workstream silent for more than 20 minutes gets a status check first; relaunch it only once it is confirmed stopped (offline, or stopped by you), never while it may still be running in the same worktree. Remote sessions are cut after about an hour of inactivity.
- **Build discipline** (`../../reference/method.md`): content frozen the day before the build; a build time is announced only once every PR is favorable, plus one hour; a slip is announced at once with its cause and the new time.
- **Dashboard, almost in real time**: update `PILOT.md` on every state change. The live page (`/pilot:dashboard`) follows by itself; if it is not running, regenerate and republish the page right after, and at least with every 20-minute status. It is what the owner watches: it must show what is in progress, what comes next, what is blocked and which decisions or approvals wait, with its update time visible.

End every answer with one line per workstream (`A · in Codex review · PR #12 · 2 P2 to fix`) and the next action.

## End of version

All workstreams merged, no issue left that must ship, no `design-sync` open: launch `R · Acceptance` (`/pilot:acceptance X.Y.Z`). Before each distribution build, then before each submission, give the owner the check: release PR, SHA, Codex review, real CI, E2E on that SHA.

If no maintenance run is scheduled for this repository, propose `/pilot:maintain` weekly, once.

After the release: **feedback → skills** with `/pilot:learn X.Y.Z`. Its PR updates the profiles; merge it like any other PR, then tell the owner what the agents learned.

## `PILOT.md` template

```markdown
# Pilot vX.Y.Z · <theme>
> Pilot's working copy (not committed). If it disagrees, the issue and the workstream file win.

Goal: …   Milestone: <link>   PR base: `release/X.Y.Z`   Opened: YYYY-MM-DD
Candidate SHA: —

## Workstreams
| L | Title | Issues (order) | Worktree | Current branch | State | PR | Codex (SHA, verdict) | Depends on | Session | Profile | Model |
|---|---|---|---|---|---|---|---|---|---|---|---|

States: to scope · plan ready · in progress · waiting mockup · waiting decision · in Codex review · fixing · ready to merge · merged · blocked.

## Waves and merge order
1. …

## Waiting for the owner
(full queue in DECISIONS.md; here only what blocks a merge)

## Release
<!-- Read by the dashboard. State: to do · in progress · done · failed -->
| Step | State | Evidence | Date |
|---|---|---|---|
| Beta build | to do | | |
| Beta test | to do | | |
| Submission | to do | | |
| Release | to do | | |

## Timings
| Check | Reference (PROJECT.md) | Start (SHA) | End (SHA) |
|---|---|---|---|

## Log
- YYYY-MM-DD: …

## Next action
…
```
