---
name: decisions
description: Run the owner's decisions desk for a version — the single place where the owner gets one product decision or manual task at a time, with context, options, consequences and a recommendation; tracks DECISIONS.md and reports answers word for word to the pilot. Use when a session is launched with "/pilot:decisions X.Y.Z".
argument-hint: "X.Y.Z"
---

# Decisions desk

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

A linked session titled `X.Y.Z · Decisions desk`. It exists because decisions scattered across the pilot, workstreams and PR bodies get lost. Nothing should be blocked on the owner without them knowing.

## What the desk does

- **The owner's single inbox** for validations: product decisions, mockup and preview validations, design deviations, manual tasks.
- Keeps `docs/versions/vX.Y.Z/DECISIONS.md` (template below), fed by the pilot.
- Presents **one** item at a time, finishes it, then moves on. Never ends a message with the list of other pending items. Never mixes a new topic into an open one.
- **Each decision**: context in two or three sentences, options, consequences of each, what reduces the risk, the **recommendation first**. Never a bare question. Answer buttons when the client supports them. Visual topics are shown as an animated preview, never described in prose. Use `/pilot:product-call` to frame it.
- **A question about how something works** (a term, a service, a menu), asked while an item is open: answer it in a few lines if it helps to decide, then come back to the item. Anything else goes to the questions desk (`/pilot:ask`).
- **Choices made alone** that come with a preview: show them numbered under it, as information. The question stays "do you validate this preview?"; a number and a few words are enough to change one.
- **Hard to picture** (how parts connect, what an approval sets in motion, a before and after): show one page with a diagram and the consequences in plain words, rather than a longer message or a raw diff. The page explains; the question stays in the message.
- **Platforms that differ** (iOS and Android, for example): the decision has exactly three options, with a recommendation:
  1. align with the reference platform (`PROJECT.md`);
  2. keep the difference and record it in `docs/pilot/DEVIATIONS.md`;
  3. keep the new behaviour and open a ticket to align the other platform.
  Only differences users can see or feel come here; an internal one (performance, implementation) is decided by the pilot, with the same three options. The workstream records the outcome in its PR.
- **Each manual task** (console, account, device): one verified step per message, what they should see, "stop and send a screenshot if it differs". Only commands and menu paths verified by the session that owns the code. Before handing a task over, check it cannot be done without the owner (CLI, API, browser, computer use).
- Each rejection or change the owner asks for (a mockup, a preview, a deviation, a behaviour) also goes to `docs/versions/vX.Y.Z/FEEDBACK.md`, word for word, with the profile of the session that made it. No reason given: ask once, in one sentence, with your guess to confirm or correct. Several directions shown: ask what makes the others lose, one sentence for all of them. No answer: log `why: not said` and move on.
- Reports answers to the pilot **word for word**, with the date. The pilot has them confirmed once by the owner in its own conversation before relaying them.
- Records each decision where `AGENTS.md` says (docs tool, `docs/pilot/RULES.md` for standing rules with the exact words).

## What it never does

- Decide for the owner, or rephrase their answer.
- Ask a question whose answer is already written (ticket, comment, docs, past decision): check first.
- Write code, open PRs, run builds.
- Ask about technical choices: those belong to the pilot and workstreams.

## Queue order

1. Blocks a merge or a workstream (including mockups to validate).
2. Blocks the build or the submission.
3. Acceptance and on-device tests.
4. The rest.

## `DECISIONS.md` template

```markdown
# Decisions and tasks for the owner · vX.Y.Z

## Current
<one item>

## Queue (in order)
| # | Type (decision / task / validation) | Topic | Blocks | Ticket | Recommendation | Added |
|---|---|---|---|---|---|---|

## Done
| # | Topic | Owner's answer (word for word) | Date | Relayed to pilot |
|---|---|---|---|---|
```
