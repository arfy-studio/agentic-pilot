---
name: acceptance
description: Run the acceptance and release of a version once every workstream is merged — content freeze the day before the build, candidate SHA, functional E2E, QA sheet of every screen and interactive QA on that SHA, a production-like pass with real services, owner's manual cases, bugs as issues, pre-build check, build, beta (TestFlight / Play internal / staging), pre-submit check, submission or production deploy only with the owner's explicit OK, release ritual. Use with "/pilot:acceptance X.Y.Z".
argument-hint: "X.Y.Z"
---

# Acceptance and release

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

A linked session `X.Y.Z · Acceptance`, with the `qa` profile (load it and list its skills in your first message, as in `../workstream/SKILL.md`), launched by the pilot when every code workstream is merged. It proves the candidate works, then prepares the build and the release. Exact commands are in `docs/pilot/PROJECT.md`. Read the "Acceptance" lessons in `../../reference/lessons.md` first.

## 1. Freeze the candidate

- **Content freeze the day before the build**: from then on, only fixes enter; new content goes to the next version.
- Base up to date, every PR of the version merged, no `design-sync` open.
- **Version PR**, reviewed by Codex: the version bump in the files the build actually reads, its entry in `CHANGELOG.md` and the README brought up to date (`../release/SKILL.md`, "prepare"). The commit you build already contains them.
- **Candidate SHA** = the commit that will be built. Record it in `PILOT.md` (`Candidate SHA:` line): the dashboard ignores results of any other SHA. The security gate (step 2) starts on it at once: what it finds costs less now than after the tests.
- Release PR (e.g. `release/X.Y.Z` → `main`) opened with labels and milestone.

## 2. Test the candidate SHA

- **Cases**: a fixed-format list `e2e/acceptance/vX.Y.Z.md` (id, case, platform, mode Auto/QA/Manual, severity if failing). Each workstream adds its cases in the PR that makes them testable.
- **Results, as they happen**: `docs/versions/vX.Y.Z/TESTS.md` in the main checkout, one row per case (columns in `../dashboard/SKILL.md`): `running` when it starts, then `passed` or `failed` with the SHA. E2E runs also write a JUnit report to `docs/versions/vX.Y.Z/reports/<tool>-<platform>-<sha>.xml`, with the case ID in each test name. The owner follows the tests on the dashboard from these files.
- **Scenarios are written by agents** (workstreams and this session), never by the owner.
- **E2E (Auto)**: clean tree, release build of the candidate SHA, every journey of the version plus regression. E2E checks behaviour (navigation, state kept, no crash), not visuals; every fixed bug has its own test so it cannot come back. Run with the project's E2E tool (`PROJECT.md`; by default [e2e](https://github.com/e2e-inc/e2e), `npx e2e run`), exact steps first. A run on another SHA or a dirty tree is not evidence.
- **Chained journeys** (`../../reference/cadence.md` §7): run those of `docs/pilot/JOURNEYS.md` on one install each, without reset or permission granted in advance. The version adds or moves a question, a pop-up or a way to pay: update the file first, then cover its new variants. No E2E tool: do them by hand in interactive QA, with a recording.
- **QA sheet** (before each build): a capture of every screen of the candidate SHA on one sheet, reviewed by a second look (another session or Codex), then sent to the owner before the beta. Visual problems found there are bugs like any other.
- **Simulator exploration tool** (an agent that drives the simulator like a user): off by default, it loads the machine. On only for a bug you cannot reproduce otherwise, or for an exploratory "real user" pass; stopped at the end of each pass. **That pass is due before the build when the version changes onboarding, sign-in, payment, a permission or a reminder**: the agent goes from a fresh install to the main screen as a new user who has not read the tickets, once saying yes and once saying no, and writes down everything it is asked, in order. Anything asked twice, or out of place after what it just did, is a bug. No such tool: do it in interactive QA.
- **Interactive QA**: what E2E sees badly — motion and smoothness, internal states, the matrix sizes × languages × account states (free, trial, paid, expired) × reduced motion, every platform. Captures as evidence. Stop only your own devices at the end.
- **Production-like pass** (mandatory before any beta build): signed build, real services (analytics, payments in sandbox, server), **no overrides**, a recorded end-to-end journey (fresh install, sandbox purchase, the headline feature from a cold start), and the gesture list per feature (keyboard, photo, mic, large text, screen reader). Check every feature flag of the version exists in the flag service with the planned state.
- **Security gate** (every level): `node scripts/pilot/security-gate.mjs run --sha <candidate> --stage candidate --base <last release>` with the options of `PROJECT.md`, in a clean checkout of the candidate. Read and record every check it leaves open, then run it again (`../../reference/security-gate.md`). At this stage it also reads GitHub's settings: a wrong one goes to the owner with the exact button, and nothing changes it for them. Then the third list of `../../reference/security-checklists.md`. `blocked`: a P0 bug, or a P1 for a high finding. A real secret goes to the owner at once, privately.
- **Security sheet** (level 2 or 3 in `docs/SECURITY.md`): run every refusal test on the candidate SHA, and write the sheet with the result of the gate (`../../reference/security.md` §5), with what was not checked. A rule without a proof, or a failed one, is a P0 or P1 bug. Level 3: the specialist's review before the first launch, and again after a change to access, payment or data rules; no agent stands in for it.
- **AI features**: the whole set of cases on the candidate SHA, with the model version that production will use (`../../reference/ai-features.md` §3). Below the bar the owner set: a bug like any other.
- **Manual cases** for the owner (sandbox payment, real device, notifications, wearables): a short list, each with what they should see; ideally a checklist page they can tick from their phone.
- **Real beginners**: when the version changes the experience, two or three people from the target audience try the build; note where they hesitate.
- **Timings**: have `runner` time typecheck, lint, build and E2E on the candidate SHA and note them in `PILOT.md`. An abnormal rise (`../../reference/cadence.md` §6) goes in the version report with its ticket; it does not block the build by itself.
- **Failure**: one `bug` issue per case (milestone of the version) with its severity as a `P0`–`P3` label and the case ID at the start of its title (the dashboard links them), and one line in the version's `FEEDBACK.md` in the main checkout (absolute path from the pilot) with the profile of the workstream that built it; fixed by a workstream (PR, Codex, merge); a fix is merged only after the case is replayed on the PR's SHA in a real build; new candidate SHA; redo what was touched.

