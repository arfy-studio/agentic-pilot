# Models by task

The most capable models cost the most tokens. They are worth it where the quality of the reasoning decides the result: writing product code, fixing a stubborn bug, judging a design, reviewing a PR. Most of the rest of a version is reading, searching, summarising and reporting, which a small model does as well for a fraction of the cost. The pilot routes each task to the cheapest model that does it well, and moves it up as soon as that model struggles.

## Three tiers

| Tier | Claude Code | Codex CLI | Antigravity CLI (Google) | Use it for |
|---|---|---|---|---|
| **Strong** | `opus` (Opus 5.6), or `fable` (Fable 5.2) for the hardest and longest tasks | `gpt-6.3-astra` | Gemini 4 Neon, or Gemini 4 Carbon for the hardest and longest tasks | writing and fixing product code, architecture, a bug that resists, mockups and design judgement, the Codex review of a PR |
| **Standard** | `sonnet` (Sonnet 5.6) | `gpt-6.2-sol` | Gemini Helium | planning and coordinating, scoping a ticket, running and reading tests, writing a PR body or a report, the decisions desk, the owner's everyday questions |
| **Light** | `haiku` (Haiku 5.5) | `gpt-6-luna` | Gemini Helium, low thinking | searching the code, quick questions, status lines, the dashboard, reading CI logs, git and GitHub housekeeping |

Use the Claude Code aliases (`opus`, `sonnet`, `haiku`, `fable`), not full IDs: they follow the latest model of each family, so this table does not go stale when a new version ships. Codex has no aliases: its IDs change, so the project's copy lives in `docs/pilot/PROJECT.md` (section "Models"), and `codex debug models` lists the ones your plan has today. The IDs above were current in December 2026. Another agent (Grok Build, Copilot, Antigravity, OpenCode, Hermes, OpenClaw) has its own list, often from several vendors: `PROJECT.md` names one per tier in the column "Your agent".

**Google's models in Antigravity** ([documentation](https://antigravity.google/docs/models), read in December 2026):

- An ID carries the thinking level, for example `gemini-4-neon-xhigh` or `gemini-helium-xhigh`. `agy models` lists the exact ones of your account: copy them into `PROJECT.md`, don't guess them.
- **The plan decides.** Free and Google AI Plus have Helium but neither Neon nor Carbon, so no strong tier: tell the owner before a version starts. Paid Google AI Pro, Ultra and Enterprise have all three.
- **Orchestrator** (Neon plans, Helium writes) is Google's default for everyday development. Don't launch a code workstream on it: pilot already splits planning from building, and product code stays on the strong tier. `PROJECT.md` can decide otherwise.

## Who runs on what

**Sessions** (one model per session, set at launch):

| Session | Tier | Why |
|---|---|---|
| Code workstream (`app-developer`, `ci-infra`, `video-3d`) | strong | it writes the code that ships |
| Mockups and UX (`ux-ui-designer`) | strong | taste and judgement are the job |
| Pilot | standard | it plans, routes and merges; a hard technical arbitration goes to a strong subagent |
| Decisions desk | standard | it relays and recommends, it does not build |
| Questions desk (`/pilot:ask`) | standard | everyday questions; the ones that deserve it go to a strong subagent |
| Acceptance (`qa`) | standard | it runs suites and reads results; a bug it cannot explain moves up |

**Tasks handed off inside a session** (subagent or Codex call, with its own model):

| Task | Tier |
|---|---|
| Codex review of a PR (`codex-review.sh`) | strong: the last check before a merge; a weak review costs more than it saves |
| Framing a hard product call (`/pilot:product-call`), a technical arbitration, a question the desk passes on | strong |
| Running tests, lints and builds, and reporting what failed | standard (`runner`) |
| Code search, "where is X used?", reading a long log or a CI run, a quick question about the repository | light (`scout`) |
| `/pilot:catch-up`, `/pilot:dashboard`, the 20-minute status line | light |

## How to apply it

- **Launch each session on its tier.** In the terminal, with the launch command of your agent (`hosts.md`); in the desktop app, the model choice of the launch, when it offers one. If the launch cannot set a model, the session runs on the app's default: note it in `PILOT.md`.
- **Inside a session, delegate down.** A strong session hands its lookups and log reading to a subagent on a lighter model instead of spending its own tokens: the plugin's `scout` (light, read-only) for searches and summaries, `runner` (standard) to run tests, lints and builds and report only what failed. A subagent's model comes from its definition, or from the `model` parameter of the call (an alias). A skill the owner types (`/pilot:dashboard`) can set its own model for that turn, at the cost of a full re-read of the conversation; when a session invokes it, the session keeps its model.
- **Codex picks its model per call.** `codex exec -m <id>`, or `REVIEW_MODEL=<id>` for `codex-review.sh`. The review always uses the strong model from `PROJECT.md`.
- **The project decides.** `PROJECT.md` can move a role up or down a tier, or pin an ID. The profile's "Model" line and this table are defaults.

