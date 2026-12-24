#!/usr/bin/env bash
# Run a Codex CLI review of a pull request and post it on the PR.
# Part of the "pilot" method (reference/codex-review.md). Run it from inside
# the project repository; Codex reviews read-only and follows AGENTS.md.
#
#   bash codex-review.sh <pr-number> ["vX.Y.Z · workstream L"] ["extra context"]
#
# Environment:
#   CODEX_MODEL      model for this pass (default: Codex's configured model)
#   REVIEW_LANGUAGE  language of the review (default: English)
set -euo pipefail

PR="${1:-}"
LABEL="${2:-}"
EXTRA="${3:-}"
[[ "$PR" =~ ^[0-9]+$ ]] || { echo "usage: $0 <pr-number> [\"vX.Y.Z · workstream L\"] [context]" >&2; exit 2; }
command -v codex >/dev/null || { echo "the Codex CLI is not installed (https://github.com/openai/codex)" >&2; exit 2; }
git rev-parse --show-toplevel >/dev/null 2>&1 || { echo "run this from inside the project repository" >&2; exit 2; }

REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
PROJECT="$(basename "$REPO")"
LANGUAGE="${REVIEW_LANGUAGE:-English}"
MODEL_ARGS=()
[[ -n "${CODEX_MODEL:-}" ]] && MODEL_ARGS=(-m "$CODEX_MODEL")

IFS=$'\t' read -r title head base branch < <(gh pr view "$PR" --repo "$REPO" \
  --json title,headRefOid,baseRefName,headRefName \
  --jq '[.title, .headRefOid, .baseRefName, .headRefName] | @tsv')
[[ "$head" =~ ^[0-9a-f]{40}$ ]] || { echo "could not read the head SHA of PR #$PR" >&2; exit 1; }

work="$(mktemp -d)"
cleanup() { git worktree remove --force "$work/tree" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

gh pr view "$PR" --repo "$REPO" --json body --jq .body > "$work/pr-body.md"
# The read-only sandbox may not reach GitHub: preload linked issues and the
# earlier reviews and comments, so a re-review knows what it is re-checking.
closing=$(gh pr view "$PR" --repo "$REPO" --json closingIssuesReferences --jq '.closingIssuesReferences[].number')
mentioned=$(gh pr view "$PR" --repo "$REPO" --json body --jq '[.body | scan("#([0-9]+)")[] | tonumber] | unique | .[]')
issue_md() {
  gh issue view "$1" --repo "$REPO" --json number,title,body,comments \
    --jq '"# Issue #\(.number) · \(.title)\n\n\(.body)\n\n" + ([.comments[] | "## Comment\n\(.body)\n"] | join("\n"))'
}
: > "$work/issues.md"
for n in $closing; do
  issue_md "$n" >> "$work/issues.md" || { echo "could not load closing issue #$n of PR #$PR" >&2; exit 1; }
done
for n in $mentioned; do
  [[ "$n" == "$PR" ]] && continue
  grep -qx "$n" <<<"$closing" && continue
  issue_md "$n" >> "$work/issues.md" 2>/dev/null || true
done
{
  gh api --paginate "repos/$REPO/pulls/$PR/reviews" --jq '.[] | "# Review \(.commit_id[0:7]) · \(.state)\n\n\(.body)\n"'
  gh api --paginate "repos/$REPO/pulls/$PR/comments" --jq '.[] | "## Thread \(.path):\(.line // .original_line)\n\(.body)\n"'
  gh api --paginate "repos/$REPO/issues/$PR/comments" --jq '.[] | "## Comment\n\(.body)\n"'
} > "$work/previous.md"

git fetch -q origin "$base" "$head"
git worktree add -q --detach "$work/tree" "$head"

header="${LABEL:+$LABEL · }PR #$PR · SHA $head"
codex exec ${MODEL_ARGS[@]+"${MODEL_ARGS[@]}"} -s read-only -C "$work/tree" -o "$work/review.md" \
  "You are the Codex reviewer of the project $PROJECT. Review PR #$PR \"$title\" (branch $branch into $base, SHA $head) following AGENTS.md to the letter. The delta to review is: git diff origin/$base...HEAD. Preloaded context (the sandbox may not reach GitHub): PR description in $work/pr-body.md, linked issues and their comments in $work/issues.md (decisions in comments override the body), previous reviews and comments on this PR in $work/previous.md. If $work/previous.md contains a previous review, this is a re-review (second pass, AGENTS.md): start with a tracking table of the previous findings (number, fixed or open, evidence), taking Claude Code's answers into account, then review only the diff since the previous reviewed SHA; no new finding on code already reviewed, except a P0. Check the acceptance criteria of the issues one by one, every platform concerned, translations, analytics and the edge cases described. Number each new finding (P0.1, P1.1, P2.1…): P0 breaks or endangers production, security or user data; P1 acceptance criterion not met or likely bug; P2 fixed in the PR or a follow-up issue; P3 suggestion. No inline comments: everything goes in this review. $EXTRA Format: header \"$header\", findings P0 to P3 with evidence (file, line, scenario), verdict (\"favorable\" if no P0 or P1 remains; at the second pass, list open P2 as follow-up issues), then what was not checked. Write in $LANGUAGE." \
  </dev/null >/dev/null 2>"$work/codex.err" || { tail -20 "$work/codex.err" >&2; exit 1; }

sed -e "s#$work/tree/##g" "$work/review.md" > "$work/post.md"
printf '\n\n---\n_Codex CLI review (%s), run by the workstream on %s._\n' "${CODEX_MODEL:-default model}" "$head" >> "$work/post.md"
gh pr review "$PR" --repo "$REPO" --comment --body-file "$work/post.md"
cat "$work/post.md"
