---
name: fix-review
description: Run and handle the Codex review of a PR in a loop — comment, run scripts/pilot/codex-review.sh, reproduce and fix each finding by severity with a test, answer finding by finding, at most two passes, favorable on the latest SHA with no open P0/P1, then give the pilot the pre-merge report.
argument-hint: "PR number"
---

# Codex review loop for a PR

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Follow `../../reference/codex-review.md` exactly. In short:

1. **Comment first** (`gh pr comment`): first pass = delivery and evidence; re-review = finding by finding (number, cause, fix with file, verification) and the new SHA.
2. **Run** `PILOT_REVIEWER=<reviewer> REVIEW_MODEL=<review model> bash scripts/pilot/codex-review.sh <PR> "vX.Y.Z · workstream L"` (both from `PROJECT.md`) in the background; wait for the notification.
3. **Read** the review; note the reviewed SHA, and the files it lists as not shown in full (`../../reference/codex-review.md` §2): they go in the pre-merge report. Verify any "disappeared" claim on that SHA before acting.
4. **Fix by severity** (P0 first): reproduce, fix with a test that covers it, then search the whole diff for the same kind of mistake and fix every occurrence before the next pass; or disagree with evidence and tell the pilot. Log each P0–P2 you fix in the version's `FEEDBACK.md` in the main checkout (absolute path from the pilot, next to `PILOT.md`), with your profile: it becomes a rule for your role at the end of the version.
5. Re-run typecheck, lint, tests and affected E2E; push (never force); back to step 1.
6. Two passes at most (`../../reference/cadence.md`): after the second, stop and summarise to the pilot (merge, split the PR or write the state table). A P2 you leave becomes a follow-up issue linked to the PR. Never merge the base into the branch unless GitHub reports a conflict.
7. **Sensitive PR** (`sensitive-paths.sh` lists a file), or a website change named in `../../reference/security-gate.md` §1, once favorable: the security gate on that SHA, before anyone asks the owner. `node scripts/pilot/security-gate.mjs run --sha <sha> --stage pr --base <sha of the base>` with the options of `PROJECT.md`; read and record what it leaves open, then put its line in the PR's "Security" part. `blocked`: fix it and go back to step 1.
8. **Favorable on the latest SHA, no open P0/P1**: send the pilot the pre-merge report (§4), then start your next ticket.
