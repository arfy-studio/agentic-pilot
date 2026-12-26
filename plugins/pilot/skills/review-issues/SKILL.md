---
name: review-issues
description: Read every issue of a version milestone (bodies and comments) and produce the scope analysis — what the version does, size, mockup status, dependencies, open questions, gaps and contradictions, development order. First step of every version; also use it to tidy a milestone before planning. Read-only on code.
argument-hint: "X.Y.Z"
---

# Review the issues of a version

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Read `../../reference/method.md` and `docs/pilot/PROJECT.md`.

1. **Read everything** (comments included: the owner's decisions are often there and override the body):
   ```bash
   gh issue list --milestone vX.Y.Z --state all --limit 300 --json number,title,labels,state
   gh issue view <n> --json title,body,comments,labels
   ```
   More than ~25 issues: split the reading across subagents, one batch each, and ask them for the table below.
2. **Per issue**: size (S/M/L/XL), visible or not, mockup (linked / to do / none needed), dependencies, open questions, platforms, extent (minimum or full version; not said: the minimum), acceptance criteria clear or not, and for each one how it will be proven (command, test or capture). A criterion nothing can prove is vague: rewrite it, or ask if it is a product question.
3. **Gaps and contradictions**: issue referring to another milestone, question "to decide before implementation" without an answer, vague criterion, two issues touching the same files, issue contradicting a decision or `RULES.md`, missing labels or milestone, XL issue to split, a performance or quality goal without a figure ("make it faster": propose the measure, the target and where it is measured).
4. **Fix what is yours to fix**, without asking: labels, milestone, splitting an XL issue into stacked issues, linking duplicates, writing missing acceptance criteria from the comments. Log each change.
5. **Product questions** (behaviour, copy, scope, priority) go to the owner through `/pilot:decisions`, each with context and a recommendation. Technical questions: decide them and note the decision in the issue.
6. **Order**: blockers first, risks early, finished vertical slices rather than ten screens started.

Output (short, for the pilot and the owner):
- the version in three lines and its theme;
- the table (issue, size, mockup, deps, questions);
- gaps found and what you fixed;
- product questions sent to the decisions desk;
- the proposed order.
