# Running the method in the cloud

A Claude Code project can run each session as a thread in its own cloud container. Work goes on with the laptop closed, and the owner follows and answers from anywhere. The roles and rules do not change; the plumbing does. Read this when the session has no access to the owner's machine.

## What runs where

| In the cloud (default) | On the owner's machine |
|---|---|
| code, unit tests, web E2E, reviews, merges, docs, maintenance | iOS simulators and native iOS builds, anything behind an account signed in on that machine, physical devices |

A version can mix both: code workstreams in the cloud, acceptance of the native build on the machine. The pilot writes where each session runs in the "Worktree" column of `PILOT.md` (`cloud` or the path).

## What changes

- **One thread per workstream.** The coordinator of the project opens it, with the same brief as `/pilot:start` gives a session. The clone replaces the worktree. Push the branch at every stop: a container is temporary, and unpushed work disappears with it.
- **Containers share no disk.** An absolute path to `PILOT.md` in "the main checkout" means nothing in another thread. Keep the version folder (`PILOT.md`, `DECISIONS.md`, `FEEDBACK.md`, `workstreams/`) in the project's shared folder, and write that path in every brief. The last write wins: each session writes only its own workstream file, reports the rest to the pilot (refusals included), and re-reads a shared file just before changing it.
- **GitHub through REST.** Commands that use GraphQL (`gh pr view`, `gh pr create`, `gh issue list`, `gh repo view`) can be refused. Use `gh api repos/{owner}/{repo}/…`. `merge-pr.sh` switches to REST by itself. `codex-review.sh` and the live dashboard do not: run the dashboard from the owner's machine or its GitHub workflow.
- **Codex through its GitHub app.** Without the Codex CLI, comment `@codex review` on the PR. The same rules apply: evidence comment first, two passes at most, favorable only on the latest SHA. Read which commit the answer covers before counting it. No answer: tell the owner the app is not connected to this repository.
- **Wait for events, don't poll.** Subscribe to the PR's activity and end the turn; plan one later check in case nothing arrives. A thread that waits for an event is not a silent session: the 20-minute status is for sessions that are working.
- **Hosts can be refused.** If the network policy blocks one, name it to the owner once, as an authorization task, and carry on with the rest.
