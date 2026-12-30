# Lessons already paid for

Every rule here comes from a real incident while shipping production mobile apps with this method, or from another team's when the rule says so. Read it before acting; add to it when something new breaks (see CONTRIBUTING.md).

## Organisation

- **Workstreams are linked sessions**, never background subagents: the owner follows progress in the sidebar. Subagents are for wide reads inside one session.
- **Decisions get lost in PR bodies.** The pilot scans every report and every PR for "Questions", "to validate", "to accept", "For the owner". Twice, a deviation "to accept" and on-device tests were never forwarded.
- **One decision at a time.** No list of pending items at the end of a message.
- **Answers relayed by another session** are not the owner's own words. Session-safety guards may refuse to act on them as approvals. Have the owner confirm them once, in a batch, in the pilot.
- **Don't re-ask what is written** (price, domain, contact, past decision): search the docs and tickets first.
- **The dashboard changes faster than a review.** Keep `PILOT.md` as a working copy; sync it by PR at milestones only (one sync PR took five review passes).
- **Missing mockup**: request it, don't invent it, don't hide the element by default. Exception: a few words of copy the owner already dictated can be changed directly.
- **Silent sessions die**: a remote session idle for about an hour is cut, and nobody notices until the owner asks. The pilot sends a one-line status every 20 minutes; after 20 minutes of silence its supervisor checks on it, and relaunches it only once it is confirmed stopped: two sessions in one worktree overwrite each other.
- **Bad news is sent, not waited for**: when a build time slips, tell the owner at once with the cause and the new time.
- **A run without an end produces volume, not a product** (from another team): an agent left alone for 35 hours on one open goal made 79 commits and 75,000 net lines for about $1,200, and its author kept [nothing of value](https://lucumr.pocoo.org/2026/9/7/astra-why/). Each ticket has a proof that it is done, a time budget and a stop rule (`workstream` skill, "Stuck").
- **A method you have to remember gets forgotten**: a version was half built before its owner noticed that nobody had opened the pilot. Any session asked to build now opens or resumes it, and a version already under way is taken over where it stands.
- **Workstreams waiting for a "go"** stall the whole version for hours. The pilot launches them on its own once the scope is analysed; only product questions wait for the owner, and the workstream moves on to other tickets meanwhile.

## Shared machine

- **Simulators and emulators**: several workstreams run at once. Before starting an Android emulator, check `adb devices` and take a free port. Stop only the process you started (its PID), never `adb -s emulator-<port> emu kill`. Always name the device explicitly in E2E and QA tools; never use another workstream's device.
- **Shared daemons** (device drivers, QA servers): they run from the `node_modules` of the worktree that started them. A `npm ci` in that worktree breaks E2E for every workstream. Check `ps` first and ask the pilot. Never shut a shared daemon down.
- **One native build at a time** (Gradle in particular): two Android builds from two worktrees corrupt each other's caches. Check for a running build before starting one; never wipe `~/.gradle` or another session's daemons.
- **`git stash` is shared between worktrees** (and with Codex): never stash/pop to compare with or without a fix; use a detached worktree.
- **Branch of an already-merged PR**: check `gh pr view <n> --json state` before pushing. Pushing to the branch of a merged (and deleted) PR recreates it; the fix goes in a new PR, and a merged migration is fixed by a new idempotent migration.
- **Messages between sessions are rate-limited**: after a number of sends without a message from the owner, delivery can be suspended. Keep pending messages in a file and batch them; never switch to another channel.
- **Simulator exploration tools** (agents that drive the simulator like a user) load the whole machine. Off by default; on only for an unreproducible bug or an exploratory pass, and stopped at the end of the pass.
- **zsh does not split variables**: `for x in "123 <sha>"; do bash script.sh $x; done` passes one argument. Wrap loops in `bash -c '…'` or pass two variables.
- **Disk space** goes to simulators, emulators, simulator runtimes and the build outputs of finished worktrees. Check it with `/pilot:disk-cleanup` at set moments of the cycle instead of waiting for a build to fail; never delete active worktrees or inboxes.
- **Simulator runtime copies share a volume**: a machine had several copies of one watchOS runtime marked unusable; deleting them unmounted the copy in use and every simulator on that runtime became unavailable. Never delete an unusable copy of a runtime that simulators still use, and never delete unavailable simulators before checking their runtime is gone for good.

## Accounts and production

- **Developer portal changes** (capabilities, identifiers, certificates) invalidate provisioning for every build. Warn the pilot with the blast radius and wait for a go, even if it was planned.
- **Manual task for the owner**: one verified step per message, with what they should see on screen, and "stop and send a screenshot if it differs". A command or menu path is only given if the session that owns the code verified it. An unverified command once disabled a capability on two app identifiers.
- **Production** (database, flags, remote config, payments, stores): never without the owner's explicit approval in the conversation.
- **Expiring secrets** (e.g. Sign in with Apple client secrets): record the expiry date and set a reminder two weeks before.
- **The app rebuilt the website**: an app and its site shared a repository, and every push to the app rebuilt the site. Builds were over 90 % of the hosting bill, serving the pages about 1 %. The host's "skip unaffected projects" option was on and skipped nothing. The rule: a site names the paths that rebuild it, and the list of deployments proves it, not the option (`web-hosting.md`).

## Review and evidence

- **Codex on a stale worktree**: "this function disappeared" is often false. Check on the reviewed SHA (`git show <sha>:<file>`) before fixing anything.
- **An old review does not cover later commits**: identify the reviewed SHA and what changed since.
- **Big PRs cost many passes**: a 2,600-line PR needed nine Codex passes, with a P0 still found on the eighth. Split before opening.
- **Problems found one pass at a time**: a PR that moved a folder layout collected 14 Codex findings over nine rounds, several of them scripts still following the old paths or publishing rules. Each fix covered only the line reported. Search the whole diff for the kind of mistake before asking for another pass (`codex-review.md` §3).
- **The loops cost more than the tests**: on one version, 39 % of the commits were merges of the base into PR branches (the base required up-to-date branches), each one a new CI run and a new Codex pass: 5.6 runs and about 4 passes per PR, for 8-minute test runs. Dropping the up-to-date rule, capping Codex at two passes with only P0/P1 blocking, and running CI jobs from the import graph cut the loops without removing a test (`cadence.md`).
- **A self-hosted runner reuses its workspace**: a classifier job checked out only `scripts/ci` sparsely, and the next job's `npm ci` lost its postinstall script. Jobs with a partial checkout use their own `path:`. On the same move, a test that passed on Ubuntu read the Mac's real simulator list; the fix was a fake `xcrun` on PATH, not a skip (`cadence.md`).
- **The simulator shows the branch the bundler serves**: after a merge, update the served branch before the owner looks, or they will report a regression.
- **Merging everything at the end** causes cascading conflicts: each merge forces every other PR to update and re-review. Merge each PR as soon as it is favorable and green.
- **Red base after two green PRs**: each PR had green CI on its own head, but the base turned red when the second merged. `merge-pr.sh` checks the PR head, not the result on the updated base. After each merge, check the base CI before merging the next one, or require PRs to merge the updated base first.
- **Temporary bypasses become permanent** (from another team, which shipped a large Android app with agents): `eslint-disable`, `@ts-expect-error`, relaxed rules and skipped tests pile up because nothing ends them. Each new one carries a reason, an issue and an expiry date (`pilot-exception`, `codex-review.md`); Codex blocks on a missing or past date.

## Acceptance

- **New content after the freeze** pushes the build back: content is frozen the day before the build, then only fixes enter. A build time is announced only once every PR is reviewed favorably, plus one hour of margin.
- **E2E that judges visuals** is brittle and slow. E2E checks behaviour (navigation, state kept, no crash); visuals are judged on the QA sheet, a capture of every screen of the candidate reviewed by a second look and sent to the owner before the beta.
- **Feature flags never created**: a beta build reached the owner without its headline feature because the version's flags did not exist in the flag service (fallback `false`). E2E forced the flags and could not see it. Before the pre-build check, list the version's flag keys and verify each exists in the flag service with the planned state for testers, evaluated for an anonymous user if onboarding runs before identification.
- **The same permission asked twice**: a user accepted notifications during onboarding, started a trial with a promo code, and was asked at once to "turn on reminders", the same permission in other words. A test per screen cannot see it: each screen is right on its own. One test chains the whole journey on one install, and one function decides whether to ask (`cadence.md` §7).
- **"Forced" acceptance hides real bugs**: E2E 18/18 and QA green, yet the owner found four bugs in twenty minutes of beta (flag race at launch, field hidden by the keyboard with a photo attached, missing mic, paid user refused as free because of a purchase-SDK race). Cause: acceptance forced flags and plan, ran without real analytics, payments or server, and checked screens rather than gestures. **Rule**: before any beta build, one production-like pass: signed build, real services (payments in sandbox), no overrides, an end-to-end journey recorded on video (fresh install, sandbox purchase, the headline feature from a cold start) and a gesture list per feature (keyboard, photo, mic, large text, screen reader). Overrides are for exploring, never for proof.
- **A bug fix found in acceptance** is merged only after acceptance replays the case on the PR's SHA in a real build, on top of Codex and CI: a "fixed" paywall that unit tests passed still did not show on device.
