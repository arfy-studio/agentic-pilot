# Cadence: ship fast without letting fixed bugs come back

Where the time of a version goes, and the rules that cut it. Read with `method.md` and `codex-review.md`. When speed and safety disagree, §3 ("what always stays") wins.

## 1. Measure first

At the end of each version the pilot measures, from the GitHub history and the Codex sessions:

| Number | How |
|---|---|
| Merges of the base into PR branches | commits whose headline starts with `Merge branch 'main'` or `Merge remote-tracking branch 'origin/main'`, divided by merged PRs |
| CI runs per PR, median duration, red and cancelled runs | `gh run list --created ">=<start>" --json event,conclusion,createdAt,updatedAt` |
| Codex passes per PR | review sessions of the version divided by merged PRs |
| Hours from PR open to merge | `gh pr list --state merged --json createdAt,mergedAt` |
| CI minutes billed | sum of each job's duration rounded up to the minute (`gh run view <id> --json jobs`) |
| Duration of typecheck, lint, build and E2E | §6 |

A rule that does not move one of these numbers is removed. The measurement goes into the version's receipt.

What the first measurement showed (one mobile app, six days, 126 merged PRs): 39 % of the commits were merges of the base, 5.6 CI runs and about 4 Codex passes per PR, 4.4 h from open to merge, and the whole CI bill came from the number of runs, not from slow tests (8 minutes a run). The time goes into the loops around the tests: update the branch, CI again, Codex again.

## 2. Rules

### No "branch must be up to date"
- Branch protection does not require an up-to-date branch (`required_status_checks.strict: false`). The `pull_request` run already tests the head merged with the base at its last push.
- Merge the base into a PR only when GitHub reports a conflict, never "to be current".
- The safety net: every push to the base whose tree was not proven tested runs the full CI, and the pilot checks the base CI after each merge (`codex-review.md` §5). A red base is fixed first, in its own PR.

### Codex: one blocking review, not a loop
- **P0 and P1 block the merge.** A P2 is fixed in the PR when it takes under 15 minutes, otherwise it becomes a follow-up issue linked to the PR. P3 is never handled in the PR.
- **Two passes at most.** The second pass reads only the diff since the reviewed SHA and blocks only on a P0 or P1 that the fixes introduced or left open. After two passes the pilot decides: merge, or split the PR.
- Updating the branch without a conflict needs no new pass; the pilot re-runs only when a conflict resolution changed files of the PR.
- Design-only PRs (mockups, design texts, no code): no code review; the design second opinion is enough.

### Small PRs
- One ticket, one PR, at most ~400 changed lines of code (excluding images, videos and mockups).
- A PR that touches shared code says so in its title: it is the one that costs the most CI.

### Targeted CI
- Each job runs only when the PR touches what it tests. For shared code, decide from the import graph of each job's entry points, and keep a test that walks that graph and fails if a rule forgets a job. A path filter written by hand drifts; a test on the graph does not.
- Data that a job only compiles (design tokens, app texts for the website) can skip that job's slow tests when a fast build job compiles it on every PR; keep a test that proves the slow tests do not read it (no style or snapshot assertions).
- Cancel superseded runs (`concurrency` with `cancel-in-progress` on pull requests).

## 3. What always stays

- **One regression test per bug the owner finds.** Every bug the owner finds while using the app gets an issue labelled `owner-bug`, and its PR adds a test that failed before the fix: a unit test when possible, E2E only when the bug lives in a journey. The test name carries the issue number and stays blocking forever; it is removed only with the owner's approval.
- **The fast checks on every PR**: types, lint, translations, format, unit tests, builds. A few minutes.
- **The critical journeys before every build**: first launch to account and paywall and on to the main screen (chained, §7), the core loop of the app, offline, purchase restore, plus every `owner-bug` E2E.
- **The visual QA sheet before every build** (`acceptance` skill).

## 4. What no longer blocks a PR

- The full E2E batch on every PR: a PR runs only the critical-journey E2E it touches. The rest runs once, on the build candidate.
- Screenshots in every language on every device for every PR: one screenshot in the main language on a standard phone; the rest goes to the QA sheet before the build.

## 5. CI bill

- Private repositories pay per minute past the included quota, and each job is rounded up to the minute: tiny jobs (classifiers, verdicts) cost a full minute each run.
- Cut the number of runs first (§2), then the jobs per run (targeted CI).
- To reach zero: a self-hosted runner on the team's always-on machine (free on private repositories).
- A website host bills its builds apart from CI, often at every push to the repository: `web-hosting.md`.

### Self-hosted runner on the team's Mac

