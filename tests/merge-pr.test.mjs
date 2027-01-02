// merge-pr.sh is the only way the pilot merges: it must refuse every PR that
// is not open, on the expected base, at the reviewed SHA, with green checks.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh, prRepo } from "./helpers.mjs";

const script = new URL("../plugins/pilot/skills/setup/scripts/merge-pr.sh", import.meta.url).pathname;
// The PR of most tests changes one ordinary file.
const plain = prRepo({ "src/list.ts": "x" });
after(plain.remove);
const SHA = plain.head;
const OTHER = "b".repeat(40);

// The fake gh answers from env: PR_STATE, PR_BASE, PR_HEAD, CHECKS_EXIT, and logs merges.
const GH = `
const fs = require("node:fs");
const [a, b] = args;
if (a === "api" && b === "graphql") process.exit(0);
if (a === "repo" && b === "view") { console.log("owner/repo"); process.exit(0); }
if (a === "pr" && b === "view") { console.log(env.PR_STATE + " " + env.PR_BASE + " " + env.PR_HEAD); process.exit(0); }
if (a === "pr" && b === "checks") process.exit(Number(env.CHECKS_EXIT));
if (a === "pr" && b === "comment") { fs.writeFileSync(env.MERGE_LOG + ".note", args.at(-1)); process.exit(0); }
if (a === "pr" && b === "merge") { fs.writeFileSync(env.MERGE_LOG, args.join(" ")); process.exit(0); }
console.error("unexpected gh " + args.join(" ")); process.exit(99);
`;

function run(t, cliArgs, pr = {}, repo = plain) {
  const dir = tempDir(t);
  const log = join(dir, "merge.log");
  const env = {
    ...fakeGh(dir, GH),
    PR_STATE: "OPEN", PR_BASE: "main", PR_HEAD: repo.head, CHECKS_EXIT: "0", MERGE_LOG: log, ...pr,
  };
  const r = spawnSync("bash", [script, ...cliArgs], { cwd: repo.dir, env, encoding: "utf8" });
  const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : null);
  return { status: r.status, stderr: r.stderr, merged: read(log), note: read(log + ".note") };
}