## The owner's questions

Between two decisions the owner asks simple things: how to connect a host to Git, what a setting does, how a free trial usually works. A standard model answers them well. What costs is less the answer than the conversation it is asked in, because an agent re-reads all of it at every request:

| Where the question is asked | What is paid |
|---|---|
| A small session on the standard tier (`/pilot:ask`) | a short conversation, at the standard price |
| The long session, on its own model | the whole conversation at the reduced "cached" price, several times if the answer needs tools; at full price after a long break |
| The long session, after changing its model | **the whole conversation at full price**: each model has its own cache |

So:

- **Never change the model of a long session for one question**, in either direction. Choose it when the session starts.
- **The desk is a separate session**, opened once and kept: `/pilot:ask`. It moves a question up by handing it to a strong subagent, not by changing its own model.
- **A question that lands in a working session** is answered there if the answer is known: the turn is already paid for, and sending the owner elsewhere costs as much.
- **A question about the session itself** ("what was that file called?") belongs to that session. Where it exists, a side question (`hosts.md`) leaves no trace in the history.

Sources: [getting more from a session](https://claude.com/blog/maximizing-the-value-of-your-claude-code-sessions) and [prompt caching](https://code.claude.com/docs/en/prompt-caching) (Anthropic). Other vendors cache differently, but a short conversation costs less than a long one everywhere.

## Effort, the second dial

Most agents also let you set how hard a model works (`claude --effort <level>`, `codex -c model_reasoning_effort=<level>`; your agent's `--help` says if it has one). Leave it on the model's default. The kind of failure says which dial to turn:

- **It skipped work** (a file not read, tests not run) and the effort was below the default: put the effort back up, same model.
- **It had everything it needed and still got it wrong**: move up a tier.

Source: [choosing a model and an effort level](https://www.claude.com/blog/claude-model-and-effort-level-in-claude-code) (Anthropic).

## Moving up a tier

A task on a light or standard model moves up one tier, on the same step, as soon as one of these happens:

1. it fails twice at the same step (a test still red, a command it cannot get right, a search that finds nothing where something must be);
2. a check catches it wrong (a claim the evidence contradicts, an answer the pilot or Codex sends back);
3. it reaches a P0 or P1 finding, a failure it cannot explain, or a security question;
4. it needs to write or change product code.

Moving up is not a failure, it is the routing working: note it in one line in the workstream file (`escalated: <step> · <from> → <to> · <why>`). A role that keeps moving up for the same kind of task belongs in a higher tier: `/pilot:learn` proposes the change in its profile.

Never move down to save tokens on: product code, a merge, the Codex review of a PR, anything irreversible, or the framing of a hard decision the owner will act on (product, price, architecture, security). An answer to an everyday question is not one; the moment it becomes one, it moves up (`/pilot:ask`, "When the question deserves more").

## When a model changes

Aliases move to the new model by themselves, and a new model does not only do better: it reads the same rules differently. One team thought a new model had broken its citations; it was following, for the first time, an outdated line that the older models had ignored ([talk](https://claude.com/code-with-claude/session/tyo-the-capability-curve)). So a new model on the strong or standard tier gets a trial, through `/pilot:maintain models`, between two versions and never during one.

1. **Three to five closed tickets of this project**, listed in `PROJECT.md` ("Model trial"): a routine one, one that took several review passes, one that was refused, blocked or escalated. Keep at least one that the current model fails: a set that every model passes no longer measures anything, so replace its easy cases.
2. **Replay each one blind.** Start from a copy that holds only the commit before the fix (`git init`, then `git fetch --depth 1 <repository> <sha>`), with the text of the ticket and the project's rules, without the PR or its number. Nothing is pushed. **Three times each**, for the new model and for the current one, at the same effort: a single run can be luck.
3. **Judge on the accepted result**: the tests of the merged PR, the acceptance criteria, then the reviewer. Write down per ticket: how many runs passed out of three, P0 and P1 found, time.
4. **Decide.** As good or better: write the new model and the date in `PROJECT.md`. Worse on a ticket: look first for a rule it now takes literally, fix that rule and replay. Still worse: pin the previous model for that role, with an issue to try again.
5. **Then try to remove rules.** A learned rule that names an older model ("Model" line) may no longer be needed: replay its example without it. The mistake does not come back in two runs: propose removing the rule, with that evidence.

A few replays are a warning light, not a measurement: say how many you ran.
