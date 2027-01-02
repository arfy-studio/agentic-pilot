---
name: maintain
description: Run one upkeep pass on a repository between or during versions — root causes of flaky tests, dead code, stale docs, expired exceptions, slow checks, oversized bundles — as a few small PRs that go through the normal Codex loop. Made to run on a schedule. Use with "/pilot:maintain", "/pilot:maintain <topic>", or to set up the weekly run.
argument-hint: "[topic: security | models | flaky | dead-code | docs | exceptions | speed | size | hosting]"
---

# Maintenance pass

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Upkeep that no version asks for, so nobody does it. One pass picks what matters most, ships it small, and says so in a few lines. No behaviour or visual change: anything a user could notice becomes an issue, not a PR.

Read `docs/pilot/PROJECT.md` (section "Maintenance": goals, limits), `docs/pilot/RULES.md`, `AGENTS.md`, then `../../reference/codex-review.md` and `../../reference/cadence.md`.

## 1. Is this a good moment?

- **Content frozen or a build in progress** (`PILOT.md` of the current version): stop, write "skipped: freeze" and end.
- **Two maintenance PRs or more still open**: finish those instead of opening new ones.
- List the files touched by open PRs. This pass leaves them alone.

## 2. Find, from evidence

Take the topic given, or go down this list and keep the one or two with the clearest evidence. Send the reading to `scout` and the runs to `runner`.

| Topic | Evidence | Done when |
|---|---|---|
| `security` | the whole repository scanned: `osv-scanner` for dependencies, `gitleaks` for secrets (commands in `../setup/SKILL.md`); a rule of `docs/SECURITY.md` without a proof; a pattern of `docs/pilot/sensitive-paths.txt` that matches nothing; `node scripts/pilot/security-gate.mjs risks` lists an accepted risk that is expired or incomplete. For a full pass, the gate (`--stage candidate`; `../../reference/security-gate.md`) in a temporary worktree on the latest commit of the default branch, whose report is not committed. Once a month, the fourth list of `../../reference/security-checklists.md`: do the agent's half, send the owner theirs in one message | the package is updated and the checks pass; the test exists. A leaked key goes to the owner at once, before any PR. An expired risk is fixed, or goes to the owner: never extended by this pass |
| `models` | the model behind the strong or standard tier is not the one in `PROJECT.md` ("Models last checked") | the trial of `../../reference/model-routing.md` ("When a model changes") is done and its result written there. No line yet: write today's models, no trial. A version in progress: leave it for later |
| `flaky` | CI history: the same test red then green on one SHA | the root cause is fixed and the test passes 20 runs in a row; never a retry, a longer timeout or a skip |
| `exceptions` | `git grep "pilot-exception("` with a past date | the bypass is gone, or its issue explains a new date |
| `exceptions`, unmarked | lint, type or test bypasses without a marker, and comments that excuse a workaround; start with the kind copied into the most files | the cause is fixed and every copy is gone; what must stay (a browser or vendor quirk) carries its reason |
| `speed` | typecheck, lint, build, CI against "Baseline timings" | the goal in `PROJECT.md` is met, measured before and after on the same machine and cache state |
| `dead-code` | no reference in code, tests, config, routes or dynamic imports | removed, checks and build green |
| `docs` | a command, path or option in the docs that the repository contradicts | the doc matches what running it shows |
| `docs`, versions | `node scripts/pilot/release.mjs status` lists something, or the README describes an older version | the README is true for the current version; a missing tag or release goes to the owner (`../release/SKILL.md`), never published by this pass |
| `docs`, instruction files | in `CLAUDE.md`, `AGENTS.md` or a profile: a rule said twice, contradicted elsewhere, already enforced by a check, or a step-by-step recipe where the expected result is enough | the file is shorter and the PR gives one reason per line removed |
| `size` | bundle or app size against the goal | the goal is met, with the figures |
| `hosting` | among the last twenty deployments of a site, some come from commits that touched none of its paths ("Web hosting" in `PROJECT.md`) | the setting of `../../reference/web-hosting.md` is in place and proved both ways; the PR and any change to the hosting account wait for the owner |

Nothing with evidence: say so and end. An empty pass is a good result; never invent work to fill it.

## 3. Fix

- Branch `chore/maintain-<topic>` in a worktree of its own, cut from the PR base in `PROJECT.md`. One topic per PR, under the usual size limit, **two PRs per pass at most**; the rest goes to issues.
- **Instruction files**: keep every security limit, architecture convention and product decision, even if a new model seems to manage without. A change to the profiles or `PROJECT.md` waits for the owner's OK (`../../reference/security.md`). Never edit `RULES.md`: those are the owner's words. In doubt, keep the line.
- `/pilot:verify`, then `/pilot:deliver` (no issue: the evidence replaces it in the PR body) and `/pilot:fix-review`.
- **Merge**: if a pilot is running a version, it merges. Otherwise this session does, with `merge-pr.sh`, only when Codex is favorable on the latest SHA and CI is green. A change to CI permissions, security, payments, data or migrations always waits for the owner.

## 4. Report

```
Maintenance · <date> · <topics>
Merged: <PR · figure before → after> | none
Open: <PR · what it waits for> | none
Issues opened: <#n> | none
For the owner: <decision> | nothing
```

A pass with nothing merged and nothing for the owner sends no message.

## Put it on a schedule

Weekly is the default. Create it once with the scheduler available in this session, after the owner agrees, since every run spends tokens. The prompt states the outcome, not the steps:

> `/pilot:maintain`. Keep this repository healthy: no flaky test, no expired exception, checks within the goals of `PROJECT.md`. Two PRs at most. Stay silent if there is nothing to report.

After three empty passes in a row, propose running it monthly.
