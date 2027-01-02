# The Codex review loop

The owner never copy-pastes anything to Codex. The workstream that opened the PR runs the review itself with the Codex CLI (or the reviewer named in `PROJECT.md`: `hosts.md`, "Who reviews"), handles it and re-runs until the verdict is favorable. The pilot steps in only at the pre-merge check (and to arbitrate a contested finding).

## 1. Before each pass: a PR comment

Always post a comment before running Codex (`gh pr comment <PR> --body-file …`):
- **first review**: what was delivered, acceptance criteria with evidence, tests run and results;
- **re-review**: finding by finding (number, cause, fix with file, verification), and the new SHA.

Codex reads the previous comments: they are its context and the audit trail.

## 2. Run the review

```bash
bash scripts/pilot/codex-review.sh <PR> "vX.Y.Z · workstream L"
```

The script reads the PR, preloads linked issues and previous reviews (the Codex sandbox may not reach GitHub), creates a detached worktree on the head SHA, runs `codex exec` read-only (Codex follows `AGENTS.md`), posts **one** review on the PR (header `vX.Y.Z · workstream L · PR #n · SHA <sha>`, findings P0–P3 numbered P1.1, P2.1…, verdict, what was not checked) and prints it. It takes a few minutes: run it in the background and wait for the notification.

`PILOT_REVIEWER=codex|claude|opencode` picks the reviewer (default `codex`) and `REVIEW_MODEL=<id>` its model for a pass (`CODEX_MODEL` still works for Codex); without it, the reviewer uses its configured default. Always pass the review model of `docs/pilot/PROJECT.md` (section "Models", the strong tier): a review is never run on a lighter model to save tokens. A `model_not_found` error means the model left your plan: `codex debug models` lists the current ones. `REVIEW_LANGUAGE` sets the language of the review (default English).

**What the reviewer really saw.** An agent can write that it read everything when it did not, and its tools cut a long diff on the way. So the script compares the changed lines with the reviewer's own session log (`review-coverage.mjs`). Files not shown in full get one more pass, automatically, inside the same run. The review then ends with either "every changed line of n files" or the list of what is still missing. A lockfile is listed but does not trigger that pass. "Could not be measured" means that the log was not found: say so in the pre-merge report. The measure is about lines put in front of the model, not about how well it thought; binary and deleted files are not counted.

**What steers the reviewer.** `docs/SECURITY.md`, `docs/pilot/` and, in every folder, `AGENTS.md`, `CLAUDE.md` and the agents' own folders (`.codex`, `.claude`, `.agents`) are read from the base branch: a PR that edits them is judged by the old version, and a new one is taken out of the reviewer's copy (the setup PR keeps the rules it brings). The reviewer still sees the change in the diff. Only issues, comments and reviews by people with a role in the repository count as decisions; the rest is given to the reviewer in a separate file, as information. A PR opened by someone outside the team, a bot included, is refused until the pilot has read its diff and sets `PILOT_OUTSIDE_PR=ok`.

## 3. Handle the review

By severity, P0 first:
1. reproduce (failing test, capture, command);
2. fix, with a test that now covers the case (E2E if the symptom is visible);
3. **fix the whole class, not the line**: name the kind of mistake in a few words ("date without a time zone", "path from the old layout"), search the PR's whole diff for it, and correct every occurrence before asking for another pass. Say in the comment what you searched and how many you found. An occurrence outside the diff becomes an issue;
4. disagree: don't fix; explain with evidence in the comment and tell the pilot (the owner decides if it is a product question).

Re-run typecheck, lint, tests and the affected E2E, push (never force), comment (step 1), re-run the script. **Codex declares a finding closed**, on re-review.

**Known false positives**: "a committed function disappeared" usually comes from a stale Codex worktree. Check on the reviewed SHA (`git show <sha>:<file>`) before changing anything.

