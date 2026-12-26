---
name: catch-up
description: Get back up to speed at the start of a session in a repository using the pilot method — branch, git status, recent commits, current milestone, open PRs and their Codex verdicts, PILOT.md and active workstream files — then a five-line summary and a proposed next action. Use when a session starts without a clear role.
model: haiku
---

# Catch up

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

If this session is a pilot, use `/pilot:start X.Y.Z`; a workstream, `/pilot:workstream X.Y.Z L`. Otherwise:

1. Read `CLAUDE.md` and `docs/pilot/PROJECT.md`.
2. Current branch, `git status`, last commits.
3. Current milestone and open PRs (`gh pr list`, `gh issue list --milestone …`) with their latest Codex verdict.
4. The version in progress in `docs/versions/`: its `PILOT.md`, active workstream files, logs and questions.
   No `PILOT.md` for a version that has commits, branches or PRs, or a PR outside any milestone: say so, and propose `/pilot:start X.Y.Z`, which takes the version over where it stands.
   `node scripts/pilot/release.mjs status`, if the project has it: a version that shipped without its tag or release goes in the summary, with `/pilot:release X.Y.Z`.
5. Summarise in five lines: where we are, what is left, what blocks, and the next action you propose. Then do it if it is technical; wait only if it is a product decision.
