---
name: scope
description: Scope an issue before any code — design gate (every visible screen and state has a mockup), reuse of existing code, plan in the workstream file with files, data, flags, events, planned unit and E2E tests, risks and numbered questions. No branch, no code.
argument-hint: "#issue"
---

# Scope an issue

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

1. Read `CLAUDE.md`, `docs/pilot/PROJECT.md` (product compass), the issue with its comments (`gh issue view <n> --json title,body,comments`), and the related decisions. The ticket touches a behaviour that exists on several platforms: read `docs/pilot/DEVIATIONS.md` too, if it exists. A difference recorded there is intended; don't plan to "fix" it.
2. **Design gate** (`../../reference/ux-method.md` §2): list the screens, states and components touched, for every platform concerned. For each, find the mockup in `design/` (look at the preview image, then the source). More than 8 screens: use a subagent.
   - Missing, or different from what the issue asks: **stop on that part**. Write the request ready to paste into the design tool (screen, what is missing, starting mockups, languages, platforms, states, reduced motion) and give it to the pilot. Don't plan the missing part; never invent it.
3. **Bug ticket: reproduce it first**, on the up-to-date base, with the project's verify recipe ("Find a feature" when the report is vague). It no longer happens: replay it on the version that was reported, find what fixed it, add the missing test, and tell the pilot instead of coding a fix. You cannot reproduce it on either: say what you tried; never fix a guess.
4. Look for what already exists in the code to reuse (components, tokens, hooks, helpers), and have `scout` read the merged PRs and fixes on the same files: a bug fixed there more than once goes into the plan's risks, with the test that will keep it out. First ticket of a new architecture with no validated pattern to copy: tell the pilot before planning, it may need a golden module (`../../reference/method.md`).
   **The ticket asks the user something** (a permission, sign-in, consent, a plan, a rating) or adds a pop-up: search the code for every other place that asks the same thing, in other words too, and read `docs/pilot/JOURNEYS.md`. The plan says what each place does once the answer is known, and which chained journey proves it (`../../reference/cadence.md` §7).
   **The ticket adds or changes a feature that calls an AI model**: read `../../reference/ai-features.md`. The plan says what a good answer is, what it must never do, what it can reach, and which cases will prove it.
5. Write the plan in the workstream file (`../workstream/SKILL.md` template), no wider and no narrower than the extent written in the issue (none: the minimum that meets its criteria): mockups, data and migrations, files, flags and remote config, analytics events, dependencies, unit tests and **E2E planned**, risks, numbered questions.
6. Decide technical questions yourself and note the decision. Product questions go to the pilot. A difference between platforms that `DEVIATIONS.md` does not cover goes to the pilot with the three options of `../decisions/SKILL.md`.
7. No open product question: continue with `/pilot:build`. Otherwise report the plan in ten lines and the questions, and work on another part meanwhile.
