# The method in one page

The golden rule: **mockup first for anything visible, one PR per ticket, a favorable Codex review on the latest SHA before any merge, and evidence before announcing anything.**

## Roles

| Who | Does | Never does |
|---|---|---|
| **Owner** (you, the human) | decides product and priorities, validates mockups and design deviations on animated previews, tests on real devices when a ticket asks, signs in to their own accounts, approves the SHA to build, submit and tag | write code, open or merge PRs, run reviews or scripts |
| **Pilot** (one session per version) | reviews the issues, splits the version into workstreams, picks each one's profile, launches them on its own, decides technical questions, keeps the owner informed, merges ready PRs, keeps the scope | write product code |
| **Workstream** (one linked session per category of tickets, in its own git worktree, started with a role profile) | loads its profile's skills and lists them in its first message, scopes, builds, tests, opens the PR, runs the Codex review, fixes until favorable, logs every refusal, reports to the pilot | merge, touch another workstream's files, talk product with the owner directly |
| **Decisions desk** (linked session) | puts **one** decision or manual task at a time in front of the owner, with context and a recommendation, and reports answers word for word | decide for the owner, mix two topics |
| **Questions desk** (`/pilot:ask`, a small session on a standard model) | answers the owner's everyday questions in plain words, passes the ones that deserve it to the strong model | change anything, answer a product decision |
| **Mockups / UX** (linked session) | journey audits, experience charter, mockups in the design tool, animated previews, second opinion from Codex | write app code |
| **Codex** (CLI, read-only; or the reviewer named in `PROJECT.md`) | reviews every PR against `AGENTS.md`, numbered P0–P3 findings, re-reviews fixes | build features, merge |

The owner talks to the pilot and the decisions desk, and asks the questions desk anything else. Everything else (code, PRs, reviews, merges, GitHub setup) is the agents' job, without asking.

### Governance: who decides what

**Everything technical is decided between agents**: architecture, libraries, code structure, test strategy, splitting tickets, merge order, how to answer a review finding. A workstream proposes, the pilot decides, Codex reviews; when a workstream and Codex disagree, the pilot arbitrates with evidence. None of it goes to the owner, not even as information to confirm.

The owner is asked only for:
1. **Product decisions**: what the app does, says or looks like, priorities, scope, pricing, legal text.
2. **Authorization clicks on screen**: what only they can do on their own screen or device, such as signing in, accepting a permission prompt, connecting an account or a tool, approving a payment, testing on their own device. Before asking, try to do it yourself (CLI, API, computer use, browser).
3. **Sensitive changes**: a PR that touches sign-in and access, personal data, payments, keys, production and CI, or the agents' own settings. Asked in plain words, on that PR ([`security.md`](security.md)).
4. **Irreversible steps**: production, store submission, publishing, tags and releases. Explicit approval in the conversation, on the version and the SHA.

Workstreams **start without waiting for the owner**: the pilot launches them as soon as the scope analysis is done.

**The pilot informs the owner without being asked.** At each change that matters (workstreams launched, PR opened or merged, a workstream blocked or finished, a version milestone) it sends a short update: what changed, what is next, and whether anything waits for them. Several changes at once make one message, not several. The owner never has to ask "where are we?"; the dashboard answers it too.

## Where things live

