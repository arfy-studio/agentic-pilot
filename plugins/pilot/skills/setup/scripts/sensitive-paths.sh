#!/usr/bin/env bash
# List the files of a change that need the owner's OK before a merge
# ("pilot" method, reference/security.md). Used by codex-review.sh and merge-pr.sh.
#
#   bash sensitive-paths.sh <base-branch> <head-sha>
#
# Two sources: the project's guardrails (fixed list below) and the areas in
# docs/pilot/sensitive-paths.txt. That file is read from the base branch, so a
# pull request cannot shorten the list that applies to it.
set -euo pipefail

BASE="${1:-}"
HEAD_SHA="${2:-}"
[[ -n "$BASE" && "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "usage: $0 <base-branch> <40-character-head-sha>" >&2; exit 2; }

# What keeps the agents and the merges in check. `*` also matches `/`.
patterns=(
  '.github/workflows/' '.github/actions/' '.github/dependabot.yml' '.github/dependabot.yaml' '*CODEOWNERS' 'scripts/pilot/'
  'docs/SECURITY.md' 'docs/pilot/sensitive-paths.txt'
  'CLAUDE.md' '*/CLAUDE.md' 'AGENTS.md' '*/AGENTS.md' 'AGENTS.override.md' '*/AGENTS.override.md'
  'CLAUDE.local.md' '*/CLAUDE.local.md' 'docs/pilot/PROJECT.md' 'docs/pilot/RULES.md' 'docs/pilot/TASTE.md' 'docs/pilot/agents/'
  '.claude/' '*/.claude/*' '.agents/' '*/.agents/*'
  '.mcp.json' '*/.mcp.json' '.codex/' '*/.codex/*' '.opencode/' '*/.opencode/*' '*opencode.json' '*opencode.jsonc'
  '.grok/' '*/.grok/*' '.cursor/' '*/.cursor/*' '.cursorrules' '.gemini/' '*/.gemini/*' 'GEMINI.md' '*/GEMINI.md' '.agent/' '*/.agent/*'
  '.github/copilot/' '.github/copilot-instructions.md' '.github/instructions/' '.github/agents/' '.github/skills/' '.github/hooks/'
  '.vscode/tasks.json' '.vscode/mcp.json' '.vscode/settings.json' '.husky/' '.githooks/' '.devcontainer/' 'lefthook.y*ml'
  '.gitleaks.toml' '.gitleaksignore' '*osv-scanner.toml'
)

git fetch -q origin "$BASE" "$HEAD_SHA"
base_ref="$(git rev-parse --verify "refs/remotes/origin/$BASE^{commit}")"
if git cat-file -e "$base_ref:docs/pilot/sensitive-paths.txt" 2>/dev/null; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%%#*}"
    line="${line%"${line##*[![:space:]]}"}"
    line="${line#"${line%%[![:space:]]*}"}"
    [[ -z "$line" ]] && continue
    [[ "$line" != :* ]] || { echo "docs/pilot/sensitive-paths.txt: a pattern cannot start with ':' ($line)" >&2; exit 1; }
    patterns+=("$line")
  done < <(git show "$base_ref:docs/pilot/sensitive-paths.txt")
fi

specs=()
for p in "${patterns[@]}"; do specs+=(":(top,icase)${p#/}"); done
# --no-renames: a file moved out of a sensitive folder still shows up.
git -c core.quotePath=false diff --name-only --no-renames "$base_ref...$HEAD_SHA" -- "${specs[@]}"