test("merges an open PR at the reviewed SHA with green checks, pinned to that SHA", (t) => {
  const r = run(t, ["12", SHA, "--base", "main", "--method", "squash"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.merged, new RegExp(`pr merge 12 --repo owner/repo --squash --match-head-commit ${SHA}`));
  assert.equal(r.note, null);
});

const refusals = [
  ["a short SHA", ["12", "abc1234", "--base", "main"], {}, /40-character/],
  ["a missing --base", ["12", SHA], {}, /--base is required/],
  ["an unknown merge method", ["12", SHA, "--base", "main", "--method", "rebase"], {}, /merge or squash/],
  ["a closed PR", ["12", SHA, "--base", "main"], { PR_STATE: "CLOSED" }, /not OPEN/],
  ["another base", ["12", SHA, "--base", "main"], { PR_BASE: "develop" }, /targets develop/],
  ["a head pushed after the review", ["12", SHA, "--base", "main"], { PR_HEAD: OTHER }, /not the reviewed/],
  ["failing checks", ["12", SHA, "--base", "main"], { CHECKS_EXIT: "1" }, /checks are not all green/],
  ["pending checks", ["12", SHA, "--base", "main"], { CHECKS_EXIT: "8" }, /checks are not all green/],
];

for (const [what, cliArgs, pr, message] of refusals) {
  test(`refuses ${what} and merges nothing`, (t) => {
    const r = run(t, cliArgs, pr);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
    assert.equal(r.merged, null);
  });
}

// Cloud sessions refuse GraphQL: the same rules must hold through REST. The fake answers
// with GitHub's JSON through the real `jq`, so the script's filters are tested too.
const GH_REST = `
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
if (args[0] !== "api" || args[1] === "graphql") { console.error("HTTP 403: GraphQL is not available"); process.exit(1); }
if (args[1].endsWith("/issues/12/comments")) { fs.writeFileSync(env.MERGE_LOG + ".note", args.at(-1)); process.exit(0); }
if (args.includes("PUT")) { fs.writeFileSync(env.MERGE_LOG, args.join(" ")); process.exit(0); }
const [path, query] = args[1].split("?");
const page = Number(new URLSearchParams(query).get("page") || 1);
const runs = JSON.parse(env.RUNS);
const answers = {
  "repos/{owner}/{repo}": { full_name: "owner/repo" },
  "repos/owner/repo/pulls/12": { state: env.PR_STATE, merged: env.PR_MERGED === "1", base: { ref: env.PR_BASE }, head: { sha: env.PR_HEAD } },
  ["repos/owner/repo/commits/" + env.REVIEWED + "/check-runs"]: { total_count: runs.length, check_runs: runs.slice((page - 1) * 100, page * 100) },
  ["repos/owner/repo/commits/" + env.REVIEWED + "/status"]: JSON.parse(env.STATUS),
};
if (!answers[path]) { console.error("unexpected gh " + args.join(" ")); process.exit(99); }
process.stdout.write(execFileSync("jq", ["-r", args[args.indexOf("--jq") + 1]], { input: JSON.stringify(answers[path]) }));
`;
const check = (conclusion, status = "completed") => ({ status, conclusion });
const ok = check("success");

function runRest(t, { runs = [ok, check("skipped")], status = { total_count: 0, state: "pending" }, repo = plain, ok: owner, ...pr } = {}) {
  const dir = tempDir(t);
  const log = join(dir, "merge.log");
  const env = {
    ...fakeGh(dir, GH_REST), REVIEWED: repo.head, MERGE_LOG: log,
    PR_STATE: "open", PR_BASE: "main", PR_HEAD: repo.head, ...pr,
    RUNS: JSON.stringify(runs), STATUS: JSON.stringify(status),
  };
  const r = spawnSync("bash", [script, "12", repo.head, "--base", "main", "--method", "squash", ...(owner ? ["--owner-ok", owner] : [])], { cwd: repo.dir, env, encoding: "utf8" });
  const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : null);
  return { status: r.status, stderr: r.stderr, merged: read(log), note: read(log + ".note") };
}

const restMerges = [
  ["green check runs", {}],
  ["green check runs over two pages", { runs: Array(150).fill(ok) }],
  ["green commit statuses only", { runs: [], status: { total_count: 1, state: "success" } }],
];
for (const [what, pr] of restMerges) {
  test(`REST: merges with ${what}, pinned to the reviewed SHA`, (t) => {
    const r = runRest(t, pr);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.merged, new RegExp(`-X PUT repos/owner/repo/pulls/12/merge -f merge_method=squash -f sha=${SHA}`));
  });
}

const restRefusals = [
  ["a closed PR", { PR_STATE: "closed" }, /CLOSED, not OPEN/],
  ["a merged PR", { PR_STATE: "closed", PR_MERGED: "1" }, /MERGED, not OPEN/],
  ["another base", { PR_BASE: "develop" }, /targets develop/],
  ["a head pushed after the review", { PR_HEAD: OTHER }, /not the reviewed/],
  ["a failed run", { runs: [ok, check("failure")] }, /checks are not all green/],
  ["a failed run on the second page", { runs: [...Array(120).fill(ok), check("failure")] }, /checks are not all green/],
  ["a run in progress", { runs: [ok, check(null, "in_progress")] }, /checks are not all green/],
  ["no check at all", { runs: [] }, /checks are not all green/],
  ["a failed commit status", { status: { total_count: 2, state: "failure" } }, /checks are not all green/],
];
for (const [what, pr, message] of restRefusals) {
  test(`REST: refuses ${what} and merges nothing`, (t) => {
    const r = runRest(t, pr);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
    assert.equal(r.merged, null);
  });
}