- **Project adapter**: `docs/pilot/PROJECT.md` in the repo (template in the `setup` skill). Repo, base branch, merge mode, commands, devices, services, product compass. Read it before anything.
- **Version folder**: `docs/versions/vX.Y.Z/` in the main checkout: `PILOT.md` (dashboard), `DECISIONS.md` (owner queue), `workstreams/<L>-<name>.md` (each workstream's memory). Kept as an uncommitted working copy during the version and synced by a `docs` PR at milestones only (otherwise the reviewer keeps re-reading a dashboard that is always stale).
- **Owner rules**: `docs/pilot/RULES.md`, standing rules the owner gave, each with its date and exact words.
- **Owner's taste**: `docs/pilot/TASTE.md`, what they chose and turned down among mockups, and why, in their words. Whoever draws or judges a screen reads it first.
- **Agent profiles**: `docs/pilot/agents/<profile>.md`, one per role (UX/UI designer, video and 3D, CI and infrastructure, app developer, QA): the skills to load at start, what the role produces and never does, and the rules it learned. Base profiles in `../reference/agents/`.
- **Platform deviations** (more than one platform): `docs/pilot/DEVIATIONS.md`, the differences between platforms that are intended, each with its reason. Read it before changing a behaviour that exists on several platforms.
- **Threat model**: `docs/SECURITY.md`, what the project protects, from whom, the risk level and the risks the owner accepted. It keeps reviews from being either careless or overcautious.
- **Sensitive areas**: `docs/pilot/sensitive-paths.txt`, where a merge needs the owner's OK. What is checked, by what and when a person decides: [`security.md`](security.md).
- **Verification recipe**: `.claude/skills/verify/SKILL.md`, how to start this product and check a change in it. Every session, pilot or not, uses it.
- **Journeys**: `docs/pilot/JOURNEYS.md`, what the product asks its users, where, and the journeys tested from end to end.
- **Feedback log**: `docs/versions/vX.Y.Z/FEEDBACK.md` in the main checkout, next to `PILOT.md`: every refusal of the version, kept like `PILOT.md` as a working copy. Sessions in a worktree write to it by its absolute path (the pilot gives it at launch), never to a copy in their own worktree.
- **Versions**: `CHANGELOG.md` says what each one contains, the README describes the current one, the tag and the GitHub Release `vX.Y.Z` mark the commit that was built: [`releases.md`](releases.md).
- **GitHub**: milestone `vX.Y.Z` = the version; one issue = one PR.
- **Docs tool** (Notion, Docs, wiki): optional, updated on the triggers `AGENTS.md` defines.

The method runs in Claude Code, Codex, Grok Build, GitHub Copilot CLI, Antigravity CLI, OpenCode, Hermes and OpenClaw; what each one calls a session, a subagent or a review is in [`hosts.md`](hosts.md).

In a Claude Code project, sessions run as cloud threads that share no disk: what moves and what stays on the owner's machine is in [`cloud.md`](cloud.md).

## The cycle of a ticket

```
Issue ─▶ Design gate ─▶ Scope (workstream file) ─▶ Code + tests ─▶ Verify ─▶ PR
   ─▶ Codex review ⇄ fixes (until favorable on the latest SHA) ─▶ Pre-merge check ─▶ Merge (pilot) ─▶ Docs
```

## The cycle of a version

```
Review issues ─▶ Scope analysis ─▶ Workstreams (waves of ≤ 3) ─▶ all merged
   ─▶ content freeze (day before the build) ─▶ Acceptance (E2E + QA sheet + interactive QA on the candidate SHA)
   ─▶ pre-build check ─▶ build time announced ─▶ build
   ─▶ beta (TestFlight / Play internal / staging) ─▶ owner tests ─▶ pre-submit check
   ─▶ submit / deploy (owner's explicit OK) ─▶ tag and GitHub Release ─▶ feedback → skills ─▶ frictions feed the next version
```

Between versions, `/pilot:maintain` runs on a schedule: flaky tests, expired exceptions, slow checks, dead code and stale docs, two small PRs at most per pass, through the same review.

Throughout the cycle the pilot keeps the machine's disk under control with `/pilot:disk-cleanup`: at the start of each session, after each merge, before a local native build and at the end of the version. A script removes only what is regenerable and unused, through the cheapest model; the pilot decides the rest for its own workstreams and asks the owner only about other projects.

## Every version goes through the pilot

Once a project is set up, the owner does not have to remember a command. The section that setup adds to the agent's instructions tells any session asked to build something to look for the version in progress, and to open or resume its pilot itself. Leaving the method for one change takes the owner's words, for that change only. A version that began without a pilot is taken over where it stands (`start`, "Take over a version already under way"), not restarted.

It is an instruction, not a lock: an agent can still miss it. Its sign is a pull request with no milestone and no workstream; the pilot or `catch-up` that finds one brings it into the version.

## Reading a request

Owners speak in goals, often long, dictated or half-formed. Filling the gaps is the agents' job, not a form for the owner to complete. The session that receives a request to build, change or fix something answers with its reading, before any ticket or code:

- **Result**: what will be true for the user once it is done, and how we will see it.
- **Extent**: the **minimum** (the smallest change that gives the result) or the **full version** (edge cases, empty and error states, the natural follow-on). Not said: take the minimum, and name in a few words what it leaves out.
- **Missing**: what only the owner has, or "nothing". Go through five points: what it is **for**, the **context** (a capture, the device, a decision taken elsewhere), what the **result** looks like (an example they like), what to **avoid** or was already tried, how to **check** it. Name only the ones that are absent and would change the work.

1. **Look first**: the project, its docs, tickets and past decisions. Never ask for what is written there.
2. **Ask two questions at most, in one message**, each with a recommended answer, and only when the answer would change what gets built. A technical choice is never one of them. For anything else, write the assumption and go on.
3. **It is not an approval step.** Nothing to ask: send the reading and start in the same turn; the owner corrects it if it is wrong. With a question open, start on what does not depend on it. The approvals of "Who decides what" do not change.
4. **Keep it in proportion.** A small, clear request gets one sentence. A list gets one line per item, and two questions at most for the whole list.
5. **The owner's words stay.** The issue opens with their exact words, quoted, then the reading, marked as the agent's; where they differ, the words win. Personal details and secrets are left out, and marked as removed. The result becomes the acceptance criteria. A decision is still recorded word for word, never as a reading.

A new product or a big idea goes further, with Mode 3 of `product-call`.

## Choices made without the owner

A request never settles everything that will be seen. The agent fills the gaps, and the owner should not have to find out by looking. Whoever draws or builds something visible keeps a list of the choices of taste it made alone, and the owner receives it with the result.

- **What goes on it**: what people see, read, hear or feel (layout, wording, colour, motion, tone, what is shown first) and that neither the request, the mockup they validated, the charter nor `TASTE.md` settles. Never a technical choice. A choice that changes what the product does, its price or its promises, or that is hard to undo, is a product decision: it is asked **before**, not listed after. A difference from a validated mockup is a deviation, with its own rule.
- **Noted when it is made**, in the workstream file, or beside the frames for a mockup: what was chosen, the other options really considered, why. A list rebuilt at the end invents its reasons. Nothing else was considered: write "none", never an option made up for the list.
- **Five at most each time the owner is shown something**, the most visible first; several PRs announced in one message share the five. The others stay in the file, and the message says how many. None: say nothing.
- **Numbered, one line each**, with the capture or the preview: `1. <where>: <chosen>. Instead of: <options>. Why: <reason>.` The owner answers with a number and a few words, or not at all.
- **It is not an approval step.** Nothing waits for an answer. Silence is not a yes either: it is never recorded as their taste.
- **A choice they change is a refusal** ("Agents that learn"): fixed, logged in `FEEDBACK.md` with their words, the reason asked once if it is missing. A reason that holds elsewhere reaches `TASTE.md` through `/pilot:learn`, and the same choice is not made again.

## Build discipline

1. **Content freeze the day before the build.** After it, only fixes enter the candidate; anything new goes to the next version.
2. **A build time is announced only once every PR of the build has a favorable Codex review**, plus one hour of margin. Never before.
3. **Merge as you go**: the pilot merges each PR as soon as it is favorable and green, never all of them at the end (late batch merges cause cascading conflicts).
4. **Sessions are watched continuously**: the pilot sends a one-line status every 20 minutes while a version is building; workstreams send one to the pilot at the same pace. The session that supervises another (the coordinator for the pilot, the pilot for its workstreams) checks on it when it is silent for more than 20 minutes, and relaunches it only once it is confirmed stopped (offline, or stopped first), never alongside a session still running in the same worktree. Remote sessions can be cut after about an hour of inactivity.
5. **A slipping time is announced at once**, with the cause and the new time. Never kept until someone asks.
6. **The dashboard is kept current, almost in real time**: it is what the owner watches. The pilot regenerates and republishes it at every state change and at least with every 20-minute status, so it always shows what is in progress, what comes next, what is blocked and which product decisions or approvals wait, with its update time clearly visible. A dashboard older than 20 minutes while the version is building is a fault.

## Tests: what each layer proves

- **E2E proves that it works**: navigation, state kept, nothing crashes. One test per fixed bug, so it cannot come back. E2E does not judge visuals.
- **Default E2E tool: [e2e](https://github.com/e2e-inc/e2e)** (open source, Apache-2.0), one TypeScript API for the web (Chromium, Firefox, WebKit through Playwright) and mobile (iOS simulators, Android emulators, devices). Write exact steps (locators and assertions, no model, no cost) first; use an agent step (`agent.act`) only where a locator is fragile, and commit its replay cache (`.e2e/cache`) so CI replays it without a model call. Agent assertions (`agent.assert`, `waitFor`, `extract`) call the model on every run: keep them out of the per-PR suite. A project that already runs another tool (Maestro, Detox, Playwright) keeps it; `PROJECT.md` names the tool.
- **Chained journeys prove that the screens agree with each other**: one install from first launch to the main screen, where nothing already answered is asked again (`cadence.md` §7, `docs/pilot/JOURNEYS.md`).
- **The QA sheet judges visuals**: before each build, a capture of every screen of the candidate SHA, reviewed by a second look (another session or Codex), sent to the owner before the beta (TestFlight, Play internal, staging).
- **A feature that calls an AI model needs its own cases**, run several times each: the same question can pass once and fail the next time. How to write, run and judge them, and what to keep out of the model's reach: [`ai-features.md`](ai-features.md).
- **A test is a sample, not the goal.** When a test seems wrong or impossible to satisfy, the workstream stops and says so; it never writes code for the test alone.
- **Agents write the scenarios**, never the owner.
- **Exploration tools that drive the simulator like a user** (e.g. Argent) are **off by default**, because they load the machine. Turn one on only for a bug that cannot be reproduced otherwise, or for an exploratory "real user" pass (due before the build when the version changes onboarding, sign-in, payment, a permission or a reminder), and stop it at the end of each pass.

## Agents that learn

Each workstream works as a specialist, and each version makes the specialists better:

1. **Profile**: the pilot gives every workstream a role profile. The profile lists the skills to load at start (for a UX/UI designer: an Apple-style design skill, a design-quality skill, accessibility, a reference library such as Mobbin).
2. **Proof at launch**: the workstream's first message lists the skills it actually loaded, the ones missing and its fallback, and how many learned rules it read. The pilot checks it against the profile before anything else.
3. **Every refusal is logged**: when the owner rejects something, or Codex raises a P0, P1 or P2 that gets fixed, or acceptance finds a bug, the session that received it adds a line to `FEEDBACK.md`: date, profile, source, what was refused (link), why (the owner's words or the finding), the fix.
4. **Feedback → skills** (`/pilot:learn X.Y.Z`, end of version): each reusable refusal becomes a rule in the role's profile, with the example that caused it, after replaying the few that matter most to see that the rule really prevents the mistake, in one PR reviewed by Codex and merged by the pilot. The next version's workstreams start with it. The same kind of refusal seen twice becomes a mechanical check instead of another line of prose.

`FEEDBACK.md` line format: `- YYYY-MM-DD · <profile> · <source: owner | Codex P1.2 PR #n | acceptance> · refused: <what, link> · why: <words> · fix: <what changed>`.

**A refusal without a reason teaches nothing.** When the owner rejects something and does not say why, ask once, in one sentence, with your guess to confirm or correct ("Is it the colours, or too much on the screen?"). Log their answer in their words. No answer: write `why: not said` and go on; never hold the work for it, never log your guess as their reason.

## Enforcement: the strictest check that fits

An agent opens a few files and copies the nearest pattern: a rule written only in prose ends up forgotten. Put each rule at the highest level that can express it:

1. **Types and compiler**: strict mode (TypeScript `strict`, `noUncheckedIndexedAccess`, or the stack's equivalent), explicit APIs that make the wrong call impossible to write.
2. **Module and import boundaries**: UI, business logic and database or backend access kept apart by a rule (`eslint-plugin-boundaries`, `no-restricted-imports`).
3. **Deterministic lint, zero baseline**: a standard or custom rule, with no file of ignored debt. Fix the existing violations in the PR that turns the rule on.
4. **Tests and CI gates**: a blocking regression test or a targeted check.
5. **Codex review and prose** (`AGENTS.md`, profiles, `RULES.md`): the last resort, for what no machine can judge.

A refusal that comes back a second time moves up this list (`/pilot:learn`). An exception to a check carries an issue and an expiry date (`codex-review.md`, "Expiring exceptions").

## Golden module (new project or new architecture)

Parallel workstreams multiply whatever pattern they find. On a new project, a new design system or a rebuilt area, settle the pattern first:

1. **Build one representative module or screen**, alone, in a draft PR. The design gate applies as usual.
2. **Review it in depth**: the owner on what they see and use, Codex on the code. Turn every reusable remark into a rule at the strictest level that fits: types, lint, file structure, interface contract.
3. **Delete it and regenerate it**: close the draft PR unmerged, keep the rules, and have a fresh session rebuild the module from the ticket and the rules alone, in a new PR. If it needs guidance by hand, a rule is missing: add it and regenerate. After two regenerations, the pilot decides whether the pattern is good enough.
4. **Merge the rules and the regenerated module, then launch the parallel workstreams** of that area. Workstreams outside it do not wait.

## Models by task

The strongest models are kept for what decides quality: product code, design, a stubborn bug, the Codex review. Planning, scoping, running tests and reporting run on a standard model; searches, logs, status lines and the dashboard on a light one. Each session is launched on its profile's tier, delegates lookups and check runs to the plugin's `scout` and `runner` subagents, and moves a task up a tier as soon as the smaller model fails twice or gets it wrong. Tiers, the table of who runs on what and the rule for moving up: [`model-routing.md`](model-routing.md).

## Non-negotiable rules

1. **Linked sessions, never hidden agents** for workstreams, each started with a role profile. The owner follows everything in the sidebar. Subagents are for wide reads inside a session.
2. **One topic per session.** An idea outside the version becomes an issue in another milestone.
3. **At most three code workstreams at once**, on separate files. The pilot plans dependencies and merge order.
4. **One PR per ticket**, reviewable in one pass (under ~400 changed lines of code excluding tests and assets). Bigger tickets are split. No "branch must be up to date" rule: merge the base into a PR only on a conflict. Codex: P0/P1 block, two passes at most. Where the time goes and how to cut it: `cadence.md`.
5. **Design gate**: nothing visible is coded without a mockup linked at the top of the ticket. A missing mockup is requested, never invented, never hidden by default.
6. **Merge** only by the pilot, with `merge-pr.sh`, on the SHA Codex reviewed favorably, CI green, deviations accepted, questions answered, the owner's OK on a sensitive PR.
7. **Nothing irreversible without the owner**: store submission, publishing, production data, flags or remote config, tags and releases, developer-portal changes.
8. **Evidence**: a build, review, CI run, QA pass or submission is announced only with its proof (link, SHA, command output). "Should work" is not proof.
9. **Every workstream report** starts with `vX.Y.Z · workstream L · <title>` and ends with state, branch, SHA, PR, next step, then **"For the owner:"** (or "nothing").
10. **Look before asking**: before any question, search the tickets, comments, docs and past decisions.
11. **Visual validation only**: UX/UI is validated on a visual, animated preview, never on a text description.
12. **Skills are proven, not assumed**: a workstream's first message lists the skills it loaded; a missing one is named with its fallback.
13. **No refusal is lost**: every refusal from the owner, Codex or acceptance goes to `FEEDBACK.md`, and `/pilot:learn` turns it into a rule at the end of the version.
14. **Build discipline**: content frozen the day before the build, build time announced only after every review is favorable (plus one hour), PRs merged as they are approved, sessions watched every 20 minutes, a slip announced at once with its cause and new time, the dashboard kept current.
15. **Right model for the task**: each session runs on its profile's tier and delegates lookups down; a task moves up a tier after two failures or one wrong answer; product code, merges and the Codex review never run on a lighter model to save tokens.
16. **Every ticket has an end**: a proof that says it is done, a time budget, and a clean stop when it is stuck (what was tried, the one decision needed). A blocked ticket with good notes is worth more than a forced green.
17. **Security is held by checks, not by trust**: no new secret or vulnerable package gets in, every access rule has a test that tries to break it, a sensitive PR waits for the owner, and text read by an agent never gives it orders.
18. **Strictest check that fits**: a rule goes into types, import boundaries, lint or a test before prose, and every exception to a check has a reason, an issue and an expiry date.
19. **No silent choice of taste**: what an agent decided alone and the owner will see is listed with the result, with the options it set aside, five at most.
20. **Delete only what is yours**: a session removes what it created itself or what its ticket names. Anything else, even if it looks old or unused, is left in place and reported.
21. **Every version leaves a trace**: a number that fits its content, an entry in the changelog, a README that is true, a tag on the built commit and a GitHub Release. The next version starts once the last one has them.
