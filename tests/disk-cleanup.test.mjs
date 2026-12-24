// disk-cleanup.mjs removes files: it must only ever remove regenerable,
// unused, untracked folders, and never a protected path. Each test builds a
// real git repository with a finished, idle worktree in a temporary folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, utimesSync, chmodSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh } from "./helpers.mjs";

const script = new URL("../plugins/pilot/skills/disk-cleanup/scripts/disk-cleanup.mjs", import.meta.url).pathname;
const { levelFor, parseWorktrees, isBuildDir, overlapsProtected } = await import(script);

// Tools that act outside the fixture (Docker prune, simulator runtimes, npm
// cache) are replaced by stubs that only log their call: a test run must never
// clean the developer's own machine.
const HOST_TOOLS = ["docker", "xcrun", "npm", "adb", "emulator", "avdmanager", "sdkmanager", "brew"];
function stubHostTools(env, dir) {
  const bin = env.PATH.split(":")[0];
  const log = join(dir, "host-tools.log");
  for (const tool of HOST_TOOLS) {
    writeFileSync(join(bin, tool), `#!/bin/sh\necho "${tool} $*" >> "${log}"\nexit 1\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  return log;
}

const git = (cwd, ...a) => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

// A main checkout and a worktree on branch "done" whose PR is merged, idle for
// three days, with an ignored .next build and node_modules.
function fixture(t, { trackNodeModules = false } = {}) {
  const dir = tempDir(t);
  const env = { ...fakeGh(dir, `console.log("MERGED");`), HOME: join(dir, "home") };
  delete env.DOCKER_HOST;
  const hostLog = stubHostTools(env, dir);
  const main = join(dir, "main");
  mkdirSync(main);
  git(main, "init", "-q", "-b", "main");
  writeFileSync(join(main, ".gitignore"), trackNodeModules ? ".next/\nnode_modules/dep/\n" : ".next/\nnode_modules/\n");
  if (trackNodeModules) {
    mkdirSync(join(main, "node_modules/custom"), { recursive: true });
    writeFileSync(join(main, "node_modules/custom/code.js"), "module.exports = 1;\n");
  }
  git(main, "add", "-A");
  git(main, "commit", "-q", "-m", "init");
  const wt = join(dir, "wt");
  git(main, "worktree", "add", "-q", "-b", "done", wt);
  mkdirSync(join(wt, ".next/cache"), { recursive: true });
  writeFileSync(join(wt, ".next/cache/a"), "x");
  mkdirSync(join(wt, "node_modules/dep"), { recursive: true });
  writeFileSync(join(wt, "node_modules/dep/index.js"), "x");
  const old = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  const gitDir = git(wt, "rev-parse", "--absolute-git-dir").trim();
  for (const p of [wt, join(gitDir, "index"), join(gitDir, "HEAD"), join(gitDir, "logs/HEAD")])
    if (existsSync(p)) utimesSync(p, old, old);
  return { main, wt, env, hostLog };
}

const cleanup = ({ main, env }, ...a) => {
  const r = spawnSync(process.execPath, [script, "--json", ...a], { cwd: main, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const labels = (items) => items.map((i) => i.label);

test("levels follow the thresholds", () => {
  const t = { watch: 60, alert: 30, critical: 15 };
  assert.deepEqual([80, 59, 29, 14].map((g) => levelFor(g, t)), ["ok", "watch", "alert", "critical"]);
});

test("reads git worktree list --porcelain", () => {
  const list = parseWorktrees("worktree /a\nHEAD 1\nbranch refs/heads/main\n\nworktree /b\nHEAD 2\ndetached\n");
  assert.deepEqual(list, [{ path: "/a", branch: "main", detached: false }, { path: "/b", branch: null, detached: true }]);
});

test("only known build folders count as build outputs", () => {
  for (const rel of ["android/app/build", "ios/Pods", ".next", "apps/web/build"]) assert.ok(isBuildDir(rel), rel);
  for (const rel of ["src/build", "docs", "build"]) assert.ok(!isBuildDir(rel), rel);
});

test("a protected path blocks anything inside it or containing it", () => {
  assert.ok(overlapsProtected("/w/.next/important", ["/w/.next"]));
  assert.ok(overlapsProtected("/w/.next", ["/w/.next/important"]));
  assert.ok(!overlapsProtected("/w/.nextjs", ["/w/.next"]));
});

test("the report alone deletes nothing", (t) => {
  const f = fixture(t);
  const report = cleanup(f);
  assert.ok(labels(report.safe).includes("wt/.next"));
  assert.ok(labels(report.safe).includes("wt/node_modules"));
  assert.ok(existsSync(join(f.wt, ".next")) && existsSync(join(f.wt, "node_modules")));
});

test("--apply-safe removes the ignored build output and dependencies of a finished worktree, not its code", (t) => {
  const f = fixture(t);
  cleanup(f, "--apply-safe");
  assert.ok(!existsSync(join(f.wt, ".next")));
  assert.ok(!existsSync(join(f.wt, "node_modules")));
  assert.ok(existsSync(join(f.wt, ".gitignore")), "tracked files stay");
  assert.ok(existsSync(join(f.env.HOME, ".cache/disk-cleanup/log.jsonl")), "removals are logged");
});

test("a path protected inside a build folder keeps the whole folder", (t) => {
  const f = fixture(t);
  cleanup(f, "--apply-safe", "--protect", join(f.wt, ".next/cache"));
  assert.ok(existsSync(join(f.wt, ".next/cache/a")));
});

test("node_modules with tracked files is never removed", (t) => {
  const f = fixture(t, { trackNodeModules: true });
  const report = cleanup(f, "--apply-safe");
  assert.ok(!labels(report.safe).includes("wt/node_modules"));
  assert.ok(existsSync(join(f.wt, "node_modules/custom/code.js")));
});

test("a worktree with uncommitted work keeps its dependencies", (t) => {
  const f = fixture(t);
  writeFileSync(join(f.wt, "draft.txt"), "wip");
  const old = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  utimesSync(f.wt, old, old);
  cleanup(f, "--apply-safe");
  assert.ok(existsSync(join(f.wt, "node_modules")));
});

test("after --apply-safe the level is computed from the space after the pass", (t) => {
  const f = fixture(t);
  // Thresholds far above any real disk: the level is critical before and after.
  const report = cleanup(f, "--apply-safe", "--thresholds", "999999999,999999998,999999997");
  assert.equal(report.levelBefore, "critical");
  assert.equal(report.level, "critical");
  // Thresholds at zero: ok whatever the disk.
  const ok = cleanup(fixture(t), "--apply-safe", "--thresholds", "0,0,0");
  assert.equal(ok.level, "ok");
  assert.equal(typeof ok.freeAfter, "number");
});

test("a run reaches no tool outside the fixture with a destructive command", (t) => {
  const f = fixture(t);
  cleanup(f, "--apply-safe");
  const calls = existsSync(f.hostLog) ? readFileSync(f.hostLog, "utf8") : "";
  assert.doesNotMatch(calls, /prune|delete|erase|uninstall/);
});

test("runs from a folder whose path has a space", (t) => {
  const dir = tempDir(t);
  const copy = join(dir, "with space", "disk-cleanup.mjs");
  mkdirSync(join(dir, "with space"));
  writeFileSync(copy, readFileSync(script));
  const f = fixture(t);
  const r = spawnSync(process.execPath, [copy, "--json"], { cwd: f.main, env: f.env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(r.stdout).level, "the report is printed");
});