**Two passes at most** (`cadence.md`). The second pass reads only the diff since the reviewed SHA and blocks only on a P0 or P1 the fixes introduced or left open. After two passes, stop and summarise to the pilot, who merges or splits the PR. If every pass finds a new area, the PR is too big: split it. If findings circle around state (callbacks, queues, caches), write the state machine in the PR (states × events → next state, effect, test) with its invariants, and ask Codex to check the code against that table. For unknown states, one rule: when in doubt, do nothing (unless the action cannot create a duplicate).

## 4. Pre-merge check (to the pilot, in one message)

Only when Codex is **favorable on the latest SHA with no open P0 or P1** (a P2 still open at the second pass is a linked follow-up issue):
- PR link and final SHA (40 characters);
- link to the favorable review on that SHA;
- lines shown to the reviewer: all, or each file listed as missing with who read it, or why it needs no reading (a generated file). A sensitive file is never left unread;
- CI: `gh pr checks <PR>` all green on that SHA;
- the ticket's E2E on that SHA (or why there is none);
- sensitive files touched (`bash scripts/pilot/sensitive-paths.sh <base> <sha>`), with the verdict of the security gate on that SHA (`security-gate.md`) and the five lines for the owner (`security.md` §2), or "none";
- design deviations accepted by the owner, PR questions answered;
- on-device test by the owner required by the ticket? done or pending.

Nothing of this on another SHA. A commit after the favorable review means a new review.

## 5. Merge (pilot only)

```bash
bash scripts/pilot/merge-pr.sh <PR> <reviewed-sha> --base <base> [--method merge|squash] [--owner-ok "<their words>"]
```

The script refuses if the PR is not open, does not target the expected base, its head is not the reviewed SHA, or a check is not green, or if it touches a sensitive file and has no owner's OK. Never merge any other way. After the merge, check the base CI before merging the next PR.

## Severity scale (shared with acceptance)

- **P0**: security or privacy flaw, data loss, crash, wrong payment or subscription, production at risk; an agent's permissions widened or a security check loosened without a reason written in the PR for the owner to judge.
- **P1**: behaviour contradicts decisions, spec or mockups; regression; important case untested; a test deleted, skipped or made less strict so that the change passes, without a reason in the PR; code that recognises the test instead of doing the job (a tested value written in, a branch for the test environment, a check made always true); a file or data deleted that neither the ticket nor the PR explains; an exception without an issue or a date, or past its date (below).
- **P2**: fixed in the PR when it takes under 15 minutes, otherwise a linked follow-up issue: hard-coded strings or styles, missing translation, accessibility, layout tied to device model, missing test ID on an E2E journey, avoidable debt.
- **P3**: suggestion (readability, naming).

A P1 comes with a scenario that fails (steps or inputs, wrong result); without one it is a P3, except a missing or weakened test or an exception, where the gap itself is the proof. A suspected security, privacy or data-loss flaw is never lowered for lack of a scenario.

Favorable = no open P0 or P1 on the reviewed SHA. Updating the branch on the base without a conflict needs no new pass.

**Security findings** are rated against `docs/SECURITY.md` (if it exists): a listed asset exposed to a listed attacker is P0 or P1. A risk the owner accepted there is not a finding, unless the PR breaks its limit. A flaw the file does not foresee is still reported, with a line proposed for the file.

## Expiring exceptions

A temporary bypass (`eslint-disable`, `@ts-expect-error`, a relaxed rule, an import across a module boundary, a skipped test) becomes permanent when nothing ends it. Each new one carries a reason, an issue and an expiry date, on the bypass or the line above:

```ts
// pilot-exception(#123, until 2027-01-15): <reason>
```

- **P1**: a new exception without a reason, an issue or a date; an exception whose `until` date has passed, in any file the PR touches. Codex compares with the date of the review.
- **Expired in a file you touch**: remove the bypass. If that is out of proportion with the ticket, the pilot may accept a new date, with the reason written in the issue.
- **Older bypasses without the marker** do not block; mark or remove those on the lines you change.
- **Never** on the regression test of an `owner-bug` (`cadence.md` §3).
