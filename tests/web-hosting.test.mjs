// The command that web-hosting.md gives for Vercel decides whether a site goes online:
// 0 cancels the build, 1 builds. It is read from the page itself and run in clones made
// the way Vercel makes them (ten commits).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tempDir } from "./helpers.mjs";

const page = readFileSync(new URL("../plugins/pilot/reference/web-hosting.md", import.meta.url), "utf8");
const { ignoreCommand } = JSON.parse(page.match(/```json\n([\s\S]*?"ignoreCommand"[\s\S]*?)```/)[1]);
const CANCELED = 0, BUILT = 1;

// A repository with a site in web/site, next to an app and a shared package.
function repo(t) {
  const root = tempDir(t), dir = join(root, "origin");
  mkdirSync(dir);
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" }).trim();
  let n = 0;
  const commit = (...paths) => {
    for (const path of paths) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), `${++n}`);
    }
    git("add", "-A");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q", "-b", "main");
  commit("README.md");
  const online = commit("web/site/index.html", "app/main.ts", "packages/ui/button.ts");
  const deploy = (previous = "", command = ignoreCommand) => {
    const clone = join(root, `clone-${++n}`);
    execFileSync("git", ["clone", "-q", "--depth=10", `file://${dir}`, clone]);
    return spawnSync("sh", ["-c", command], { cwd: join(clone, "web/site"), env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previous } }).status;
  };
  return { git, commit, deploy, online };
}

test("a commit to the app does not build the site", (t) => {
  const r = repo(t);
  r.commit("app/main.ts");
  assert.equal(r.deploy(r.online), CANCELED);
});

test("a commit to the site builds it", (t) => {
  const r = repo(t);
  r.commit("web/site/index.html");
  assert.equal(r.deploy(r.online), BUILT);
});

test("a change to the site followed by one to the app, pushed together, is built", (t) => {
  const r = repo(t);
  r.commit("web/site/index.html");
  r.commit("app/main.ts");
  assert.equal(r.deploy(r.online), BUILT);
});

test("a shared package builds the site once its path is listed", (t) => {
  const r = repo(t);
  r.commit("packages/ui/button.ts");
  assert.equal(r.deploy(r.online), CANCELED);
  assert.equal(r.deploy(r.online, ignoreCommand.replace("-- .", "-- . ../../packages/ui")), BUILT);
});

test("a last deployment older than the downloaded commits builds", (t) => {
  const r = repo(t);
  for (let i = 0; i < 12; i++) r.commit("app/main.ts");
  assert.equal(r.deploy(r.online), BUILT);
});

test("the first push of a branch that only touches the app builds nothing", (t) => {
  const r = repo(t);
  for (let i = 0; i < 12; i++) r.commit("app/main.ts");
  r.git("checkout", "-qb", "feature");
  r.commit("app/main.ts");
  r.commit("app/main.ts");
  assert.equal(r.deploy(), CANCELED);
});

test("the first push of a branch that touches the site builds, whatever its last commit", (t) => {
  const r = repo(t);
  for (let i = 0; i < 12; i++) r.commit("app/main.ts");
  r.git("checkout", "-qb", "feature");
  r.commit("web/site/index.html");
  r.commit("app/main.ts");
  assert.equal(r.deploy(), BUILT);
});

test("a site whose change was undone before the deployment is not built", (t) => {
  const r = repo(t);
  r.commit("web/site/index.html");
  r.git("revert", "--no-edit", "HEAD");
  assert.equal(r.deploy(r.online), CANCELED);
});
