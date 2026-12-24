---
name: ux-audit
description: Audit the key user journeys of a mobile app or website against best-in-class references — walk each journey, capture every screen, rank frictions (confusion, dead ends, extra taps, generic AI look, missing feedback), propose fixes and the tickets they become, and draft or update the experience charter. Use at the start of a version with UX work, after bad store reviews, or before a redesign.
argument-hint: "[journeys to audit]"
---

# UX audit

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Read `../../reference/ux-method.md` and the product compass in `docs/pilot/PROJECT.md`.

1. **Pick five journeys** (or the ones given): first launch, the core loop, paying, finding content, coming back after a week. Confirm them in one line, don't wait.
2. **Walk each journey** in the current build (simulator, emulator, browser), at a tier-1 size, from a fresh state. Capture every screen and transition; count taps and decisions.
3. **References**: two or three comparable best-in-class journeys (Mobbin or similar). Note what they do better, concretely.
4. **Frictions**, ranked P0–P3 with the same scale as reviews: confusion about what to do or what is accessible, dead ends, too many steps, unclear hierarchy, missing feedback or motion, inconsistent patterns, copy or visuals that read as AI-made, accessibility gaps. `../../reference/design-quality.md` gives the list, the floor and the limit on choices; each friction points at a capture.
5. **Evidence from users** when available: store reviews, support messages, analytics funnels. Quote briefly, don't speculate.
6. **Fixes**: for each friction, the proposed change, its size, and the issue it becomes (draft the issues; create them in the right milestone).
7. **Charter**: draft or update the one-page experience charter, with the AI-made reflexes to avoid here and the ones chosen on purpose.

Output: a visual page (published preview) with one section per journey (before captures, references, ranked frictions, proposed fixes), plus the list of issues. The owner validates on that page, not on text.
