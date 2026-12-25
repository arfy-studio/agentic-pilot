#!/usr/bin/env bash
# Merge a Codex-reviewed pull request ("pilot" method, reference/codex-review.md).
# The only way the pilot merges. Run from inside the project repository.
#
#   bash merge-pr.sh <pr-number> <reviewed-sha> --base <branch> [--method merge|squash]
#                    [--owner-ok "<the owner's words, or a link to them>"]
#
# Refuses unless the PR is open, targets the expected base, its head is exactly
# the reviewed SHA, and every check on it passed. A PR that touches a sensitive
# path (sensitive-paths.sh) also needs --owner-ok, which is written on the PR.
set -euo pipefail

PR="${1:-}"
SHA="${2:-}"
shift 2 || true
BASE=""
METHOD="merge"
OWNER_OK=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --base) BASE="${2:-}"; shift 2 ;;
    --method) METHOD="${2:-}"; shift 2 ;;
    --owner-ok) OWNER_OK="${2:-}"; shift 2 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done

[[ "$PR" =~ ^[0-9]+$ ]] || { echo "usage: $0 <pr-number> <reviewed-sha> --base <branch> [--method merge|squash] [--owner-ok \"<words or link>\"]" >&2; exit 2; }
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "reviewed SHA must be the full 40-character SHA" >&2; exit 2; }
[[ -n "$BASE" ]] || { echo "--base is required (see docs/pilot/PROJECT.md)" >&2; exit 2; }
[[ "$METHOD" == "merge" || "$METHOD" == "squash" ]] || { echo "--method must be merge or squash" >&2; exit 2; }

# Cloud sessions refuse the GraphQL API that `gh pr` and `gh repo` use. There,
# the same checks go through REST.
if gh api graphql -f query='{viewer{login}}' >/dev/null 2>&1; then API=graphql; else API=rest; fi

if [[ "$API" == graphql ]]; then
  REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
  read -r state base head < <(gh pr view "$PR" --repo "$REPO" \
    --json state,baseRefName,headRefOid --jq '"\(.state) \(.baseRefName) \(.headRefOid)"')
else
  REPO="$(gh api 'repos/{owner}/{repo}' --jq .full_name)"
  read -r state base head < <(gh api "repos/$REPO/pulls/$PR" \
    --jq '"\(if .merged then "MERGED" else (.state | ascii_upcase) end) \(.base.ref) \(.head.sha)"')
fi

[[ "$state" == "OPEN" ]] || { echo "PR #$PR is $state, not OPEN" >&2; exit 1; }
[[ "$base" == "$BASE" ]] || { echo "PR #$PR targets $base, not $BASE" >&2; exit 1; }
[[ "$head" == "$SHA" ]] || { echo "PR #$PR head is $head, not the reviewed $SHA" >&2; exit 1; }

# REST: every check run and commit status of the SHA must be green. Any other
# result refuses, an old cancelled run included: stricter than `gh pr checks`.
rest_checks_green() {
  local page=1 seen=0 total count lines status
  while :; do
    lines="$(gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100&page=$page" --jq \
      '"total \(.total_count)", (.check_runs[] | if .status == "completed" and (.conclusion == "success" or .conclusion == "neutral" or .conclusion == "skipped") then "ok" else "no" end)')" || return 1
    total="$(sed -n 's/^total //p' <<<"$lines")"
    [[ "$total" =~ ^[0-9]+$ ]] || return 1
    if grep -qx no <<<"$lines"; then return 1; fi
    count="$(grep -cx ok <<<"$lines" || true)"
    seen=$((seen + count))
    [[ "$seen" -lt "$total" && "$count" -gt 0 ]] || break
    page=$((page + 1))
  done
  [[ "$seen" -eq "$total" ]] || return 1
  # The combined state covers every commit status, whatever the page.
  status="$(gh api "repos/$REPO/commits/$SHA/status" --jq '"\(.total_count) \(.state)"')" || return 1
  if [[ "$status" == "0 "* ]]; then [[ "$total" -gt 0 ]]; else [[ "$status" == *" success" ]]; fi
}

# All checks must pass (exit 8 = pending, 1 = failure). A PR without any check is refused too.
green=no
if [[ "$API" == graphql ]]; then
  if gh pr checks "$PR" --repo "$REPO" >/dev/null 2>&1; then green=yes; fi
else
  if rest_checks_green; then green=yes; fi
fi
[[ "$green" == yes ]] || { echo "checks are not all green on PR #$PR (or none reported)" >&2; exit 1; }

sensitive="$(bash "$(dirname "${BASH_SOURCE[0]}")/sensitive-paths.sh" "$BASE" "$SHA")" \
  || { echo "could not list the sensitive files of PR #$PR; nothing was merged" >&2; exit 1; }
if [[ -n "$sensitive" ]]; then
  if [[ -z "${OWNER_OK//[[:space:]]/}" ]]; then
    { echo "PR #$PR touches sensitive files and needs the owner's OK:"; awk '{ print "  " $0 }' <<<"$sensitive"
      echo "Ask them (reference/security.md), then add --owner-ok \"<their words, or a link>\"."; } >&2
    exit 1
  fi
  note="$(printf 'Sensitive change at %s, merged with the owner'"'"'s OK: %s\n\nFiles:\n%s\n' "$SHA" "$OWNER_OK" "$(awk '{ print "- " $0 }' <<<"$sensitive")")"
  if [[ "$API" == graphql ]]; then
    gh pr comment "$PR" --repo "$REPO" --body "$note" >/dev/null
  else
    gh api "repos/$REPO/issues/$PR/comments" -f body="$note" >/dev/null
  fi
fi

if [[ "$API" == graphql ]]; then
  gh pr merge "$PR" --repo "$REPO" "--$METHOD" --match-head-commit "$SHA"
else
  # `sha` makes GitHub refuse if the head moved since the check above.
  gh api -X PUT "repos/$REPO/pulls/$PR/merge" -f merge_method="$METHOD" -f sha="$SHA" >/dev/null
fi
echo "merged PR #$PR at $SHA into $BASE ($METHOD)"
