# agentic-pilot

**English** · [Français](README.fr.md) · [Website](https://pilot.arfy.ca) · [v0.25.1](CHANGELOG.md)

A development method for AI coding agents that ships a version of a mobile app or a website the way a small product team would: one **pilot** session plans and merges, **workstream** sessions build in parallel as specialised agents in their own git worktrees, **mockups are validated on animated previews** before any code, **a second agent reviews every pull request** (Codex by default) until it is favorable, and an **acceptance** pass proves the build before it reaches users.

You stay the product owner. You make product calls, click what only you can authorize on your screen, and approve irreversible steps; the agents decide everything technical among themselves and keep you informed without being asked.

It runs in **Claude Code, Codex, Grok Build, GitHub Copilot CLI, Google's Antigravity CLI (Gemini 4 Neon), OpenCode, Hermes and OpenClaw**, with the same commands and the same files in your repository. The skills are plain `SKILL.md` files in the open [Agent Skills](https://agentskills.io) format. What changes from one agent to another is in [Your agent](#your-agent).

> Works for any stack (React Native / Expo, native iOS and Android, Flutter, web apps, static sites). Project specifics live in one file in your repository, `docs/pilot/PROJECT.md`.

## Why

Asking one AI session to "build version 1.4" falls apart quickly: context runs out, decisions get lost in PR bodies, reviews are skipped, and "it should work" replaces evidence. pilot is what was left after shipping several production mobile apps with Claude Code and paying for each mistake once.

### What it's based on

We didn't start from a blank page. pilot puts to work what engineers who build these agents share in public, and adds what our own releases taught us.

| Who | What they share | What pilot does with it |
|---|---|---|
| **Anthropic**, the creator of Claude Code | [Give the agent a way to check its own work](https://x.com/bcherny/status/2135821789733499201), [state the outcome, not every step](https://x.com/bcherny/status/2135821793848156191), [say what "fixed" looks like and how much you want](https://code.claude.com/docs/en/best-practices), [write down your threat models](https://x.com/bcherny/status/2135821797371326959) | A verify recipe per project, briefs that state the outcome and the proof, a request summed up before it is built, a `SECURITY.md` |
| **OpenAI**, two people on getting more out of Codex | [Keep the instruction file short](https://x.com/ericlim/status/2131515954270236760), [learn from past pull requests](https://x.com/jxnlco/status/2131467510889447474) | `maintain` prunes the instructions, scoping starts with past fixes on the same files |
| **SpaceXSI**, people working on Grok | [A proof is easier to review than a pull request](https://x.com/poteto/status/2109436202554372476), [how Grok for Android was built](https://grok.com/news/how-we-built-grok-android) | Evidence in every pull request, one reference module, the strictest check that fits |
| **Open source** | [gstack](https://github.com/garrytan/gstack), [impeccable](https://github.com/pbakaus/impeccable), [an essay by Armin Ronacher](https://lucumr.pocoo.org/2026/9/7/astra-why/) | Product questions before any code, design quality, a time budget on every ticket |
| **Our own releases** | [`lessons.md`](plugins/pilot/reference/lessons.md) | Rules that each come from a real incident, ours or another team's when the rule says so |

These are summaries, not quotes. pilot is an independent project, and none of these people or companies endorses it. The security sources are listed in [`security.md`](plugins/pilot/reference/security.md).

## Get started

Two commands: `setup` once per project, then `start` for each version. They are written below as in Claude Code; in another agent, only the prefix changes:

| Claude Code, Grok Build, Copilot, Antigravity | Codex | OpenCode, Hermes, OpenClaw |
|---|---|---|
| `/pilot:start 1.6.1` | `$pilot:start 1.6.1` | `/pilot start 1.6.1` |

### 1. Once on your computer

You need [GitHub CLI](https://cli.github.com) signed in (`gh auth login`), Node.js 22.22 or later, your agent, and a reviewer: [Codex CLI](https://github.com/openai/codex) signed in, or another one ([Your agent](#your-agent)). Then install pilot in your agent.

**Claude Code**, inside a session:

```
/plugin marketplace add arfy-studio/agentic-pilot
/plugin install pilot@agentic-pilot
```

To update, in a terminal: `claude plugin marketplace update agentic-pilot`, then `claude plugin update pilot@agentic-pilot`.

**Codex**, in a terminal:

```bash
codex plugin marketplace add arfy-studio/agentic-pilot
codex plugin add pilot@agentic-pilot
```

To update: `codex plugin marketplace upgrade agentic-pilot`.

**Grok Build, GitHub Copilot CLI, Google's Antigravity CLI**, in a terminal:

```bash
# Grok Build
grok plugin marketplace add arfy-studio/agentic-pilot
grok plugin install pilot@agentic-pilot --trust

# GitHub Copilot CLI
copilot plugin marketplace add arfy-studio/agentic-pilot
copilot plugin install pilot@agentic-pilot

# Antigravity CLI (Google)
agy plugin install https://github.com/arfy-studio/agentic-pilot
```

Grok Build (formerly Cursor) also loads the plugins of Claude Code: if pilot is already installed there on the same computer, skip this step. To update: `grok plugin update pilot`, `copilot plugin update pilot`, or the `agy` line above again.

**OpenCode, Hermes, OpenClaw**, in a terminal: download pilot once, then link it into your agent.

```bash
git clone https://github.com/arfy-studio/agentic-pilot ~/.agentic-pilot

# OpenCode
mkdir -p ~/.config/opencode/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.config/opencode/skills/pilot
# Hermes
mkdir -p ~/.hermes/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.hermes/skills/pilot
# OpenClaw
mkdir -p ~/.openclaw/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.openclaw/skills/pilot
```

Link it, don't copy it: the skill reads the rest of the folder. Any other agent that reads Agent Skills works the same way with its own skills folder. Start a new session afterwards. To update: `git -C ~/.agentic-pilot pull`.

### 2. Once per project

Open your agent in the project's folder and type:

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

The pilot asks what the version should contain. Answer in your own words ("fix the login crash, add dark mode"): it writes the GitHub issues and groups them in a milestone named `v1.6.1`. It first tells you, in a line per item, what it understood and how far it will go, and asks two questions at most. If you already prepared that milestone, it uses it as is. Then it launches the work and gives you the address of the live dashboard.

After that, you only answer the questions it brings you. To pick a version up again later, type the same command.

- **No need for a perfect request.** Long, dictated or rough is fine: the agent sums up the result you want, how far to go and what it is missing, then starts unless an answer would change the work. Two things help most: end with "what I want in the end is…", and say "the minimum" or "the full version". Your exact words stay at the top of the issue.
- **You forgot to start the pilot?** Once a project is set up, asking your agent for a change is enough: it opens the pilot of the version, or resumes it, by itself. It is an instruction your agent reads at each session, not a lock; typing the command always works.
- **The version is already half built?** Type the same command with its number. The pilot takes stock of the branches and pull requests, keeps them, reviews what was merged without a review, and carries on from there. Project not set up yet: `/pilot:setup` first, without waiting for the end of the version.

### Which command do I type?

| I want to… | Type |
|---|---|
| use pilot in a project for the first time | `/pilot:setup` |
| start a version, pick it up again, or take over one already under way | `/pilot:start X.Y.Z` |
| see where a version is | `/pilot:dashboard X.Y.Z` |
| get a website found on Google and in AI answers | `/pilot:seo` ([how](#found-on-google-and-in-ai-answers)) |
| ask a simple question without paying for the strongest model | `/pilot:ask`, in a new session ([how](#your-everyday-questions)) |

The agents call the [other skills](#skills) themselves.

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
| Pilot | one session per version | reviews the issues, splits the work, launches workstreams, merges |
| Workstreams | one linked session per category of tickets | scope, build, test, open the PR, run and fix the Codex review |
| Decisions desk | linked session | puts one decision at a time in front of you |
| Questions desk | a small session on a cheaper model | answers your everyday questions |
| Mockups and UX | linked session | journey audits, mockups, animated previews |
| Reviewer | Codex by default, read-only | reviews every PR against `AGENTS.md`, findings P0–P3 |

Read the full method in [`reference/method.md`](plugins/pilot/reference/method.md).

### Governance

- **Everything technical is decided between agents**: a workstream proposes, the pilot decides, Codex reviews, and the pilot arbitrates a disagreement with evidence. None of it reaches you.
- **You are asked only for** product decisions and the authorization clicks only you can make on your screen (signing in, a permission prompt, connecting an account, a payment, a test on your device), plus your explicit OK for sensitive changes and irreversible steps.
- **The pilot informs you without being asked**: one short update at each change that matters (workstreams launched, PR opened or merged, something blocked, a version milestone).

## Shipping on time

- **Build discipline.** Content is frozen the day before the build. A build time is announced only once every PR has a favorable Codex review, plus one hour of margin. PRs are merged as soon as each one is ready, never all at the end. Sessions report every 20 minutes and a silent one is checked, then relaunched only once it is confirmed stopped. A slip is announced at once, with its cause and the new time.
- **Short loops.** No "branch must be up to date" rule: the base is merged into a PR only on a conflict. Codex blocks on P0 and P1 only, in two passes at most; a P2 left open becomes a linked follow-up issue. PRs stay under ~400 changed lines of code, and CI runs only the jobs a PR touches. The pilot measures where the time of each version went ([`reference/cadence.md`](plugins/pilot/reference/cadence.md)).
- **Each test layer has one job.** E2E proves that journeys work, never how they look, and every bug you find gets a regression test that stays blocking. **Chained journeys** go from first launch to the main screen on one install, with different answers and ways to pay, to catch what no single screen shows: a permission asked twice, a paywall after a purchase. A **QA sheet** with a capture of every screen of the build, read by a second look, reaches you before any beta. Tools that drive the simulator like a user (e.g. Argent) stay **off by default** and run only for an unreproducible bug or an exploratory pass, due before the build when onboarding, sign-in, payment, a permission or a reminder changes.
- **Default E2E tool: [e2e](https://github.com/e2e-inc/e2e)** (open source), one API for the web (Chromium, Firefox, WebKit) and mobile (iOS simulators, Android emulators). Exact steps first, with no model and no cost; AI steps only where a locator is fragile, replayed from a committed cache. A project that already runs Maestro, Detox or Playwright keeps it.
- **A disk under control.** On a machine shared by many sessions, `/pilot:disk-cleanup` checks free space at set moments (start of session, after each merge, before a native build), removes only what is regenerable and unused, and asks before anything else.

## Between versions

- **Upkeep on a schedule.** `/pilot:maintain` updates packages with known flaws, fixes the root cause of flaky tests, removes dead code and expired exceptions, and keeps checks within the goals you set. Two small PRs at most per pass, through the same Codex review; silent when there is nothing to report.
- **In the cloud too.** In a Claude Code project, each workstream can run as a thread in its own container, with your laptop closed. Native iOS builds and simulators stay on your machine ([`reference/cloud.md`](plugins/pilot/reference/cloud.md)).

## Guardrails that hold

- **Checked in the running product.** `/pilot:setup` writes down how to start your product and check a change in it (`.claude/skills/verify/`), so every session tests like a user instead of trusting green tests.
- **The whole class, not the line.** A Codex finding is fixed everywhere it occurs in the PR before the next pass.
- **The strictest check that fits.** A rule written only in prose gets forgotten. Each one goes as high as it can: types and compiler, import boundaries, lint with no ignored debt, tests and CI, and only then the review and prose. `/pilot:setup` reports the guardrails your project is missing.
- **GitHub holds the last door.** With your OK, setup turns on a rule on your main branch: no forced push, no deletion, nothing without a pull request whose required checks are green. GitHub refuses it itself, whatever the agent. It covers what is on GitHub, not the files on your computer. For a private repository, it needs a paid GitHub plan.
- **What the reviewer really saw.** An agent can say that it read everything when it did not. The review script compares the changed lines with the reviewer's own log, sends it back once for what it missed, and writes on the pull request what is still unread.
- **Code that does the job, not just the test.** A tested value written into the code blocks a pull request, like a weakened test.
- **Agents delete only what is theirs.** Their own files, or what the ticket names. The rest is reported, not cleaned up.
- **A product with an AI inside gets its own tests.** Real cases, run several times, because the same question can pass once and fail the next time; and the part that reads strangers' text cannot act ([`reference/ai-features.md`](plugins/pilot/reference/ai-features.md)).
- **A golden module first.** On a new project or a new architecture, one module is built alone, reviewed in depth and turned into rules, then deleted and regenerated from those rules. Parallel work starts once it comes out right.
- **Exceptions expire.** Every new `eslint-disable`, `@ts-expect-error` or skipped test carries a reason, an issue and an expiry date; Codex blocks the PR when one is missing or past.
- **Intended platform differences are written down.** On a multi-platform project, `docs/pilot/DEVIATIONS.md` keeps them with their reason, so no agent "fixes" them later.
- **Slow checks are regressions.** Typecheck, lint, build and E2E are timed at the start and end of each version; an unexplained rise of 25 % or 30 seconds gets its own ticket.

## Security, and when you step in

Agents write code fast, flaws included, and they hold your keys while they do it. pilot checks both sides: what they build, and what they are allowed to do.

| | What happens | Who decides |
|---|---|---|
| **Every change** | new secrets and packages with known flaws block the pull request; another agent reviews the code | the agents |
| **A sensitive change**: sign-in, personal data, payments, keys, CI, the agents' own settings | a test tries the forbidden thing and must be refused; the merge script stops until you say yes, and writes your answer on the pull request | you, on five plain lines |
| **Every release**, and each submission or deploy | the security gate checks the exact commit that goes out, whatever the branch, and says what was *not* verified | you, with its verdict |
| **A release with accounts or personal data** | one page: each security rule, its proof, and what was *not* checked | you |
| **A first launch with payments you process, health or children's data** | an outside review, which no agent replaces | a specialist, then you |

- **A pull request cannot soften its own review.** The review rules come from your main branch, and text from strangers (issues, comments) informs the reviewer without giving it orders.
- **Not checked is never "passed".** The [security gate](plugins/pilot/reference/security-gate.md) runs the scanners, then lists what must still be read for your kind of project: app, website, database, AI feature. A missing tool or a skipped check shows as "not verified". A serious finding blocks until it is fixed, or until you accept it in writing, with an expiry date.
- **A playbook and short lists.** [What to protect and why](plugins/pilot/reference/security-playbook.md), with numbered sources, and [one list per moment](plugins/pilot/reference/security-checklists.md): a new repository, every pull request, every release, every month.
- **A written threat model.** `docs/SECURITY.md` says how sensitive the project is, what you protect, from whom, what proves each rule, and which risks you accept.
- **Isolation, agent by agent.** Setup tells you what your agent can reach on your machine, and the command that limits it.

It lowers the risk; it does not make an app secure. The merge script stops an agent that forgets, not one that has been hijacked: for that, protect your main branch on GitHub and isolate the agents. Details, and the public work by Anthropic, OpenAI, SpaceXSI and OWASP it builds on: [`reference/security.md`](plugins/pilot/reference/security.md).

## Agents that learn

```
Pilot picks a profile ─▶ workstream loads its skills ─▶ first message lists them
        ▲                                                        │
        │                                                        ▼
  PR updates the profiles ◀─ /pilot:learn ◀─ FEEDBACK.md ◀─ every refusal (you, Codex, acceptance)
```

1. **Profiles by role.** [`reference/agents/`](plugins/pilot/reference/agents/README.md) holds five base profiles: UX/UI designer, video and 3D, CI and infrastructure, app developer, QA. Each says which skills to load at start (for the UX/UI designer: an Apple-style design skill, a design-quality skill such as Impeccable, accessibility review, a reference library such as Mobbin), what the role produces and what it never does. `/pilot:setup` copies them to `docs/pilot/agents/` in your repository and names the skills you actually have installed. The pilot picks a profile for each workstream instead of launching a generic agent.
2. **Proof at launch.** A workstream's first message lists the skills it loaded, the ones missing with their fallback, and how many learned rules it read. The pilot checks it against the profile before any code; the PR repeats it under "Skills used".
3. **Feedback → skills.** Every refusal (a mockup you reject, a Codex P0–P2 that gets fixed, a bug found in acceptance) is logged in the version's `FEEDBACK.md`. At the end of the version, `/pilot:learn` turns each reusable one into a rule in the role's profile, **with the example that caused it**, and opens one PR that updates the profiles. The few rules that matter most are replayed first on the case that caused them, with and without the rule, to see whether they change anything. A refusal that comes back a second time becomes a type, a lint rule or a test. Codex then checks the next PRs against those rules.
4. **Your taste, in your words.** For a kind of screen that is new to the product, you see two or three directions, pick one, and say in a sentence why the others lose. When you turn something down without a reason, you are asked for one, once. The reasons that last go to `docs/pilot/TASTE.md`, which is read before anything is drawn or judged. You can edit it.
5. **The choices you didn't make.** A request never says everything. With each preview and each merged change, you get the choices of taste the agent made alone: what it chose, the other options, and why. Five at most, never technical ones. Change one with its number and a few words; say nothing and the work goes on.

## Models by task

Only the work that decides quality runs on the expensive models. The pilot routes each task to the cheapest model that does it well, like a router would, and moves it up as soon as that model struggles:

| Tier | Claude Code | Codex CLI | Antigravity CLI (Google) | Runs |
|---|---|---|---|---|
| Strong | Opus 5.6, or Fable 5.2 for the hardest tasks | GPT-6.3 Astra | Gemini 4 Neon, or Gemini 4 Carbon for the hardest tasks | code workstreams, mockups and UX, the Codex review of every PR |
| Standard | Sonnet 5.6 | GPT-6.2 Sol | Gemini Helium | the pilot, the decisions desk, your everyday questions, acceptance, running tests |
| Light | Haiku 5.5 | GPT-6 Luna | Gemini Helium, low thinking | code searches, logs, quick questions, status lines, the dashboard |

Each session is launched on its profile's tier and hands its lookups to two plugin subagents, `scout` (light, read-only) and `runner` (standard, runs the checks and reports only the failures). A task that fails twice or gets something wrong on a smaller model moves up a tier, and `/pilot:learn` adjusts a role's tier from those escalations. Product code, merges and reviews never move down to save tokens. When a new model comes out, `/pilot:maintain models` replays a few of your closed tickets on it before you rely on it, then looks for rules it no longer needs. Details in [`reference/model-routing.md`](plugins/pilot/reference/model-routing.md); your project can change any of it in `docs/pilot/PROJECT.md`.

### Your everyday questions

"How do I connect my site's host to GitHub?" does not need the strongest model. Ask it in the questions desk, a small session that you open once and keep:

```bash
claude --model sonnet "/pilot:ask"
```

The pilot opens it for you when it starts a version; the command for each agent is in [`reference/hosts.md`](plugins/pilot/reference/hosts.md). It answers in plain words, checks the official documentation for anything that changes, and passes a question to the strong model by itself when a mistake would be expensive: production, security, payments, a choice that commits you.

**Don't switch the model of a long conversation for one question.** Each model has its own cache, so the whole conversation is paid again at full price. A separate session avoids that.

## Found on Google and in AI answers

For websites. `/pilot:seo` looks at how your site is doing, from your real search data, and gives five things to do at most, best first. Then it works on one page for one search at a time, and checks once a week what moved.

- **Google's data, for free.** `/pilot:seo connect` links your agent to Search Console, read-only, through Google's own server: which searches show your site, on which page, and in Google's AI answers. Google has not documented that server yet, so an export works too.
- **Nothing invented, nothing mass-produced.** A page needs something the first ten results don't have, and every figure in it is real. A series of near-identical pages is what Google calls spam.
- **It gets better with what you read.** Give it an article with `/pilot:seo source <link>`: it checks each claim against official documentation, then keeps, with your OK, only what holds up.

What we are sure of, what is only common practice, and what we did not keep: [`reference/seo.md`](plugins/pilot/reference/seo.md).

## A hosting bill without useless builds

Your site and your app share a repository? Many hosts rebuild the site at every push, even when only the app changed, and bill each build. In a project that deploys a site, pilot:

- **looks at the real deployments**, because an option that is on may skip nothing;
- **lists what the site depends on**, and proposes the setting that rebuilds it only when one of those files changes. For Vercel the command is ready; Netlify, Cloudflare and Coolify have their own setting;
- **proves both directions**: a change to the app builds nothing, a change to the site is online.

It never touches your hosting account without your OK. Details: [`reference/web-hosting.md`](plugins/pilot/reference/web-hosting.md).

## Versions that can be traced

Which version is out, what is in it, and which commit is it? For each version, pilot keeps four things in agreement:

- **A number that fits its content**: a patch only fixes, a minor adds something, a major asks people to act or relearn.
- **A changelog**, gathered from one sentence written in each pull request, in words your users understand. It also says what was not tested.
- **A README that is true**, corrected before the build, not months later.
- **A git tag and a GitHub Release** on the exact commit that was built, after your OK. A published tag never moves.

The next version starts by checking that the last one has all four. For a product that already has a past, `/pilot:release history` finds the commit of each old version and writes its release; a commit that cannot be proved gets no tag. Details: [`reference/releases.md`](plugins/pilot/reference/releases.md).

## Skills

You type `setup`, `start`, `ask` and `seo`. The pilot and its workstreams call most of the others; you can also call any of them yourself.

| Skill | Use it to |
|---|---|
| `/pilot:setup` | install the method in a repository, new or existing (PROJECT.md, RULES.md, TASTE.md, DEVIATIONS.md if multi-platform, JOURNEYS.md, SECURITY.md, sensitive areas, security checks, a verify recipe, AGENTS.md, PR template, labels, scripts) and report missing guardrails |
| `/pilot:start X.Y.Z` | open or resume the pilot of a version, or take over one already half built; creates its milestone and issues with you if there are none |
| `/pilot:ask` | ask everyday questions (a tool, a term, basic product logic) on a cheaper model, which calls the strong one when needed |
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
| `/pilot:seo` | help a website get found on Google and in AI answers: `audit`, `page <search>`, `weekly`, `connect` (Google's data), `source <link>` (examine an article before using it) |
| `/pilot:acceptance X.Y.Z` | acceptance, build, beta, submission, release |
| `/pilot:release X.Y.Z` | describe a version in the changelog and the README, then create its tag and its GitHub Release; `history` does it for past versions |
| `/pilot:learn X.Y.Z` | turn the version's refusals into rules in the agent profiles, or into checks when they repeat (end of version) |
| `/pilot:maintain` | run an upkeep pass, once or every week: flaky tests, dead code, stale docs, expired exceptions, known flaws, slow checks, useless site builds |
| `/pilot:dashboard X.Y.Z` | follow the version as a live pipeline: stages, workstreams, tests, bugs, what is left; share or export it, or publish it on GitHub Pages |
| `/pilot:disk-cleanup` | check free disk space and remove what is regenerable and unused, through the cheapest model |
| `/pilot:catch-up` | get back up to speed in a repository |

## Good to know

- **Following the workstreams**: in the Claude desktop app, they appear as linked sessions in the sidebar. In a terminal, the pilot opens each one in its own `tmux` window (`tmux attach -t pilot-A` to watch); without `tmux`, it gives you one command to paste per session.
- **E2E tool**: setup proposes [e2e](https://github.com/e2e-inc/e2e) (`npx e2e init`), or keeps the one your project already uses (Maestro, Detox, Playwright…). It needs simulators or browsers.
- **Checks on pull requests**: the pilot merges only when they are green. If your project has none, setup adds a first one.

## Your agent

The method, the files in your repository, the scripts and the dashboard are the same everywhere. This is what differs; the agents read the details in [`reference/hosts.md`](plugins/pilot/reference/hosts.md).

| | Claude Code | Codex | Grok Build, Copilot, Antigravity | OpenCode | Hermes | OpenClaw |
|---|---|---|---|---|---|---|
| Install | plugin | plugin | plugin | link | link | link |
| Builds a version | yes | yes | yes | yes | yes | yes |
| Can review pull requests | yes | yes (default) | not yet | yes | no | no |
| Workstreams open in | desktop app or `tmux` | `tmux` | `tmux` | `tmux` | `tmux` | `tmux` |
| Models | `opus`, `sonnet`, `haiku` | GPT models | yours, one per tier | yours, one per tier | yours, one per tier | yours, one per tier |
| pilot's cloud mode | yes | no | no | no | no | no |

- **Reviewer**: a review is worth most when it comes from another agent than the one that wrote the code. Setup writes your choice in `docs/pilot/PROJECT.md`: `codex` by default, `claude` if Codex builds, `opencode` otherwise.
- **Google**: with Antigravity CLI, building needs a paid Google AI Pro, Ultra or Enterprise plan, the ones that include Gemini 4 Neon. The free and Plus plans have only the lighter Gemini models, too light for product code here. pilot does not target the older Gemini CLI, which Google now keeps for API keys and company licences.
- **How far it has been tested**: the method was built over real releases with Claude Code building and Codex reviewing. With Codex building, commands were run on a real model in December 2026, and both Codex and Claude Code reviewed a test pull request with the script. In Grok Build 1.0 (terminal), Copilot CLI 1.0, Antigravity CLI 1.6, OpenCode 1.19, Hermes 0.19 and OpenClaw 2026.9, installation, commands and access to the files were checked with a simulated model only: compatible, not yet proven. No full version has been shipped with any agent but Claude Code yet.

Reports from other agents are very welcome.

## Adapting it

Everything project-specific goes in `docs/pilot/PROJECT.md`: branches, merge mode, commands, devices, services, versions and releases. Your standing rules go in `docs/pilot/RULES.md`, with their date and your exact words. Intended differences between platforms go in `docs/pilot/DEVIATIONS.md`. What you like and turn down on screen goes in `docs/pilot/TASTE.md`. Your agents' profiles, and the rules they learned, go in `docs/pilot/agents/`; add your own profile (copywriter, data…) with the same sections. The skills themselves stay generic; if you find yourself editing one for your project, the adapter is probably missing a field (open an issue).

## Safety

- Nothing irreversible without your explicit approval in the conversation: production data, store submission, publishing, tags and releases, developer-portal changes.
- Merges go only through `scripts/pilot/merge-pr.sh`, which refuses unless the PR head is exactly the SHA Codex reviewed and every check is green, and asks for your OK on a sensitive change.
- The reviewer only reads, in a detached worktree: Codex in its sandbox, Claude Code and OpenCode without any tool that writes or runs a command.
- `/pilot:disk-cleanup` deletes nothing unless asked (`--apply-safe`), never touches a protected path, tracked files, a booted simulator or a worktree with an open PR or uncommitted work, and logs every removal.
- The scripts that review, merge, report, publish and delete (`codex-review.sh`, `review-coverage.mjs`, `merge-pr.sh`, `security-gate.mjs`, `dashboard.mjs`, `release.mjs`, `disk-cleanup.mjs`) have tests that run on every PR of this repository (`node --test 'tests/*.test.mjs'`).

## What's new

**v0.25.1**, 2027-01-02: a picture no longer stops the security gate by mistake. New since v0.25.0, this gate checks the exact commit before a sensitive merge, a release, a submission or a deploy, whatever the branch. It also reads the workflows, the package settings and GitHub's own protections. With it, a security playbook with its sources, and a short list for each moment. What nobody checked is written "not verified", and a risk you accept has an expiry date.

What each version contains: [CHANGELOG.md](CHANGELOG.md), or the [releases](https://github.com/arfy-studio/agentic-pilot/releases). To update, use your agent's line in [Get started](#1-once-on-your-computer); a project already set up receives the new files at its next `/pilot:start`.

## Contributing

Lessons from your own incidents are the most valuable contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Two open source projects made pilot better, and their ideas are adapted here with credit: [gstack](https://github.com/garrytan/gstack) by Garry Tan (MIT) for the product questions, and [impeccable](https://github.com/pbakaus/impeccable) by Paul Bakaus (Apache 2.0) for design quality. Neither is needed to use pilot. What comes from where: [NOTICE.md](plugins/pilot/NOTICE.md).

## License

[MIT](LICENSE) © The agentic-pilot authors
