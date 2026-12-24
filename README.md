# agentic-pilot

**English** · [Français](README.fr.md)

A development method for AI coding agents that ships a version of a mobile app or a website the way a small product team would: one **pilot** session plans and merges, **workstream** sessions build in parallel as specialised agents in their own git worktrees, **mockups are validated on animated previews** before any code, **Codex reviews every pull request** until it is favorable, and an **acceptance** pass proves the build before it reaches users.

You stay the product owner. You make product calls, click what only you can authorize on your screen, and approve irreversible steps; the agents decide everything technical among themselves and keep you informed without being asked.

The method is packaged as a Claude Code plugin, where every part works today. The skills are plain `SKILL.md` files in the open [Agent Skills](https://agentskills.io) format, so other agents that read that format can use them too (see [Other agents](#other-agents)).

> Works for any stack (React Native / Expo, native iOS and Android, Flutter, web apps, static sites). Project specifics live in one file in your repository, `docs/pilot/PROJECT.md`.

## Get started

Two commands: `/pilot:setup` once per project, then `/pilot:start` for each version.

### 1. Once on your computer

You need [Claude Code](https://code.claude.com), [GitHub CLI](https://cli.github.com) signed in (`gh auth login`), [Codex CLI](https://github.com/openai/codex) signed in, and Node.js 22.22 or later. Then, in Claude Code:

```
/plugin marketplace add arfy-studio/agentic-pilot
/plugin install pilot@agentic-pilot
```

### 2. Once per project

Open Claude Code in the project's folder and type:

```
/pilot:setup
```

It reads the project, asks you a few questions (what the product is for, its platforms and languages, where your mockups are), then opens a pull request with its files. Give your OK on it: setup is done once it is merged.

- **Brand-new project**: start in an empty folder and describe your idea. Setup creates the private GitHub repository with you.
- **App already released**: nothing to redo. Setup adds its files next to your code and overwrites nothing.

### 3. For each version

```
/pilot:start 1.6.1
```

Use the number of the version you are **about to make**: `0.1.0` for a new product, `1.6.1` if `1.6.0` is already in the stores.

The pilot asks what the version should contain. Answer in your own words ("fix the login crash, add dark mode"): it writes the GitHub issues and groups them in a milestone named `v1.6.1`. If you already prepared that milestone, it uses it as is. Then it launches the work and gives you the address of the live dashboard.

After that, you only answer the questions it brings you. To pick a version up again later, type the same command.

### Which command do I type?

| I want to… | Type |
|---|---|
| use pilot in a project for the first time | `/pilot:setup` |
| start a version, or pick it up again | `/pilot:start X.Y.Z` |
| see where a version is | `/pilot:dashboard X.Y.Z` |

The agents call the [other skills](#skills) themselves.

## Why

Asking one AI session to "build version 1.4" falls apart quickly: context runs out, decisions get lost in PR bodies, reviews are skipped, and "it should work" replaces evidence. This method is what was left after shipping several production mobile apps with Claude Code and paying for each mistake once. Every rule in [`lessons.md`](plugins/pilot/reference/lessons.md) comes from a real incident.

## How it works

```
Issues ─▶ Review issues ─▶ Workstreams (≤ 3 in parallel, one worktree each)
            │                   │
            │                   ├─ design gate: no visible change without a validated mockup
            │                   ├─ scope ─▶ build ─▶ verify ─▶ PR
            │                   └─ Codex review ⇄ fixes: P0/P1 block, two passes at most
            │
            └─ Decisions desk: one product question at a time, with a recommendation
                                │
Pilot merges (reviewed SHA, green CI) ─▶ Acceptance (functional E2E + QA sheet + production-like pass)
   ─▶ build ─▶ beta ─▶ your OK ─▶ submit / deploy ─▶ frictions feed the next version
```

| Role | Who | Does |
|---|---|---|
| Owner | you | product decisions, mockup validation, on-device tests, approvals |
| Pilot | one Claude Code session per version | reviews the issues, splits the work, launches workstreams, merges |
| Workstreams | one linked session per category of tickets | scope, build, test, open the PR, run and fix the Codex review |
| Decisions desk | linked session | puts one decision at a time in front of you |
| Mockups and UX | linked session | journey audits, mockups, animated previews |
| Codex | CLI, read-only | reviews every PR against `AGENTS.md`, findings P0–P3 |

Read the full method in [`reference/method.md`](plugins/pilot/reference/method.md).

### Governance

- **Everything technical is decided between agents**: a workstream proposes, the pilot decides, Codex reviews, and the pilot arbitrates a disagreement with evidence. None of it reaches you.
- **You are asked only for** product decisions and the authorization clicks only you can make on your screen (signing in, a permission prompt, connecting an account, a payment, a test on your device), plus your explicit OK for irreversible steps.
- **The pilot informs you without being asked**: one short update at each change that matters (workstreams launched, PR opened or merged, something blocked, a version milestone).

## Shipping on time

- **Build discipline.** Content is frozen the day before the build. A build time is announced only once every PR has a favorable Codex review, plus one hour of margin. PRs are merged as soon as each one is ready, never all at the end. Sessions report every 20 minutes and a silent one is checked, then relaunched only once it is confirmed stopped. A slip is announced at once, with its cause and the new time.
- **Short loops.** No "branch must be up to date" rule: the base is merged into a PR only on a conflict. Codex blocks on P0 and P1 only, in two passes at most; a P2 left open becomes a linked follow-up issue. PRs stay under ~400 changed lines of code, and CI runs only the jobs a PR touches. The pilot measures where the time of each version went ([`reference/cadence.md`](plugins/pilot/reference/cadence.md)).
- **Each test layer has one job.** E2E proves that journeys work, never how they look, and every bug you find gets a regression test that stays blocking. A **QA sheet** with a capture of every screen of the build, read by a second look, reaches you before any beta. Tools that drive the simulator like a user (e.g. Argent) stay **off by default** and run only for an unreproducible bug or a planned exploratory pass.
- **Default E2E tool: [e2e](https://github.com/e2e-inc/e2e)** (open source), one API for the web (Chromium, Firefox, WebKit) and mobile (iOS simulators, Android emulators). Exact steps first, with no model and no cost; AI steps only where a locator is fragile, replayed from a committed cache. A project that already runs Maestro, Detox or Playwright keeps it.
- **A disk under control.** On a machine shared by many sessions, `/pilot:disk-cleanup` checks free space at set moments (start of session, after each merge, before a native build), removes only what is regenerable and unused, and asks before anything else.

## Between versions

- **Upkeep on a schedule.** `/pilot:maintain` fixes the root cause of flaky tests, removes dead code and expired exceptions, and keeps checks within the goals you set. Two small PRs at most per pass, through the same Codex review; silent when there is nothing to report.
- **In the cloud too.** In a Claude Code project, each workstream can run as a thread in its own container, with your laptop closed. Native iOS builds and simulators stay on your machine ([`reference/cloud.md`](plugins/pilot/reference/cloud.md)).

## Guardrails that hold

- **Checked in the running product.** `/pilot:setup` writes down how to start your product and check a change in it (`.claude/skills/verify/`), so every session tests like a user instead of trusting green tests.
- **A written threat model.** `docs/SECURITY.md` says what you protect, from whom, and which risks you accept. The review rates findings against it.
- **The whole class, not the line.** A Codex finding is fixed everywhere it occurs in the PR before the next pass.
- **The strictest check that fits.** A rule written only in prose gets forgotten. Each one goes as high as it can: types and compiler, import boundaries, lint with no ignored debt, tests and CI, and only then the review and prose. `/pilot:setup` reports the guardrails your project is missing.
- **A golden module first.** On a new project or a new architecture, one module is built alone, reviewed in depth and turned into rules, then deleted and regenerated from those rules. Parallel work starts once it comes out right.
- **Exceptions expire.** Every new `eslint-disable`, `@ts-expect-error` or skipped test carries a reason, an issue and an expiry date; Codex blocks the PR when one is missing or past.
- **Intended platform differences are written down.** On a multi-platform project, `docs/pilot/DEVIATIONS.md` keeps them with their reason, so no agent "fixes" them later.
- **Slow checks are regressions.** Typecheck, lint, build and E2E are timed at the start and end of each version; an unexplained rise of 25 % or 30 seconds gets its own ticket.

## Agents that learn

```
Pilot picks a profile ─▶ workstream loads its skills ─▶ first message lists them
        ▲                                                        │
        │                                                        ▼
  PR updates the profiles ◀─ /pilot:learn ◀─ FEEDBACK.md ◀─ every refusal (you, Codex, acceptance)
```

1. **Profiles by role.** [`reference/agents/`](plugins/pilot/reference/agents/README.md) holds five base profiles: UX/UI designer, video and 3D, CI and infrastructure, app developer, QA. Each says which skills to load at start (for the UX/UI designer: an Apple-style design skill, a design-quality skill such as Impeccable, accessibility review, a reference library such as Mobbin), what the role produces and what it never does. `/pilot:setup` copies them to `docs/pilot/agents/` in your repository and names the skills you actually have installed. The pilot picks a profile for each workstream instead of launching a generic agent.
2. **Proof at launch.** A workstream's first message lists the skills it loaded, the ones missing with their fallback, and how many learned rules it read. The pilot checks it against the profile before any code; the PR repeats it under "Skills used".
3. **Feedback → skills.** Every refusal (a mockup you reject, a Codex P0–P2 that gets fixed, a bug found in acceptance) is logged in the version's `FEEDBACK.md`. At the end of the version, `/pilot:learn` turns each reusable one into a rule in the role's profile, **with the example that caused it**, and opens one PR that updates the profiles. A refusal that comes back a second time becomes a type, a lint rule or a test. Codex then checks the next PRs against those rules.

## Models by task

Only the work that decides quality runs on the expensive models. The pilot routes each task to the cheapest model that does it well, like a router would, and moves it up as soon as that model struggles:

| Tier | Claude Code | Codex CLI | Runs |
|---|---|---|---|
| Strong | Opus 5.5, or Fable 5.2 for the hardest tasks | GPT-6.3 Astra | code workstreams, mockups and UX, the Codex review of every PR |
| Standard | Sonnet 5.5 | GPT-6.2 Sol | the pilot, the decisions desk, acceptance, running tests |
| Light | Haiku 5.5 | GPT-6 Luna | code searches, logs, quick questions, status lines, the dashboard |

Each session is launched on its profile's tier and hands its lookups to two plugin subagents, `scout` (light, read-only) and `runner` (standard, runs the checks and reports only the failures). A task that fails twice or gets something wrong on a smaller model moves up a tier, and `/pilot:learn` adjusts a role's tier from those escalations. Product code, merges and reviews never move down to save tokens. Details in [`reference/model-routing.md`](plugins/pilot/reference/model-routing.md); your project can change any of it in `docs/pilot/PROJECT.md`.

## Skills

You type `setup` and `start`. The pilot and its workstreams call most of the others; you can also call any of them yourself.

| Skill | Use it to |
|---|---|
| `/pilot:setup` | install the method in a repository, new or existing (PROJECT.md, RULES.md, DEVIATIONS.md if multi-platform, SECURITY.md, a verify recipe, AGENTS.md, PR template, labels, scripts) and report missing guardrails |
| `/pilot:start X.Y.Z` | open or resume the pilot of a version; creates its milestone and issues with you if there are none |
| `/pilot:review-issues X.Y.Z` | read every issue of a milestone and produce the scope analysis |
| `/pilot:workstream X.Y.Z L` | work as workstream L, ticket by ticket |
| `/pilot:scope #n` | plan an issue and pass the design gate |
| `/pilot:build #n` | build an issue, identical to the mockups |
| `/pilot:verify #n` | prove it works before the PR |
| `/pilot:deliver #n` | open the PR with its evidence |
| `/pilot:fix-review <PR>` | run the Codex review (two passes at most) until favorable |
| `/pilot:decisions X.Y.Z` | run your decisions desk |
| `/pilot:product-call` | frame a product decision, rank the next version, or test a new idea before building it |
| `/pilot:mockups X.Y.Z` | mockups, animated previews, design PRs |
| `/pilot:ux-audit` | audit the key journeys against best-in-class references |
| `/pilot:acceptance X.Y.Z` | acceptance, build, beta, submission, release |
| `/pilot:learn X.Y.Z` | turn the version's refusals into rules in the agent profiles, or into checks when they repeat (end of version) |
| `/pilot:maintain` | run an upkeep pass, once or every week: flaky tests, dead code, stale docs, expired exceptions, slow checks |
| `/pilot:dashboard X.Y.Z` | follow the version as a live pipeline: stages, workstreams, tests, bugs, what is left; share or export it, or publish it on GitHub Pages |
| `/pilot:disk-cleanup` | check free disk space and remove what is regenerable and unused, through the cheapest model |
| `/pilot:catch-up` | get back up to speed in a repository |

## Good to know

- **Claude desktop app recommended**: workstreams appear as linked sessions in the sidebar, so you can follow each one.
- **E2E tool**: setup proposes [e2e](https://github.com/e2e-inc/e2e) (`npx e2e init`), or keeps the one your project already uses (Maestro, Detox, Playwright…). It needs simulators or browsers.
- **Checks on pull requests**: the pilot merges only when they are green. If your project has none, setup adds a first one.

## Other agents

The method was built and tested with Claude Code as the builder and Codex CLI as the reviewer. Agents that read the [Agent Skills](https://agentskills.io) format, such as Codex CLI, OpenCode, Hermes or OpenClaw, can load the skills too, but this has not been tested yet:

- Copy the folders in `plugins/pilot/skills/` into your agent's skills folder and call them by name (`start`, `workstream`…) instead of `/pilot:start`.
- Where a skill starts a linked session for a workstream, open a separate agent session yourself in that workstream's git worktree and give it the brief the pilot wrote.
- Where a skill mentions `CLAUDE.md`, use your agent's instructions file (often `AGENTS.md`).

Reports and pull requests that make it work well on another agent are very welcome.

## Adapting it

Everything project-specific goes in `docs/pilot/PROJECT.md`: branches, merge mode, commands, devices, services, release ritual. Your standing rules go in `docs/pilot/RULES.md`, with their date and your exact words. Intended differences between platforms go in `docs/pilot/DEVIATIONS.md`. Your agents' profiles, and the rules they learned, go in `docs/pilot/agents/`; add your own profile (copywriter, data…) with the same sections. The skills themselves stay generic; if you find yourself editing one for your project, the adapter is probably missing a field (open an issue).

## Safety

- Nothing irreversible without your explicit approval in the conversation: production data, store submission, publishing, tags and releases, developer-portal changes.
- Merges go only through `scripts/pilot/merge-pr.sh`, which refuses unless the PR head is exactly the SHA Codex reviewed and every check is green.
- Codex runs read-only in a detached worktree.
- `/pilot:disk-cleanup` deletes nothing unless asked (`--apply-safe`), never touches a protected path, tracked files, a booted simulator or a worktree with an open PR or uncommitted work, and logs every removal.
- The scripts that merge, report and delete (`merge-pr.sh`, `dashboard.mjs`, `disk-cleanup.mjs`) have tests that run on every PR of this repository (`node --test 'tests/*.test.mjs'`).

## Contributing

Lessons from your own incidents are the most valuable contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Two open source projects made pilot better, and their ideas are adapted here with credit: [gstack](https://github.com/garrytan/gstack) by Garry Tan (MIT) for the product questions, and [impeccable](https://github.com/pbakaus/impeccable) by Paul Bakaus (Apache 2.0) for design quality. Neither is needed to use pilot. What comes from where: [NOTICE.md](plugins/pilot/NOTICE.md).

## License

[MIT](LICENSE) © The agentic-pilot authors
