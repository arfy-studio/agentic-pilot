---
name: verify
description: Verify an issue before opening its PR — typecheck, lint, tests, translations, E2E on a release build, captures of every touched screen at the tier-1 sizes and languages compared with the mockups, offline, first launch, long text, reduced motion, screen reader, experience checklist. Never says done while a point fails.
argument-hint: "#issue"
---

# Verify an issue

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Don't say it is done while a point fails.

1. Typecheck, lint, unit tests, translations check, database tests (commands in `PROJECT.md`). Fix until green. No new exception without a reason, an issue and a date, and none past its date in the files you touched (`git grep -n "pilot-exception(" -- <files>`). A check clearly slower than "Baseline timings" (`../../reference/cadence.md` §6): find out whether your change caused it, and note it in the workstream file and your report.
2. **Use the change in the running product**, following the project's `.claude/skills/verify/SKILL.md` (a nested one wins for the package you touched). Green tests don't replace this step. No recipe: work out how to start the product, then commit what worked from `../setup/templates/verify-skill.md`. A recipe that steered you wrong: fix it in this PR. A screen added, moved or renamed: update its "Find a feature" table in the same PR (older recipe without one: add it, from the template).
   **Shared code changed** (used by screens outside the ticket): name the one fact that makes the change safe for them, and prove it by running the real code. A list of callers is not proof. Not proven: say so in the PR.
   **Sensitive area touched** (`docs/pilot/sensitive-paths.txt`, `docs/SECURITY.md`): write the refusal test (`../../reference/security.md` §3): no session, another account, a tampered identifier, an expired plan, whichever apply, against the real server or database rules. It fails when the protection is removed; check that once. No proof, no PR.
   **A feature that calls an AI model**: run its cases, three times each at least, and plant an order in what it reads (`../../reference/ai-features.md` §3 and §4). Put the figures in the PR: runs that pass, cases that pass every time, model and version.
   **Your own logic, one input that no test uses**: try it. A right answer on the tested values only means that the code was fitted to the tests.
3. E2E of the ticket on a **release** build (simulator, emulator or preview deploy), on the current SHA. E2E checks behaviour (navigation, state kept, no crash), not visuals (step 4 does); a bug fix adds the test that reproduces it.
   **Onboarding, sign-in, payment, a permission or a pop-up touched**: also run the chained journey that goes through it, from a fresh install to the main screen without reset (`../../reference/cadence.md` §7), and update `docs/pilot/JOURNEYS.md` in this PR.
4. Captures of every touched screen at the tier-1 sizes of `PROJECT.md`, in the source language and the most fragile one (longest text, non-Latin script). Compare with the mockups; fix unjustified gaps, list the others in the workstream file.
5. Offline, first launch, long text, reduced motion, screen reader on the main elements, large text.
6. **Gestures, not only screens**: keyboard over fields, camera/photo, mic, back gesture, rotation or resize where relevant.
7. **Experience checklist** against the product compass and the charter (`../../reference/ux-method.md`): would this read as AI-made anywhere? Is the hierarchy obvious to a first-time user? Look at the captures of step 4 with `../../reference/design-quality.md` (§2 to §4), and run its mechanical check (§5) if the project uses it. Fix what the build added; a reflex already in the validated mockup is reported to the pilot, not changed here.
8. Tick the definition of done in the workstream file and summarise. Then `/pilot:deliver`.
