---
name: deliver
description: Open the pull request of a verified issue — push the branch, fill the PR template (Closes #n, evidence, captures vs mockups, E2E with SHA, experience checklist, deviations, what the owner must test), check labels and milestone, then start the Codex review. Use after /pilot:verify.
argument-hint: "#issue"
---

# Deliver an issue

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

1. Size check: under ~400 changed lines of code excluding tests and assets (`../../reference/cadence.md`). Otherwise split into stacked PRs before opening.
2. Update the workstream file (status "in review", log, deviations).
3. Push the branch (never the base, never force).
4. `gh pr create` to the base, filling `.github/pull_request_template.md`: `Closes #n`, summary, acceptance criteria ticked with evidence, captures next to mockups, tests and results with the SHA, experience checklist, **Release note** (one sentence for the person who uses the product, or "none"; `CHANGELOG.md` itself is written at the end of the version), design deviations, **Choices made alone** (from the workstream file, five at most, or "none"), what the owner must test, **Skills used** (from your launch message, and any loaded since), and **For the owner** (or "nothing"). Title and labels per `AGENTS.md` (`[vX.Y.Z · L] <title>`), milestone of the version. Re-read with `gh pr view --json labels,milestone`.
5. Go through the second list of `../../reference/security-checklists.md`, then comment on the issue with the PR link.
6. Start the review loop: `/pilot:fix-review <PR>` (first pass).
