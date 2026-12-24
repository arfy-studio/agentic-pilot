// codex-review.sh runs the reviewer the project chose, read-only, and posts one
// review. Git is real; gh and the three reviewers are stubs that log their call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh } from "./helpers.mjs";

const script = new URL("../plugins/pilot/skills/setup/scripts/codex-review.sh", import.meta.url).pathname;

const GH = `
const fs = require("node:fs");
const [a, b] = args;
if (a === "repo") console.log("owner/repo");
else if (a === "pr" && b === "review") fs.copyFileSync(args[args.indexOf("--body-file") + 1], env.POSTED);
else if (a === "pr" && args.includes("title,headRefOid,baseRefName,headRefName")) console.log(["A title", env.HEAD, "main", "feature"].join("\\t"));
else if (a === "pr" && args.includes("--json") && args.includes(".body")) console.log("The PR body");
else if (a === "pr") {}
else if (a === "api") { if (/reviews$/.test(args[2])) console.log("header · SHA " + env.PREVIOUS); }
else { console.error("unexpected gh " + args.join(" ")); process.exit(99); }
`;

// Logs arguments, prompt, folder and the files the script prepared, then answers.
const REVIEWER = `#!/usr/bin/env node
const fs = require("node:fs"), path = require("node:path");
const args = process.argv.slice(2), name = path.basename(process.argv[1]);
const prompt = name === "claude" ? fs.readFileSync(0, "utf8") : args.at(-1);
const work = prompt.match(/saved in (\\S+)\\/diff\\.patch/)[1];
fs.writeFileSync(process.env.CALLED, JSON.stringify({ name, args, prompt, cwd: process.cwd(),
  config: process.env.OPENCODE_CONFIG_CONTENT, noProject: process.env.OPENCODE_DISABLE_PROJECT_CONFIG,
  files: fs.readdirSync(work), diff: fs.readFileSync(path.join(work, "diff.patch"), "utf8") }));
if (process.env.FAIL) { console.error("model_not_found"); process.exit(1); }
const answer = process.env.EMPTY ? "" : "No finding. Verdict: favorable";
if (name === "codex") fs.writeFileSync(args[args.indexOf("-o") + 1], answer); else process.stdout.write(answer);
`;

function run(t, env = {}, installed = ["codex", "claude", "opencode"]) {
  const dir = tempDir(t);
  const repo = join(dir, "repo");
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" }).trim();
  mkdirSync(repo);
  git("init", "-q", "-b", "main");
  const commit = (text) => { writeFileSync(join(repo, "a.txt"), text); git("add", "."); git("commit", "-qm", text.trim()); return git("rev-parse", "HEAD"); };
  commit("base\n");
  execFileSync("git", ["clone", "-q", "--bare", repo, join(dir, "origin.git")]);
  git("remote", "add", "origin", join(dir, "origin.git"));
  git("checkout", "-qb", "feature");
  const previous = commit("first\n");
  const head = commit("second\n");
  git("push", "-q", "origin", "feature");
  const base = fakeGh(dir, GH);
  for (const name of installed) {
    writeFileSync(join(dir, "bin", name), REVIEWER);
    chmodSync(join(dir, "bin", name), 0o755);
  }
  const posted = join(dir, "posted.md"), called = join(dir, "called.json");
  const clean = { ...base };
  for (const k of ["PILOT_REVIEWER", "REVIEW_MODEL", "CODEX_MODEL"]) delete clean[k];
  const r = spawnSync("bash", [script, "7", "v1.0.0 · workstream A"], {
    cwd: repo, encoding: "utf8", env: { ...clean, HEAD: head, PREVIOUS: previous, POSTED: posted, CALLED: called, ...env },
  });
  return {
    ...r, head, previous,
    call: existsSync(called) ? JSON.parse(readFileSync(called, "utf8")) : null,
    posted: existsSync(posted) ? readFileSync(posted, "utf8") : null,
    worktrees: git("worktree", "list").split("\n").length,
  };
}

test("codex is the default reviewer, in its read-only sandbox, and CODEX_MODEL still works", (t) => {
  const r = run(t, { CODEX_MODEL: "strong-model" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.call.name, "codex");
  assert.equal(r.call.args[r.call.args.indexOf("-s") + 1], "read-only");
  assert.equal(r.call.args[r.call.args.indexOf("--model") + 1], "strong-model");
  assert.match(r.posted, /_Pilot review by Codex \(strong-model\)/);
});

test("claude reviews with reading tools only, and the prompt goes through stdin", (t) => {
  const r = run(t, { PILOT_REVIEWER: "claude", REVIEW_MODEL: "opus", CODEX_MODEL: "ignored" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.call.name, "claude");
  assert.ok(r.call.args.includes("--restricted"));
  assert.equal(r.call.args[r.call.args.indexOf("--tools") + 1], "Read,Grep,Glob");
  assert.equal(r.call.args[r.call.args.indexOf("--model") + 1], "opus");
  assert.match(r.posted, /_Pilot review by Claude Code \(opus\)/);
});

test("opencode reviews with everything denied but reading, and ignores the PR's own config", (t) => {
  const r = run(t, { PILOT_REVIEWER: "opencode" });
  assert.equal(r.status, 0, r.stderr);
  const { permission } = JSON.parse(r.call.config).agent["pilot-review"];
  assert.equal(Object.keys(permission)[0], "*");
  assert.equal(permission["*"], "deny");
  for (const tool of ["bash", "edit", "write", "task", "webfetch"]) assert.notEqual(permission[tool], "allow");
  assert.equal(r.call.noProject, "1");
  assert.match(r.posted, /_Pilot review by OpenCode \(default model\)/);
});

test("the reviewer gets the diff of the PR and the diff since the last review as files", (t) => {
  const r = run(t);
  assert.match(r.call.diff, /-base\n\+second/);
  assert.ok(r.call.files.includes(`since-${r.previous.slice(0, 7)}.patch`), r.call.files.join(" "));
  assert.match(r.posted, new RegExp(`run by the workstream on ${r.head}`));
  assert.equal(r.worktrees, 1, "the review worktree is removed");
});

for (const [what, env, installed, message] of [
  ["an unknown reviewer", { PILOT_REVIEWER: "hermes" }, undefined, /must be codex, claude or opencode/],
  ["a reviewer that fails", { FAIL: "1" }, undefined, /model_not_found/],
  ["an empty review", { PILOT_REVIEWER: "claude", EMPTY: "1" }, undefined, /empty review/],
]) {
  test(`posts nothing with ${what}`, (t) => {
    const r = run(t, env, installed);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
    assert.equal(r.posted, null);
  });
}
