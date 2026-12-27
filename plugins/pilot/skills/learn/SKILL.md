---
name: learn
description: Turn the refusals of a version into rules for the agents — read FEEDBACK.md and sweep the owner's rejections, Codex findings and acceptance bugs, write each reusable lesson as a learned rule with its example in the profile of the role concerned (docs/pilot/agents/), then open one PR that updates the profiles. Use with "/pilot:learn X.Y.Z" at the end of every version, after the release.
argument-hint: "X.Y.Z"
---

# Feedback → skills

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Each refusal from the owner or the reviewer is a mistake the role should never make again. This step writes it into the role's profile, so the next version's workstreams start knowing it. Read `../../reference/agents/README.md` first.

## 1. Collect every refusal of the version

Start from `docs/versions/vX.Y.Z/FEEDBACK.md`, then sweep what was not logged:

- `DECISIONS.md` (Done): mockups, previews, deviations or behaviours the owner rejected or asked to change, and their words.
- Codex reviews of the version's PRs: every P0, P1 and P2 that was fixed (`gh pr list --search "milestone:vX.Y.Z" --state all`, then the reviews of each).
- Acceptance: every `bug` issue of the milestone, and what the owner found in beta.
- "Choices made alone" of the PRs and the previews: the ones the owner changed. One they said nothing about is neither a refusal nor a taste.
- The owner's corrections in the pilot's conversation ("no", "not like that", "I said…").

## 2. Keep what is reusable

For each refusal, ask: would a rule have prevented it, on another ticket? Keep it if yes. A taste about a single screen is dropped, unless it happened twice or the owner gave a reason that holds elsewhere. Then route it:

| The lesson is… | It goes to |
|---|---|
| how one role should work | that role's profile, `docs/pilot/agents/<profile>.md` (several roles: each one) |
| something Codex should check on every PR | also `AGENTS.md`, review guidelines |
| what the owner likes or turns down in what they see | `docs/pilot/TASTE.md`, one line: chosen, turned down, why in their words. No reason said: leave it out, don't guess one |
| a standing instruction in the owner's words | `docs/pilot/RULES.md`, with the date and exact words |
| a pitfall of the method itself, not of this project | a draft for `lessons.md` upstream (step 5) |
| **the same kind of refusal, or of Codex P0–P2, for the second time** | a mechanical check (below), not another line of prose |

**Second time = promote.** It counts as a second time when it appears twice in this version, or when a learned rule, `RULES.md` or `AGENTS.md` already forbids it. Take the strictest level that can express the rule (`../../reference/method.md`, "Enforcement"): type or compiler option, import boundary, lint rule, then test or CI check.
- The check is small and the current code passes it: include it in this step's PR, with proof that it fails on the refused example.
- Otherwise: open an issue in the next version's milestone (the check, the refusals that caused it, the violations to fix) and link it in the PR. The prose rule stays until the check runs.
- No machine can judge it (taste, tone, product sense): sharpen the prose rule and say why it stays prose.

## 3. Write the rules

In the profile's "Learned rules" section, newest first, in the format of `../../reference/agents/README.md`: the rule in one imperative line, the source, **the example that caused it** (what was refused, with its link, and what was accepted instead), when it applies, and the model that made the mistake (Model column of `PILOT.md`). A rule that an older one already states: sharpen the old one instead of adding a twin. A rule that contradicts an older one: replace it and say so. About twenty rules per profile at most; merge or prune beyond that.

**Model tiers**: read the `escalated:` lines of the workstream files. A role whose tasks moved up a tier several times for the same kind of task gets its tier changed in its profile's "Model" section (or a delegation rule narrowed), with the escalations as the example. A role that never needed its tier can be proposed one tier lower, as a question for the pilot, never for code, merges or reviews.

**Replay the ones that matter**, about three per version: a refusal by the owner, a P0 or a P1 whose rule stays prose. A rule can read well and change nothing.
1. Prepare the blind copy of `../../reference/model-routing.md`, "When a model changes", step 2: the commit before the mistake, the text of the ticket, the project's rules, nothing pushed, no mention of the refusal.
2. Run a fresh session on the role's model: once **without** the new rule, twice **with** it. Only the part of the ticket that went wrong, with a short time budget.
3. Read the result:
   - the mistake stays away both times with the rule, and came without it: keep it;
   - it comes back with the rule: reword it and replay once, else make it a check, or drop it;
   - it does not come even without the rule: the rule may be useless. Keep it only for a P0, a P1 or an owner's refusal seen twice, and say so.
4. Write the "Replayed" line of the rule. Three runs are a sign, not a proof. A taste, a tone or a case that needs a device cannot be replayed: write why.

Mark each `FEEDBACK.md` entry with what it became (`→ ux-ui-designer R4`, `→ check: no-restricted-imports`, `→ check: #123`, `→ TASTE.md`, `→ dropped: one-off`).

## 4. One PR

Branch `docs/learn-vX.Y.Z`, PR `docs: feedback → skills vX.Y.Z` with a table: refusal (link) → rule (profile, number), check (or its issue) or dropped (why). If a reference duration moved (`../../reference/cadence.md` §6), update "Baseline timings" in `PROJECT.md` in the same PR. Run the Codex review loop (`/pilot:fix-review`), then ask the owner for their OK in one short message, since these rules steer every agent (`../../reference/security.md`), and the pilot merges it with `--owner-ok`. The message says: how many rules per profile, which ones became checks, which ones were replayed and what it showed, what was added to their taste page (they correct it if it is wrong), and the three that matter most.

## 5. Upstream (optional)

Lessons that are not specific to this project (they would help anyone using the method) can be proposed to the method's public repository, as a new lesson or a rule in a base profile. Draft it without any project, product or person name; publishing it is the owner's call.
