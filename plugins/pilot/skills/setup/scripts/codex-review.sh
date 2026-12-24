#!/usr/bin/env bash
# Run a read-only review of a pull request with Codex, Claude Code or OpenCode,
# and post it on the PR.
# Part of the "pilot" method (reference/codex-review.md). Run it from inside
# the project repository; the reviewer only reads, and follows AGENTS.md.
#
#   bash codex-review.sh <pr-number> ["vX.Y.Z · workstream L"] ["extra context"]
#
# Environment:
#   PILOT_REVIEWER   codex (default) | claude | opencode (reference/hosts.md)
#   REVIEW_MODEL     model for this pass (default: the reviewer's configured model;
#                    CODEX_MODEL still works for codex)
#   REVIEW_LANGUAGE  language of the review (default: English)
set -euo pipefail

PR="${1:-}"
LABEL="${2:-}"
EXTRA="${3:-}"
[[ "$PR" =~ ^[0-9]+$ ]] || { echo "usage: $0 <pr-number> [\"vX.Y.Z · workstream L\"] [context]" >&2; exit 2; }
REVIEWER="${PILOT_REVIEWER:-codex}"
case "$REVIEWER" in
  codex) NAME="Codex"; MODEL="${REVIEW_MODEL:-${CODEX_MODEL:-}}" ;;
  claude) NAME="Claude Code"; MODEL="${REVIEW_MODEL:-}" ;;
  opencode) NAME="OpenCode"; MODEL="${REVIEW_MODEL:-}" ;;
  *) echo "PILOT_REVIEWER must be codex, claude or opencode (got \"$REVIEWER\")" >&2; exit 2 ;;
esac
command -v "$REVIEWER" >/dev/null || { echo "the reviewer \"$REVIEWER\" is not installed; install it or set PILOT_REVIEWER" >&2; exit 2; }
git rev-parse --show-toplevel >/dev/null 2>&1 || { echo "run this from inside the project repository" >&2; exit 2; }

REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
PROJECT="$(basename "$REPO")"
LANGUAGE="${REVIEW_LANGUAGE:-English}"
MODEL_ARGS=()
[[ -n "$MODEL" ]] && MODEL_ARGS=(--model "$MODEL")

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
git diff "origin/$base...$head" > "$work/diff.patch"
# A reviewer without a shell cannot compute the delta of a second pass: save the
# diff since each commit that a previous review names.
while read -r sha; do
  if [[ "$sha" != "$head" ]] && git merge-base --is-ancestor "$sha" "$head" 2>/dev/null; then
    git diff "$sha..$head" > "$work/since-${sha:0:7}.patch"
  fi
done < <(grep -oE 'SHA [0-9a-f]{40}' "$work/previous.md" | cut -d' ' -f2 | sort -u)

prompt="You are the reviewer of the project $PROJECT. Review PR #$PR \"$title\" (branch $branch into $base, SHA $head) following AGENTS.md to the letter. The delta to review is: git diff origin/$base...HEAD, also saved in $work/diff.patch; the working directory holds the whole code at that SHA. Preloaded context (the sandbox may not reach GitHub): PR description in $work/pr-body.md, linked issues and their comments in $work/issues.md (decisions in comments override the body), previous reviews and comments on this PR in $work/previous.md. If $work/previous.md contains a previous review, this is a re-review (second pass, AGENTS.md): start with a tracking table of the previous findings (number, fixed or open, evidence), taking the builder's answers into account, then review only the diff since the previous reviewed SHA (saved in $work/since-<first 7 characters of that SHA>.patch when that commit is still in the branch); no new finding on code already reviewed, except a P0. Check the acceptance criteria of the issues one by one, every platform concerned, translations, analytics and the edge cases described. Number each new finding (P0.1, P1.1, P2.1…): P0 breaks or endangers production, security or user data; P1 acceptance criterion not met or likely bug; P2 fixed in the PR or a follow-up issue; P3 suggestion. No inline comments: everything goes in this review. $EXTRA Format: header \"$header\", findings P0 to P3 with evidence (file, line, scenario), verdict (\"favorable\" if no P0 or P1 remains; at the second pass, list open P2 as follow-up issues), then what was not checked. Write in $LANGUAGE."

# Every reviewer only reads: Codex in its sandbox, the others without any tool
# that writes or runs a command. The answer goes to $work/review.md.
review() {
  case "$REVIEWER" in
    codex)
      codex exec ${MODEL_ARGS[@]+"${MODEL_ARGS[@]}"} -s read-only -C "$work/tree" -o "$work/review.md" "$prompt" </dev/null >/dev/null ;;
    claude)
      (cd "$work/tree" && claude -p ${MODEL_ARGS[@]+"${MODEL_ARGS[@]}"} --restricted --strict-mcp-config \
        --tools "Read,Grep,Glob" --allowedTools "Read,Grep,Glob" --add-dir "$work" <<<"$prompt" > "$work/review.md") ;;
    opencode) # the PR's own OpenCode config is ignored: it could give the reviewer more tools
      (cd "$work/tree" && OPENCODE_DISABLE_PROJECT_CONFIG=1 OPENCODE_CONFIG_CONTENT='{"agent":{"pilot-review":{"mode":"primary","permission":{"*":"deny","read":"allow","grep":"allow","glob":"allow","list":"allow","external_directory":{"*":"deny","'"$work"'/*":"allow"}}}}}' \
        opencode run --pure --agent pilot-review ${MODEL_ARGS[@]+"${MODEL_ARGS[@]}"} "$prompt" </dev/null > "$work/review.md") ;;
  esac
}
review 2>"$work/review.err" || { tail -20 "$work/review.err" >&2; exit 1; }
[[ -s "$work/review.md" ]] || { echo "$NAME returned an empty review; nothing was posted" >&2; tail -20 "$work/review.err" >&2; exit 1; }

sed -e "s#$work/tree/##g" "$work/review.md" > "$work/post.md"
printf '\n\n---\n_Pilot review by %s (%s), run by the workstream on %s._\n' "$NAME" "${MODEL:-default model}" "$head" >> "$work/post.md"
gh pr review "$PR" --repo "$REPO" --comment --body-file "$work/post.md"
cat "$work/post.md"
