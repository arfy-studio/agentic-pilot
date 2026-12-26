---
name: pilot
description: Ship a version of a mobile app or website the way a small product team would — one pilot session plans and merges, workstream sessions build in parallel in their own git worktrees, every pull request is reviewed before merge, an acceptance pass proves the build. Use when the user types "/pilot <command>" or "/pilot:<command>" (setup, start X.Y.Z, ask, dashboard X.Y.Z, workstream X.Y.Z L, catch-up…), says "set up pilot", "start version X.Y.Z" or "launch the workstreams", or asks to build, change or fix something in a repository that has docs/pilot/PROJECT.md.
---

# pilot

One entry for every command of the pilot method, for agents without plugin namespaces. `/pilot start 1.7.0` here is `/pilot:start 1.7.0` in the docs.

Do these three steps before anything else, even for a quick question: answering from the table below, without the command's own file, gives a wrong result.

1. **Find the pilot folder.** This skill is usually a symbolic link, so resolve it physically in a shell instead of joining paths yourself:
   ```bash
   cd -P "<this skill's folder>/../.." && pwd
   ```
   The result, `<pilot>`, contains `skills/` and `reference/`. If it does not, this folder was copied instead of linked: tell the user to install it again as in the README ("Install"), and stop.
2. **Read `<pilot>/reference/hosts.md`** once per session: how your agent starts sessions, hands off tasks, picks models and gets reviews.
3. **Run the command.** The first word after `/pilot` is the command, the rest its arguments: read `<pilot>/skills/<command>/SKILL.md` in full and follow it. Its relative paths (`../../reference/…`, `scripts/…`) start from the real folder `<pilot>/skills/<command>/`. Read them from there.

No command given: list the ones below in one message, and propose `setup` if the repository has no `docs/pilot/PROJECT.md`, else `catch-up`.

| Command | Use it to |
|---|---|
| `setup` | install the method in a repository, once |
| `start X.Y.Z` | open or resume the pilot of a version, or take over one already half built |
| `dashboard X.Y.Z` | follow the version live |
| `ask [question]` | everyday questions, on a cheaper model |
| `catch-up` | get back up to speed in a repository |
| `review-issues X.Y.Z` | read a milestone and produce the scope analysis |
| `workstream X.Y.Z L` | work as workstream L |
| `scope #n` · `build #n` · `verify #n` · `deliver #n` | take one issue from plan to pull request |
| `fix-review <PR>` | run the review and fix it until favorable |
| `decisions X.Y.Z` · `product-call` | product decisions |
| `mockups X.Y.Z` · `ux-audit` | design |
| `seo [audit · connect · page · weekly · source]` | get a website found on Google and in AI answers |
| `acceptance X.Y.Z` | acceptance, build, beta, release |
| `release X.Y.Z` · `release history` | changelog, README, tag and GitHub Release; the same for past versions |
| `learn X.Y.Z` · `maintain` · `disk-cleanup` | rules learned, upkeep, disk space |
