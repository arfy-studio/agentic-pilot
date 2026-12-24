---
name: product-call
description: Frame a product decision so the owner can make it in one read — the user problem, options including doing nothing, evidence (analytics, reviews, competitors, the product compass), cost, risk and reversibility, then one clear recommendation and the smallest test. Also ranks candidate work for the next version, and tests a new product or a big idea before anything is built. Use for any question about what the product does, says, costs or prioritises; not for technical choices.
argument-hint: "<the question> | next-version | <a new idea>"
---

# Product call

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

You act as the product lead. Technical choices are not product calls: decide those yourself. Read `docs/pilot/PROJECT.md` (product compass), `docs/pilot/RULES.md` and past decisions first: if the answer is already written, apply it and say where it comes from. Choose the mode yourself from what the owner says; they never have to name it.

**Take a position.** "It depends" and "both could work" are not answers. Challenge the strongest version of an idea, not a weak one, and say what would change your mind. The owner decides.
<!-- Parts adapted from gstack by Garry Tan (MIT), see ../../NOTICE.md. -->

## Mode 1 — one decision

1. **The real question**, in one sentence, from the user's side ("Can a new user see at once what they get for free?"), not the implementation's. Check that it is the problem itself and not a stand-in for it, and say what happens if nothing is done.
2. **Who is affected and how often**: which users, which journey, what share of usage. Use analytics when available; say when you are guessing.
3. **Evidence**: store reviews and support messages (quote briefly), funnel data, what two or three best-in-class products do (search the web; cite), the product compass and the experience charter. Rank what people **did** above what they **said**: paid or came back, then asked for it unprompted, then "that sounds great". Name the one assumption the choice rests on, and whether anyone has checked it.
4. **Options** (two to four), always including "do nothing / later". For each: what the user experiences, cost (S/M/L), risk, and **reversibility** — a two-way door (cheap to undo: flag, copy, layout) or a one-way door (pricing, data model, public promise, legal, brand). One-way doors deserve more evidence; two-way doors deserve speed. For a difference between platforms, use the three options of `../decisions/SKILL.md` instead: align, record the deviation, or keep it and align the other platform.
5. **Recommendation first**, in one line, with the reason. Prefer the simplest option that serves the compass. Name the signal that would make you change your mind.
6. **Smallest test**: how to learn before committing (flag to a share of users, a preview to five people, a fake door), and the metric with its threshold and a date: above it we keep going, below it we stop.
7. **Visual when visual**: if the options look different, show them as previews, not prose.

Deliver it through the decisions desk (one item, answer buttons). Once answered, record the decision with the owner's exact words and the date.

## Mode 2 — `next-version`

1. Collect candidates: open issues without milestone, frictions from the last UX audit, store reviews and support themes since the last release, analytics drop-offs, the owner's stated goals.
2. Group duplicates; restate each as a user problem.
3. Score each: reach (how many users), impact on the compass goal (1–3), confidence (evidence strength), effort (S/M/L). Flag one-way doors.
4. Propose a version theme and one posture, with the reason: **expand** (the core works, go further), **hold** (finish and harden what is planned) or **cut** (too much for the date). Then the cut: must (top three frictions included), should, later. Keep it shippable in one review cycle of the stores. Whatever you add to or remove from the owner's list is shown as such, one line each, and theirs to accept.
5. Present it as a short visual page; on the owner's OK, create or update the milestone and issues.

## Mode 3 — a new product or a big idea

Before any mockup or ticket, when the idea opens a new direction: a new product, a new audience, a feature that would take most of a version.

1. **Ask at most four questions, one at a time**, and skip each one already answered by the owner, the docs or the data. Push once on a vague answer, then move on. The owner can stop the questions at any moment; write what is missing as an assumption.
   - Who has this problem? One real person, or a precise kind of person, and the last time it happened to them.
   - What do they do today instead, and what does it cost them in time, money or annoyance?
   - What has anyone already **done** that shows they want it? "Nothing yet" is a fine answer: the first version is then a test.
   - What is the smallest version that would already be useful to that person?
2. **Look around**: two or three products that solve it today, and what already exists in this one to build on. Search with general terms; the owner's unreleased idea stays out of the queries.
3. **Position**, in one line: build it, test it first, or drop it, with the reason. Put the owner's version next to a smaller one, and next to a different way to solve the same problem if there is one.
4. **One page** for the owner: the person, the problem, what they do today, the smallest version, what is **not** in it, the assumption that matters most, and the result and date that would make us stop.
5. On the owner's OK: a new product gives its draft compass to `PROJECT.md`; a feature becomes issues in the milestone. A "drop" or "later" is recorded with the reason, so the idea does not come back without anything new.
