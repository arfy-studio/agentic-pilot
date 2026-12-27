# Running pilot in your agent

The method is the same in every agent; only the plumbing changes. The skills are written with Claude Code's words. This file translates them. Find your column, read it once, and apply it wherever a skill uses the word on the left. Commands were checked in December 2026; if one fails, look at the tool's `--help` before giving up.

## Translation

| The skills say | Claude Code | Codex | Grok Build, Copilot CLI, Antigravity CLI | OpenCode, Hermes, OpenClaw |
|---|---|---|---|---|
| `/pilot:start 1.7.0` | as written | `$pilot:start 1.7.0` (plugin) or `$pilot start 1.7.0` (linked skill) | as written | `/pilot start 1.7.0` |
| "load a skill", "the Skill tool" | Skill tool | read the skill's `SKILL.md` from your skills list | your skill tool, or read its `SKILL.md` | your skill tool, or read its `SKILL.md` |
| `CLAUDE.md` (builder's rules) | `CLAUDE.md` | `AGENTS.md`, section "How we work" | `AGENTS.md`, section "How we work" | `AGENTS.md`, section "How we work" |
| `scout`, `runner` subagents | the plugin's subagents | a subagent: `explorer` for scout, `worker` for runner | `spawn_subagent` (Grok Build), `task` with `pilot:scout` or `pilot:runner` (Copilot), `invoke_subagent` with `research` or `self` (Antigravity) | your subagent tool: `explore` or `general` (OpenCode), `delegate_task` (Hermes), `sessions_spawn` (OpenClaw) |
| "linked session" | desktop app session | terminal session (below) | terminal session (below) | terminal session (below) |
| Strong, standard, light model | `opus`, `sonnet`, `haiku` | the Codex column of `model-routing.md` | the "Your agent" models of `PROJECT.md` | the "Your agent" models of `PROJECT.md` |
| Artifact | Artifact | a file in the repository, or the project's preview host | same | same |

- **Commands you give the owner**, and the ones you put in a launch command, use the form that works here: the one they typed. In Codex, `pilot:start` in your skills list means the plugin is installed; a single `pilot` means the skill is linked. Grok Build also accepts the bare name (`/start`), except for `dashboard`, which is a command of its own: keep the `pilot:` prefix everywhere.
- **Both instruction files exist?** Read both. A repository can be built by several agents: a rule that applies to all of them belongs in `AGENTS.md`, and `CLAUDE.md` can point to it. Antigravity never loads `CLAUDE.md` by itself.
- **Briefs for `scout` and `runner`**: your subagent does not know these roles. Give it the text of `../agents/scout.md` or `../agents/runner.md` as its instructions, then the task. No subagent tool, or no cheaper model for it: do the step yourself. Copilot and Antigravity tell their model to change a subagent's model only when the owner's instructions ask for it: the tiers of `PROJECT.md` are that instruction. In Antigravity, a custom subagent takes `model: flash` or `model: pro`, not a model ID.
- **The project's verify recipe** stays at `.claude/skills/verify/SKILL.md`. It is a plain file: read it by its path, even if your agent does not list it. It is not the `verify` command of pilot.
- **Permissions**: never widen them yourself. If your sandbox blocks the network or writes to `.git` (Codex does by default), then `git commit`, `git push`, `gh` and the review script need an approval: ask for it, and tell the owner once which commands come back most often so that they can allow them.

## Launching a session

The owner must be able to see and answer every session. In a terminal, `tmux` gives that: one named window per session, started by the pilot. This also works for Claude Code without its desktop app.

```bash
git worktree add ../<repo>-ws/<L> -b <branch> <base>
tmux new-session -d -s pilot-<L> -c "$(cd ../<repo>-ws/<L> && pwd)"
tmux send-keys -t pilot-<L> '<launch command>' Enter
```

| Agent | Launch command (add the model of the profile's tier) |
|---|---|
| Claude Code | `claude --model <alias> "/pilot:workstream X.Y.Z L. Brief: <path>"` |
| Codex | `codex -m <id> "\$pilot:workstream X.Y.Z L. Brief: <path>"` |
| Grok Build | `grok -m <id> "/pilot:workstream X.Y.Z L. Brief: <path>"` (`grok models` lists the IDs) |
| Copilot CLI | `copilot --model <id> -i "/pilot:workstream X.Y.Z L. Brief: <path>"` (`/model` lists the IDs) |
| Antigravity CLI | `agy --model <id> -i "/pilot:workstream X.Y.Z L. Brief: <path>"` (`agy models` lists the IDs) |
| OpenCode | `opencode -m <provider/model> --prompt "Use the pilot skill: workstream X.Y.Z L. Brief: <path>"` |
| Hermes | `hermes -m <model>`, then, once it is ready, `/pilot workstream X.Y.Z L. Brief: <path>` as a second `send-keys` |
| OpenClaw | `openclaw tui --local --session pilot-<L> --message "/pilot workstream X.Y.Z L. Brief: <path>"` |

**The questions desk** (`/pilot:ask`) starts the same way, in the main checkout, without a worktree or a brief: replace the text in quotes with `/pilot:ask` (`\$pilot:ask` in Codex, `Use the pilot skill: ask` in OpenCode, `/pilot ask` in Hermes and OpenClaw), take the **standard** model and name the window `pilot-ask`. In Claude Code: `claude --model sonnet "/pilot:ask"`. One is enough for the project, whatever the version.

A question about the current session itself does not need it: `/btw <question>` in Claude Code, Grok Build and OpenClaw, `/side` in Codex, answers beside the conversation without adding to it. In Claude Code it reads the conversation at the reduced price and has no tools.

- **The brief is a file**, `docs/versions/vX.Y.Z/briefs/<L>.md` in the main checkout, given by its absolute path: a long prompt breaks on shell quotes. It holds the mission, the profile and the paths that `start` lists. In Codex, `$` must reach it unexpanded.
- **The worktree must see pilot.** Installed for the user, as in the README, it does. A link made inside the repository and not committed is missing from a new worktree: make it again there.
- **Check that it started**: read the window after a few seconds (`tmux capture-pane -p -t pilot-<L>`). A question about trusting the folder or signing in is for the owner. Until the folder is trusted, Grok Build does not read `AGENTS.md`, so it follows none of the project's rules.
- **Tell the owner once** how to watch: `tmux attach -t pilot-<L>`, and `Ctrl-b d` to leave without stopping it.
- **No `tmux`** (or Windows without WSL): give the owner one command per session to paste in a new terminal. Everything else is the same.
- **One agent can launch another**: a Codex pilot can run a Claude Code workstream. Write the agent in the Model column of `PILOT.md`.

## Isolation

A permission prompt asks before a mistake; isolation limits what the mistake can reach. The strongest one is the same for every agent: run it in a **container, a virtual machine or a cloud session** that holds only this repository and test credentials. On the owner's machine, what each agent offers (read in its documentation in December 2026):

| Agent | Out of the box | To turn on |
|---|---|---|
| Claude Code | shell commands not isolated | `/sandbox`. Its documentation calls it a guard against mistakes, not a security boundary: use a container for a repository you don't trust |
| Codex | sandbox on: writes in the project only, no network | keep it; never `danger-full-access` on the owner's machine |
| Grok Build | off | `grok --sandbox workspace`: writes in the project and in temporary folders only; commits still work in a git worktree. It isolates no files on Windows |
| Copilot CLI | off | `/sandbox enable`: covers shell commands. From inside it, creating or removing a git worktree fails: the owner runs that step outside |
| Antigravity CLI | off | `agy --sandbox`: commands have no network until the owner allows a domain, so `git push` and `gh` need `github.com` and `api.github.com` |
| OpenCode | none; the project itself says that its permission prompts do not isolate anything | a container or virtual machine |
| Hermes | commands run on the machine | `terminal.backend: docker` for commands; the whole agent in a container if it reads untrusted text |
| OpenClaw | off | `agents.defaults.sandbox` in its configuration |

The owner turns it on: an agent never changes its own isolation or permissions. Simulators and native builds need the real machine; keep production keys off it. Why, and what else to limit: `security.md` §4.

**Messages between sessions.** Without linked sessions, files carry them. The workstream writes each report at the top of the "Log" of its workstream file, in the main checkout. The pilot reads those files at every exchange and at each 20-minute status, and answers with `tmux send-keys -t pilot-<L> '<one line>' Enter`, after checking that the window waits for input. A longer answer goes in the brief file, and the line says "read the brief again". Never type into a window that shows a permission prompt: that click belongs to the owner.

## Who reviews

"Codex review" in the skills means **the review by the project's reviewer**. What makes it worth having is a fresh, read-only look by something that did not write the code. By default that is Codex. `PROJECT.md` ("Reviewer") names another one when needed:

| Builder | Reviewer to prefer | Otherwise |
|---|---|---|
| Any agent but Codex | `codex` | `claude`, then `opencode` |
| Codex | `claude` | `opencode` on another vendor's model, then `codex`: a new session, never the one that wrote the code |

```bash
PILOT_REVIEWER=claude REVIEW_MODEL=opus bash scripts/pilot/codex-review.sh <PR> "vX.Y.Z · workstream L"
```

The script keeps its name for every reviewer. `claude` and `opencode` get only tools that read, and the diff as a file; `codex` runs in its read-only sandbox. Hermes and OpenClaw can build but not review: they have no read-only mode the script can rely on. Grok Build, Copilot and Antigravity build too, but the script does not know them as reviewers yet. Builder and reviewer are the same agent: say so in the pre-merge report, so that the owner knows the second look is weaker.