// Sensitive files: the owner's OK, or no merge.
const list = { "docs/pilot/sensitive-paths.txt": "# areas\nsrc/auth/   # sign-in\nsupabase/migrations/\n*payment*\n" };
const sensitive = [
  ...["CLAUDE.local.md", "app/CLAUDE.local.md", ".claude/skills/review/SKILL.md", "app/.claude/commands/x.md", ".agents/skills/review/SKILL.md", "docs/pilot/RULES.md", "docs/pilot/agents/qa.md",
    ".grok/config.toml", "app/.cursor/rules/r.mdc", "app/GEMINI.md", ".github/copilot-instructions.md", ".github/agents/x.agent.md"]
    .map((f) => [`agent instructions (${f})`, { [f]: "x" }, {}, new RegExp(f.replaceAll(".", "\\."))]),
  ["the updates of the actions", { ".github/dependabot.yml": "x" }, {}, /\.github\/dependabot\.yml/],
  ["a CI workflow", { ".github/workflows/checks.yml": "x" }, {}, /\.github\/workflows\/checks\.yml/],
  ["the agents' permissions", { "app/.claude/settings.json": "{}" }, {}, /settings\.json/],
  ["the merge script itself", { "scripts/pilot/merge-pr.sh": "x" }, {}, /merge-pr\.sh/],
  ["an area the project listed", { "src/auth/session.ts": "x" }, list, /src\/auth\/session\.ts/],
  ["a listed word, in another case", { "app/PaymentSheet.swift": "x" }, list, /PaymentSheet/],
  ["the list, even when the PR empties it", { "docs/pilot/sensitive-paths.txt": "", "src/auth/a.ts": "x" }, list, /src\/auth\/a\.ts/],
  ["a file moved out of a listed area", { "src/auth/old.ts": null, "src/new.ts": "same\n" }, { ...list, "src/auth/old.ts": "same\n" }, /src\/auth\/old\.ts/],
];
for (const [what, change, base, message] of sensitive) {
  test(`needs the owner's OK for ${what}`, (t) => {
    const repo = prRepo(change, base);
    t.after(repo.remove);
    const args = ["12", repo.head, "--base", "main"];
    const refused = run(t, args, {}, repo);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /needs the owner's OK/);
    assert.match(refused.stderr, message);
    assert.equal(refused.merged, null);
    assert.notEqual(run(t, [...args, "--owner-ok", " "], {}, repo).status, 0, "an empty OK is refused");
    const merged = run(t, [...args, "--owner-ok", "yes, go ahead"], {}, repo);
    assert.equal(merged.status, 0, merged.stderr);
    assert.match(merged.note, /yes, go ahead/);
    assert.match(merged.note, message);
    assert.ok(merged.merged);
  });
}

test("REST: a sensitive PR needs the owner's OK too, and keeps a trace of it", (t) => {
  const repo = prRepo({ ".github/workflows/checks.yml": "x" });
  t.after(repo.remove);
  assert.equal(runRest(t, { repo }).merged, null);
  const r = runRest(t, { repo, ok: "yes" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.note, /owner's OK: yes/);
  assert.ok(r.merged);
});

test("an ordinary file in a project with a list needs no OK", (t) => {
  const repo = prRepo({ "src/list.ts": "x" }, list);
  t.after(repo.remove);
  const r = run(t, ["12", repo.head, "--base", "main"], {}, repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.note, null);
});

test("merges nothing when the sensitive files cannot be listed", (t) => {
  const repo = prRepo({ "src/list.ts": "x" }, { "docs/pilot/sensitive-paths.txt": ":!*\n" });
  t.after(repo.remove);
  const r = run(t, ["12", repo.head, "--base", "main"], {}, repo);
  assert.notEqual(r.status, 0);
  assert.equal(r.merged, null);
});
