---
name: dashboard
description: Show a version as a live pipeline — scope, mockups, build, review, tests, beta, release — with its workstreams, tests (running, passed, failed), bugs and tickets to create, what is done, what is left and what waits for the owner. Local live page, single file, page to share outside the team, or GitHub Pages. Use with "/pilot:dashboard X.Y.Z", at every state change of a version, or when the owner asks "where are we?".
argument-hint: "[X.Y.Z]"
model: haiku
---

# Version dashboard

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

One page answers, at a glance: which version, which stage, is it going well, what is being tested, what failed, which tickets to create, what is left. The page works out every state itself from GitHub and the version folder; it never writes to GitHub.

The scripts are in `scripts/` next to this file. Run them from inside the project repository, with the absolute path of this skill's folder (`node` ≥ 20 and an authenticated `gh`).

## Live page (default on the owner's machine)

```bash
node <this skill's folder>/scripts/dashboard.mjs --serve --open
```

- Opens `http://127.0.0.1:4747`, one page per open milestone `vX.Y.Z`. It rebuilds when `docs/versions/`, `docs/pilot/` or `e2e/acceptance/` changes and every minute for GitHub, and open pages change in place.
- Several projects at once: `--serve ~/Projects/app ~/Projects/site`; the page gets a project menu. Other port: `--port N`.
- Run it in the background and leave it running for the whole version. It listens on this machine only.

## One file

```bash
node <this skill's folder>/scripts/dashboard.mjs X.Y.Z                       # docs/versions/vX.Y.Z/dashboard.html
node <this skill's folder>/scripts/dashboard.mjs X.Y.Z --share report.html   # to send outside the team
```

Other options: `--out <file>`, `--pilot <PILOT.md>`, `--decisions <DECISIONS.md>`. `--demo <file>` writes a made-up version that plays from scope to release.

The shared page has no decisions, log, agent names, error messages or repository links; it keeps ticket, test and bug titles unless `share.hide` says otherwise (below). The page's Export menu makes the same file, a text status report and a PDF. On a hosted page it also gives the embed code: the address with `#card` shows the release card alone. Read a shared page before sending it: titles are written by the team.

## GitHub Pages

`/pilot:setup` can install `.github/workflows/pilot-dashboard.yml` and copy the whole `scripts/` folder to `scripts/pilot/dashboard/`. The workflow runs `--site _site` every 30 minutes, on pushes to the default branch and on issue and milestone changes: one page per open milestone, the oldest at the root. Open pages look for newer data every two minutes.

- Workstreams, tests, decisions and the log come from the **committed** version folder, so they change when it is synced (`../../reference/method.md`).
- The workflow refuses to publish a private repository unless the repository variable `PILOT_DASHBOARD_PUBLIC` is `true`: on most plans a Pages site is public even when the repository is not.

## Where each state comes from

| Stage | Done when | Source |
|---|---|---|
| Scope | every ticket has a workstream, or the first PR is open | milestone `vX.Y.Z`, `## Workstreams` of `PILOT.md` |
| Mockups | every issue labelled `design…` is closed; hidden when there is none | labels |
| Build | every ticket that is neither a bug nor a mockup is closed, or closed by a PR merged into `release/X.Y.Z` (a version of bug fixes only counts its bugs) | issues, PRs ("Closes #N", "Corrige #N"…) |
| Review | every PR is merged, or favorable on its head SHA with green checks; a draft keeps the stage open, the PR of `release/X.Y.Z` itself is shown but not waited for | Codex reviews, checks |
| Tests | every test passed and no fix is open; **failed** as soon as one test fails | below |
| Beta, Release | their rows of `## Release` in `PILOT.md` are done; a published GitHub Release `vX.Y.Z` ends the version | `PILOT.md`, GitHub Releases |

- **Current step**: the first stage that is not done. PRs that only fix bugs found by the tests stay in Tests.
- **Workstreams**: the `PILOT.md` table, else the `workstream:X` labels. An open PR, its review and its checks win over the written state.
- **Tests**, in this order, the last one wins unless it is of an older SHA than the candidate: the cases of `e2e/acceptance/vX.Y.Z.md`; `docs/versions/vX.Y.Z/TESTS.md` (`| ID | Case | Area | Platform | Mode | Severity | State | SHA | Bug | Note |`, State: to run, running, passed, failed, blocked, skipped); the JUnit XML files of `docs/versions/vX.Y.Z/reports/`. A result finds its case by the ID in the test name. When a case covers several platforms (`iOS, Android`), each needs a result and the worst one counts. Put the platform and SHA in the file name: `e2e-ios-3f9c2a1.xml`.
- **Candidate**: the `Candidate SHA:` line of `PILOT.md`. A result on another SHA shows as "older build" and does not count.
- **Bugs**: issues labelled `bug` or `owner-bug`, severity from a `P0`–`P3` label or title. A failed test that no bug names (ID in its title, or `#N` in the Bug column) gets a "Create ticket" button that opens a filled GitHub issue.
- **Your decision**: `## Current` of `DECISIONS.md`, else `## Waiting for the owner` of `PILOT.md`. **Next**: `## Next action`. **Activity**: `## Log`.

French headings and states (`Chantiers`, `En cours`, `Journal`, `réussi`, `échoué`…) and file names (`PILOTE.md`, `DECISIONS-<owner>.md`) are read too. Set `PILOT_RELEASE_BRANCH_PREFIX` if release branches are not named `release/X.Y.Z`.

## Make it the project's own

`docs/pilot/dashboard.json`, every field optional:

```json
{
  "name": "My app",
  "icon": "assets/icon.png",
  "accent": "#4f5cf0",
  "lang": "auto",
  "theme": "auto",
  "sections": ["workstreams", "tests", "bugs", "issues", "activity"],
  "stages": ["scope", "design", "build", "review", "tests", { "id": "beta", "label": "TestFlight" }, "release"],
  "share": { "hide": ["activity"] }
}
```

`icon` is an image of the repository, or one or two letters. A stage of your own (`{ "id": "legal", "label": "Legal check", "icon": "flag" }`) follows the row of `## Release` with the same name. Anyone can also change language, theme, colour and sections in the page's Customize menu; "Copy as project settings" gives the values to paste in this file.

## Show it to the owner

- Give the live address, or publish the file as a private page (an Artifact in the Claude apps, the project's preview host) and give the link.
- **Keep it current, almost in real time**: it is what the owner watches. With the live page, updating `PILOT.md`, `TESTS.md` and `reports/` is enough. Without it, regenerate and republish at every state change and at least every 20 minutes while the version is building. The page turns its "Updated" time orange after 20 minutes: that is a fault to fix.
- Before a status, make sure the version folder says what is in progress, next, blocked and waiting: the page shows only what it can read.
- The dashboard is **not evidence**: before a merge, a build or a submission, check the PR, SHA, review and CI themselves (`../../reference/codex-review.md` §4).

## Privacy

The full page holds issue, PR and test titles, the current decision and the log. Do not publish it publicly for a private repository; use `--share` for anyone outside the team.
