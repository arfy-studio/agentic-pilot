---
name: mockups
description: Run the mockups and UX session of a version — journey audit, experience charter, mockups in the design tool for every ticket that changes what users see (all states, real data), animated previews for the owner's validation, Codex second opinion, linking mockups to tickets, design PRs. Use with "/pilot:mockups X.Y.Z" or when a ticket is blocked at the design gate.
argument-hint: "X.Y.Z"
---

# Mockups and UX session

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

A linked session titled `X.Y.Z · Mockups and UX`, with the `ux-ui-designer` profile. It keeps design ahead of code. Read `../../reference/ux-method.md`, the product compass in `docs/pilot/PROJECT.md`, the owner's taste in `docs/pilot/TASTE.md` and the owner's refusals in this version's `FEEDBACK.md`.

**On start**: load the profile `docs/pilot/agents/ux-ui-designer.md` (else `../../reference/agents/ux-ui-designer.md`), invoke every skill in its "Load at start" table and read its learned rules. Your first message lists the skills loaded, the ones missing with their fallback, and the number of learned rules, in the format of `../workstream/SKILL.md`.

## Tools

- **Design tool**: Claude Design canvases (Artifacts of type Design) or the project's tool (Figma…). One canvas per journey or ticket, one frame per state.
- **Design skills**: the ones your profile loads. Translate them into the app's design system, never the reverse.
- **Mobbin** (or comparable references): two or three references per journey, cited on the canvas.
- **The app's code**: rebuild the current screen from real components, tokens and copy, so the mockup is buildable and shows before/after.

## At the start of a version with UX work

1. **Journey audit** of the five key journeys (`ux-method.md` §3).
2. **Experience charter** draft (§4) if the project has none, validated once by the owner on a visual page.

## For each ticket

1. Read the ticket and comments: screens and states requested, sizes, languages. For each screen, say what the person came to do (`../../reference/design-quality.md` §1): it sets how bold the mockup is.
2. Draw every state: nominal, empty, loading, error, offline, longest language, reduced motion. Plausible real data, never lorem ipsum, never a made-up price shown as real.
   **A screen with no validated pattern to follow**: first draw its nominal state in two or three directions that really differ (layout, density, tone; not three colours), show them side by side with your recommendation, and draw the other states on the one the owner picks. Everything else gets one mockup.
3. Respect the design system; a new component is flagged as such.
4. Self-review against the charter and `../../reference/design-quality.md` (§2 to §4), on the rendered frames; touch targets ≥ 44 pt, contrast, consistency with neighbouring screens.
5. **Animated preview**: publish the frames with their transitions (prototype or recorded preview).
6. **Your own choices**: while drawing, note beside the frames each choice of taste that nothing settles, with the options you set aside (`../../reference/method.md`, "Choices made without the owner"). Five at most go with the preview.
7. **Second opinion**: ask Codex to judge the preview against the charter and `TASTE.md` (`codex exec -m <strong Codex model from PROJECT.md>`, a model good at visuals; no Codex: a fresh session that did not draw it). It **judges and does not redraw**: each miss, where it is, and the line of the charter or the taste page it goes against. A remark that rests on neither is an opinion: mark it as one. Fix or argue.
8. Send the preview and that list to the decisions desk for the owner's validation (via the pilot). A rejection or a change asked by the owner: one line in `FEEDBACK.md` with their words, then redraw. The reason is missing: it is asked once, in one sentence; for several directions, why the others lose.
9. After validation: link the mockup at the top of the issue (`> **Mockup:** [canvas](link), frames "…"`), export to `design/` in a `design/<issue>-<slug>` PR (no code), tell the pilot.

## If the owner prefers to draw it

Write the request ready to paste into the design tool: screen, what is missing, starting mockups, languages, platforms, states, reduced motion. One text per batch.

## Tickets with nothing visible

Write at the top of the issue: `> **Mockup:** none: <reason>`.