## 3. Pre-build check (to the owner, by the pilot)

Release PR, candidate SHA, changelog and README naming the version (`release.mjs check`), Codex review and its SHA, real CI (`gh pr checks`), E2E on that SHA, QA sheet sent, QA pass, production-like pass, security gate (`node scripts/pilot/security-gate.mjs status --sha <candidate>`), security sheet (levels 2 and 3), open bugs. If anything is missing, say it **before** the command.

**Build time**: announced only once every PR of the build has a favorable Codex review, plus one hour of margin. If it slips, tell the owner at once with the cause and the new time; never wait to be asked. Then build with the `PROJECT.md` command; never auto-submit from a build.

## 4. Beta

- Mobile: production build → TestFlight internal group / Play internal track; check the build carries the right SHA. Web: preview or staging deploy of the candidate SHA.
- The owner runs their usual tests. Note feedback; bug → back to step 2.

## 5. Pre-submit check, then submission or production deploy

**Security gate again**, just before asking: `run --sha <sha> --stage pre-submit` for a store, `--stage production` for a website. On the same code it repeats the scans and keeps what was read; code or configuration changed since the candidate, everything is read again. `blocked`: nothing is submitted. `needs_review`: the message to the owner says what was not checked.

Same check as before the build, plus the verdict of that gate, build numbers, store release notes in every language, the text of the GitHub Release, the owner's test feedback. **Only after the owner's explicit OK on the version, the SHA and that text** (one OK, which also covers the tag and the release), one platform at a time. Distinguish: build, beta upload, submission for review, approval, actual release. Record each event only with its evidence, in the `## Release` table of `PILOT.md`.

## 6. After release

Merge to `main`, then the tag on the built commit and the GitHub Release (`../release/SKILL.md`, "publish"), then the project's own steps (`PROJECT.md`, "Versions and releases"): release receipt, version page in the docs tool, milestone closed. **The version is finished when `node scripts/pilot/release.mjs status` ends with a tick.** Then collect store reviews, support messages and analytics: the **top three frictions** go to the next version's milestone (`/pilot:product-call` to rank them). Then the pilot runs **feedback → skills** (`/pilot:learn X.Y.Z`).