1. **Download** the official runner (`actions-runner-osx-arm64-<version>.tar.gz` from github.com/actions/runner) with the owner's approval, and check its SHA-256 against the release notes.
2. **One runner per repository**, in `~/actions-runners/<repo>`, with its own label (`<project>-ci`): `config.sh --unattended --url <repo> --token <registration token> --labels <project>-ci --work _work`, then `svc.sh install && svc.sh start`.
3. **A clean PATH** in the runner's `.path` (`/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`): `config.sh` captures the PATH of the shell that ran it, temporary folders included.
4. **Disk**: a job-completed hook (`ACTIONS_RUNNER_HOOK_JOB_COMPLETED` in the runner's `.env`) runs `git clean -ffdx` in the workspace: the checkout stays (incremental fetches), node_modules and builds go. Leave heavy folders no test reads out of the checkout (`filter: blob:none` and a non-cone `sparse-checkout`).
5. **Switch with a repository variable**, never in the YAML: `runs-on: ${{ vars.CI_RUNNER || 'ubuntu-24.04' }}`. Setting the variable moves every job that reads it; deleting it falls back to GitHub in one command (`gh variable delete CI_RUNNER`). A pull request's run uses the PR's own workflow, so setting the variable before merging tests the switch on that PR only.
6. **Keep on GitHub** what collides with the machine's own work: a job that starts the same local stack (Supabase in Docker on fixed ports), Android Gradle builds when the machine allows one at a time, `apt`.
7. **The workspace is shared between jobs**: a job that checks out sparsely (a classifier, a verdict) does it in a folder of its own (`path:`), or the next job inherits its sparse tree.
8. **Tests that read the host**: a test that worked on Ubuntu may see the Mac's real simulators, `xcrun` or CPU count. Make it hermetic (fake binaries on PATH) rather than skipping it. Cap parallel workers (`nproc` does not exist on macOS; `sysctl -n hw.ncpu`, then a ceiling) so builds and sessions keep the machine.
9. **Load**: no new heavy run while the machine's load average is above the project's limit.

## 6. Build & check latency

Agents never complain that a check went from 10 seconds to 2 minutes. Small slowdowns pile up in silence, and every session pays for them in time and tokens.

- **Measure twice per version**: `typecheck`, `lint`, `build` and `e2e`, at the start on the base and at the end on the candidate SHA. The `runner` subagent reports each duration. Compare like with like: same machine, same cache state (cold or warm), no other heavy run at the same time.
- **Reference**: the "Baseline timings" table of `docs/pilot/PROJECT.md`; if it is empty, the first measurement fills it. The start and end durations go into `PILOT.md`, then into the version's receipt.
- **A regression is +25 % or +30 s against the reference**, confirmed by a second run, without a clear reason (a larger E2E suite is one). Ignore differences under 5 seconds: they are noise. Report it with the numbers of §1 and open a ticket for it, for a `ci-infra` workstream.
- **Move the reference only** when a check got faster or its rise is explained, with the new date. Overwriting it at every version would hide a slow drift.

## 7. Chained journeys: bugs that live between two screens

Each screen can pass its own test while the product asks twice for the same thing, forgets an answer or shows a paywall to someone who just paid. These bugs exist only when one user goes through all the screens in a row, so one test has to do it too.

`docs/pilot/JOURNEYS.md` lists what the product asks and the journeys to chain (template in the `setup` skill). No such file: write it from the code the first time a ticket or an acceptance needs it.

- **One run, one install.** From first launch to the main screen, then quit and reopen. Nothing is reset, granted in advance or forced between steps: a test that starts from a prepared state cannot see what the previous screen left behind. The system's permission dialog is answered in the run, not granted by the test's setup.
- **At every step, check three things**: nothing already answered is asked again, whatever the words or the screen; nothing on screen contradicts what the user just did (plan, account, permission, language); no two pop-ups at once, and none that returns after being closed.
- **Vary the answers and the way in**: yes, no and later; trial, purchase, promo code, restore, skip. The full table goes to a unit test of the function that decides (next point), which costs nothing to run. E2E keeps the few journeys most users take, each new way in, and at least one refusal; with several questions, vary them all in the same runs instead of multiplying the runs.
- **One place decides.** Whether to ask something is one function that reads the real state (the system's permission, the server's plan), called by every screen that can ask. Two screens with their own rule are the bug waiting to happen.
- **What the test tool cannot do** (a real store payment, a system dialog on one platform) goes to the production-like pass or the owner's manual cases, named as such. Never left out in silence.

Exact steps find the repeats you thought of. For the others, the exploratory pass of `acceptance` walks the same journeys like a new user.
