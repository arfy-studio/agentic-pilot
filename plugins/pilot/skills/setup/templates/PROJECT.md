# Pilot · <project name>

> Read by the pilot and every workstream before acting. Keep it short and current.

## Product compass
<!-- 3 to 6 lines every change is checked against. Example:
- A first-time visitor understands in five seconds what this is for.
- Anyone understands at once what they can access and how.
- Native look and feel; nothing that reads as AI-made.
-->

## Repository and branches
- GitHub repository: owner/name
- Version PR base: `release/X.Y.Z` (cut from `main`) | `main`
- Cut ticket branches from: …
- Merge mode: merge | squash
- House rules: AGENTS.md (reviewer, and builder outside Claude Code), CLAUDE.md (Claude Code), docs/pilot/RULES.md (owner's standing rules)

## Agents
<!-- hosts.md in the plugin. Prefer a reviewer that is not the builder. -->
- Builder: Claude Code | Codex | Grok Build | Copilot CLI | Antigravity CLI | OpenCode | Hermes | OpenClaw
- Reviewer (`PILOT_REVIEWER`): `codex` | `claude` | `opencode`

## Platforms
<!-- e.g. iOS (iPhone, iPad), Android (phones, tablets, foldables), watch, website -->
- Tier 1 (checked on every visible change): …
- Tier 2 (checked at acceptance): …
- Reference platform when behaviours differ: … (intended differences: docs/pilot/DEVIATIONS.md)
- Languages: …

## Commands
| Need | Command |
|---|---|
| Install | … |
| Typecheck / lint / tests | … |
| Translations check | … |
| E2E tool | … (default: e2e, `npx e2e init` then `npx e2e run`; or Maestro, Detox, Playwright) |
| E2E (build + run) | … |
| E2E summary for a SHA | … |
| QA sheet (every screen of a SHA) | … |
| Start the product and check a change | see `.claude/skills/verify/SKILL.md` |
| Design check (websites, optional) | … (for example `npx impeccable detect <URL>`; leave empty if not used) |
| Preview / staging deploy | … |
| Distribution build | … |
| Submit / production deploy | … (only after the owner's explicit OK) |

## Baseline timings
<!-- Optional. Reference durations (cadence.md §6 in the plugin): +25 % or +30 s without a clear reason is a regression. Same machine, same cache state each time. -->
Machine: … · cache: cold | warm
| Command | Reference duration | Date |
|---|---|---|
| … | … | YYYY-MM-DD |

## Maintenance
<!-- Read by /pilot:maintain. A goal has a figure; leave out what you don't want touched. -->
- Goals: … (for example: CI 90th percentile under 5 min · no flaky test · web bundle under 250 kB)
- Schedule: weekly | monthly | off · Never touch: …

## Models
<!-- Tiers and who runs on what: model-routing.md in the plugin. Claude Code aliases follow the latest model of each family; Codex IDs change, check them with `codex debug models`. Building with another agent: add a column "Your agent" with one model per tier. -->
| Tier | Claude Code | Codex | Roles here |
|---|---|---|---|
| Strong | `opus` (`fable` for the hardest tasks) | `gpt-6.3-astra` | code workstreams, mockups and UX, Codex review |
| Standard | `sonnet` | `gpt-6.2-sol` | pilot, decisions desk, questions desk, acceptance |
| Light | `haiku` | `gpt-6-luna` | searches, logs, status lines, dashboard |
- Review model (`REVIEW_MODEL`): `gpt-6.3-astra`
- Overrides for this project: none
- Models last checked: strong … · standard … · YYYY-MM-DD
- Model trial: #… · #… · #… (closed tickets replayed when a model changes: one routine, one that took several passes, one refused or blocked)

## Devices
- Dedicated E2E simulator: …
- Android emulator: …
- Owner's devices: …
- Simulator exploration tool: … (off by default; on for an unreproducible bug or an exploratory pass, stopped after)

## Disk
- Simulator and emulator name prefix: … (for example `Acme `) · protected paths: … (inboxes, shared folders)
- Thresholds (free GB): watch 60 · alert 30 · critical 15 · cheap models: Claude `haiku` · Codex: … (the smallest model `codex` offers)

## Services
- Analytics: … · Payments: … · Database: … (production forbidden without the owner's OK) · Feature flags: …

## Security gate
<!-- security-gate.md in the plugin. Checks one exact commit before a sensitive merge, a release, a submission or a deploy. -->
- Options: `node scripts/pilot/security-gate.mjs run --visibility public --gitleaks "go run github.com/zricethezav/gitleaks/v8@v8.30.1" --osv "go run github.com/google/osv-scanner/v2/cmd/osv-scanner@v2.8.1"` (`private` only for a private repository; no scanner options if both are installed)
- Project types: … (found) · … (added with `--types`)
- Version read from: `app.json` | `package.json` | … · Candidate noted in: `docs/versions/vX.Y.Z/PILOT.md` (`Candidate SHA:`) | …
- Accepted risks: `docs/SECURITY.md` | … (`--risks-file`)
- Reading the public headers of the live site: no | yes (owner's OK on YYYY-MM-DD)

## Web hosting
<!-- Only if a website is deployed from this repository. web-hosting.md in the plugin. One line per site. -->
| Site | Host | Root directory | Rebuilt only when these change | Checked |
|---|---|---|---|---|
| … | Vercel, Netlify, Cloudflare, Coolify… | … | … (its folder, the packages it imports, the lockfile) | YYYY-MM-DD |

## Design
- Live mockups: <design tool links>
- Frozen export in the repo: `design/` (updated only by `design` PRs)

## Docs tool (optional)
- Project page: … · Release log: … · Decisions: …

## Versions and releases
<!-- releases.md in the plugin: number, changelog, README, tag, GitHub Release. -->
- Last version released: … · Files that hold the version: README.md, …
- Check: `node scripts/pilot/release.mjs check X.Y.Z --in README.md --in …`
- Published: by hand once the version is out | from CI when the version PR is merged (`pilot-release.yml`)
- Other steps of this project (receipt, docs page, announcement): … | link to the runbook
