// merge-pr.sh is the only way the pilot merges: it must refuse every PR that
// is not open, on the expected base, at the reviewed SHA, with green checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh } from "./helpers.mjs";

const script = new URL("../plugins/pilot/skills/setup/scripts/merge-pr.sh", import.meta.url).pathname;
const SHA = "a".repeat(40);
const OTHER = "b".repeat(40);

// The fake gh answers from env: PR_STATE, PR_BASE, PR_HEAD, CHECKS_EXIT, and logs merges.
const GH = `
const fs = require("node:fs");
const [a, b] = args;
if (a === "api" && b === "graphql") process.exit(0);
if (a === "repo" && b === "view") { console.log("owner/repo"); process.exit(0); }
if (a === "pr" && b === "view") { console.log(env.PR_STATE + " " + env.PR_BASE + " " + env.PR_HEAD); process.exit(0); }
if (a === "pr" && b === "checks") process.exit(Number(env.CHECKS_EXIT));
if (a === "pr" && b === "merge") { fs.writeFileSync(env.MERGE_LOG, args.join(" ")); process.exit(0); }
console.error("unexpected gh " + args.join(" ")); process.exit(99);
`;

function run(t, cliArgs, pr = {}) {
  const dir = tempDir(t);
  const log = join(dir, "merge.log");
  const env = {
    ...fakeGh(dir, GH),
    PR_STATE: "OPEN", PR_BASE: "main", PR_HEAD: SHA, CHECKS_EXIT: "0", MERGE_LOG: log, ...pr,
  };
  const r = spawnSync("bash", [script, ...cliArgs], { env, encoding: "utf8" });
  return { status: r.status, stderr: r.stderr, merged: existsSync(log) ? readFileSync(log, "utf8") : null };
}

test("merges an open PR at the reviewed SHA with green checks, pinned to that SHA", (t) => {
  const r = run(t, ["12", SHA, "--base", "main", "--method", "squash"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.merged, /pr merge 12 --repo owner\/repo --squash --match-head-commit a{40}/);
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

function runRest(t, { runs = [ok, check("skipped")], status = { total_count: 0, state: "pending" }, ...pr } = {}) {
  const dir = tempDir(t);
  const log = join(dir, "merge.log");
  const env = {
    ...fakeGh(dir, GH_REST), REVIEWED: SHA, MERGE_LOG: log,
    PR_STATE: "open", PR_BASE: "main", PR_HEAD: SHA, ...pr,
    RUNS: JSON.stringify(runs), STATUS: JSON.stringify(status),
  };
  const r = spawnSync("bash", [script, "12", SHA, "--base", "main", "--method", "squash"], { env, encoding: "utf8" });
  return { status: r.status, stderr: r.stderr, merged: existsSync(log) ? readFileSync(log, "utf8") : null };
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
    assert.match(r.merged, /-X PUT repos\/owner\/repo\/pulls\/12\/merge -f merge_method=squash -f sha=a{40}/);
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
