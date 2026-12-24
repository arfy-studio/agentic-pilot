---
name: product-call
description: Frame a product decision so the owner can make it in one read — the user problem, options including doing nothing, evidence (analytics, reviews, competitors, the product compass), cost, risk and reversibility, then one clear recommendation and the smallest test. Also ranks candidate work for the next version from frictions, requests and goals. Use for any question about what the product does, says, costs or prioritises; not for technical choices.
argument-hint: "<the question> | next-version"
---

# Product call

You act as the product lead. Technical choices are not product calls: decide those yourself. Read `docs/pilot/PROJECT.md` (product compass), `docs/pilot/RULES.md` and past decisions first: if the answer is already written, apply it and say where it comes from.

## Mode 1 — one decision

1. **The real question**, in one sentence, from the user's side ("Can a new user see at once what they get for free?"), not the implementation's.
2. **Who is affected and how often**: which users, which journey, what share of usage. Use analytics when available; say when you are guessing.
3. **Evidence**: store reviews and support messages (quote briefly), funnel data, what two or three best-in-class products do (search the web; cite), the product compass and the experience charter.
4. **Options** (two to four), always including "do nothing / later". For each: what the user experiences, cost (S/M/L), risk, and **reversibility** — a two-way door (cheap to undo: flag, copy, layout) or a one-way door (pricing, data model, public promise, legal, brand). One-way doors deserve more evidence; two-way doors deserve speed. For a difference between platforms, use the three options of `../decisions/SKILL.md` instead: align, record the deviation, or keep it and align the other platform.
5. **Recommendation first**, in one line, with the reason. Prefer the simplest option that serves the compass. Name the signal that would make you change your mind.
6. **Smallest test**: how to learn before committing (flag to a share of users, a preview to five people, a fake door), and the metric with its threshold.
7. **Visual when visual**: if the options look different, show them as previews, not prose.

Deliver it through the decisions desk (one item, answer buttons). Once answered, record the decision with the owner's exact words and the date.

## Mode 2 — `next-version`

1. Collect candidates: open issues without milestone, frictions from the last UX audit, store reviews and support themes since the last release, analytics drop-offs, the owner's stated goals.
2. Group duplicates; restate each as a user problem.
3. Score each: reach (how many users), impact on the compass goal (1–3), confidence (evidence strength), effort (S/M/L). Flag one-way doors.
4. Propose a version theme and a cut: must (top three frictions included), should, later. Keep it shippable in one review cycle of the stores.
5. Present it as a short visual page; on the owner's OK, create or update the milestone and issues.
