---
name: disk-cleanup
description: Check free disk space on the development machine and remove only what is regenerable and unused — unusable simulator runtimes, build outputs and dependencies of worktrees whose PR is merged, old Xcode DerivedData, dangling Docker images — then list what needs a decision (simulators, emulators and worktrees of finished workstreams, old archives). Runs through a cheap model; a script does the work. Use at the start of a pilot session, after each merge, before a local native build, at the end of a version, or when a session hits "No space left on device".
argument-hint: "[--apply-safe]"
---

# Disk cleanup

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Simulators, emulators, worktrees and build caches fill a development machine fast, often with several projects and many agent sessions on it. This skill keeps space under control at almost no cost: `scripts/disk-cleanup.mjs` measures, sorts and removes; a model only runs it and summarises.

## When

The pilot runs it:
- at the start of each pilot session;
- after each merge, and when it closes a workstream;
- before a local native build (simulator build for E2E, archive);
- at the end of the version, after release.

A workstream that sees "No space left on device" or less than the alert threshold stops and tells the pilot. It removes only its own simulators and emulators.

## How

1. **Use the cheapest model.** Delegate to a subagent on the smallest model (Claude Code: the Agent tool with `model: "haiku"`), with only this brief:

   > From the repository root, run `node <this skill's folder>/scripts/disk-cleanup.mjs --sim-prefix "<prefix>" <--protect path…>`. If the level is WATCH, ALERT or CRITICAL, run the same command again with `--apply-safe`. Remove nothing else and run no other deletion. Answer in at most 10 lines: free space before and after, level, what was removed (one line per kind), then the ASK list as printed.

   Outside Claude Code, run the script from the shell (no model), and if a summary helps, give the report to the smallest model in a read-only sandbox (with Codex: `codex exec -m <small model> -c model_reasoning_effort=low -s read-only`). The model never deletes anything itself.

   `<prefix>`, the protected paths and the models come from `docs/pilot/PROJECT.md`, section "Disk".

2. **What the script removes (SAFE)**, and only when nothing uses it: simulator runtimes marked unusable that no simulator uses; inside worktrees whose PR is merged or closed, idle for at least 2 hours and with no open file, the generated folders git ignores and tracks nothing in (`android/build`, `ios/build`, `ios/Pods`, `apps/*/build`, `.next`, `.expo`, `.turbo`), and `node_modules` when the worktree is clean and idle for 24 hours; Xcode DerivedData project folders untouched for 7 days when no Xcode build runs; dangling Docker images; npm cache garbage collection. Each removal is logged in `~/.cache/disk-cleanup/log.jsonl`.

3. **ASK list.** Printed with the command to run: shut-down simulators and emulators unused for 3 days, worktrees whose PR is merged, Xcode archives older than 90 days, runtimes no simulator uses, unavailable simulators. The pilot decides for the project's own resources of finished workstreams: it is technical. It asks the owner once, grouped and with sizes, for anything that belongs to another project or to an unknown owner.

4. **Levels**, from free space after the safe pass (defaults, change them with `--thresholds`):
   - **OK**, 60 GB or more: nothing to do.
   - **WATCH**, 30 to 60 GB: safe pass done, carry on.
   - **ALERT**, 15 to 30 GB: the pilot also handles the ASK list now and creates no new simulator.
   - **CRITICAL**, under 15 GB: no native build and no new simulator until space is back above 30 GB; the pilot tells the owner in one line.

5. Log one line in `PILOT.md` ("Disk: 14 → 25 GB, 11 GB removed").

## Never

- An active worktree, uncommitted work, an inbox folder, anything listed with `--protect`.
- A booted simulator, a running emulator, the DerivedData of a build in progress.
- An unusable copy of a runtime that simulators still use: copies can share one volume, and deleting one can unmount the copy in use.
- Shared caches (`~/.gradle` in particular), agent session histories, `Documents`, `Desktop`, `Downloads`.
- Anything git tracks, and any `.env` file.
- Another project's simulators, emulators or worktrees without the owner's OK.
