// Shared by the tests of security-gate.mjs: a temporary project, and scanners that answer
// like the real ones.
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tempDir } from "./helpers.mjs";

export const script = new URL("../plugins/pilot/skills/setup/scripts/security-gate.mjs", import.meta.url).pathname;
// Built at run time, so that this file holds nothing that looks like a key.
export const FAKE = ["ghp", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"].join("_");
export const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

// Scanners that answer like the real ones, without the network. The fake gitleaks leaves the
// secret in its answer on purpose: the gate must not copy it.
const GITLEAKS = `
const { execFileSync } = require("node:child_process");
const range = args.find((a) => a.startsWith("--log-opts=")).slice(11).split(" ");
let commit, file; const out = [];
try {
  for (const l of execFileSync("git", ["-C", args[1], "log", "-p", "-U0", "--format=commit %H", ...range], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).split("\\n")) {
    if (/^commit [0-9a-f]{40}$/.test(l)) commit = l.slice(7);
    if (l.startsWith("+++ ")) file = l.slice(6);
    const m = l.match(/^\\+.*(ghp_[A-Za-z0-9]{36})/);
    if (m && !(env.GITLEAKS_CONFIG_TOML || "").includes(file)) out.push({ RuleID: "github-pat", File: file, StartLine: 1, Commit: commit, Secret: m[1], Match: l });
  }
} catch { console.error("ERR [git] fatal: bad revision"); }
console.log(JSON.stringify(out));
`;
const OSV = `
const { readdirSync, readFileSync } = require("node:fs"); const { join } = require("node:path");
const dir = args.at(-1), db = JSON.parse(env.VULNS || "{}"), results = [];
for (const f of readdirSync(dir, { recursive: true })) if (String(f).endsWith("package-lock.json")) {
  const packages = [];
  for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(dir, String(f)), "utf8")).packages)) { const name = k.replace("node_modules/", ""); if (db[name]) packages.push({ package: { name, version: v.version, ecosystem: "npm" }, dependency_groups: v.dev ? ["dev"] : undefined, groups: [{ ids: [db[name][0]], max_severity: db[name][1] }] }); }
  if (packages.length) results.push({ source: { path: join(dir, String(f)) }, packages });
}
console.log(JSON.stringify({ results })); process.exit(results.length ? 1 : 0);
`;

export function project(t, files, { tools = ["gitleaks", "osv-scanner"] } = {}) {
  const root = tempDir(t), dir = join(root, "repo"), bin = join(root, "bin");
  mkdirSync(dir); mkdirSync(bin);
  // A PATH with git and node only: a scanner installed on this machine must not answer.
  for (const tool of ["git", "node"]) execFileSync("ln", ["-s", execFileSync("which", [tool], { encoding: "utf8" }).trim(), join(bin, tool)]);
  for (const [name, source] of [["gitleaks", GITLEAKS], ["osv-scanner", OSV]]) if (tools.includes(name)) {
    writeFileSync(join(bin, name), `#!/usr/bin/env node\nconst args = process.argv.slice(2), env = process.env;\n${source}`);
    chmodSync(join(bin, name), 0o755);
  }
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const write = (all) => { for (const [f, c] of Object.entries(all)) { if (c === null) { rmSync(join(dir, f)); continue; } mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof c === "string" ? c : JSON.stringify(c)); } };
  const commit = (all) => { write(all); git("add", "-A"); git("commit", "-qm", "change"); return git("rev-parse", "HEAD"); };
  git("init", "-q", "-b", "main");
  const sha = commit({ ".gitignore": ".env*\n!.env.example\n", ...files });
  const gate = (args, env = {}) => { const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8", env: { HOME: root, PATH: bin, ...env } }); return { code: r.status, out: r.stdout, err: r.stderr }; };
  const run = (at, args = [], env) => {
    const stage = args.includes("--stage") ? [] : ["--stage", "candidate"];
    const r = gate(["run", "--sha", at, ...stage, "--visibility", "private", ...args], env);
    const name = `SECURITY-GATE-${args.includes("--stage") ? args[args.indexOf("--stage") + 1] : "candidate"}-${at.slice(0, 7)}`;
    const work = join(dir, ".git/pilot-security-gate");
    const read = (x) => (existsSync(join(work, name + x)) ? readFileSync(join(work, name + x), "utf8") : null);
    return { ...r, report: read(".md"), marker: JSON.parse(read(".json")) };
  };
  // Records every open check as passed.
  const readAll = (at, args = ["--stage", "candidate"], env) => {
    for (const id of gate(["run", "--sha", at, ...args], env).out.matchAll(/^\? ([a-z-]+) · /gm)) { const r = gate(["record", id[1], "pass", "--evidence", "read app.ts, https://example.com/run/1", "--sha", at, ...args], env); assert.equal(r.code, 0, r.err); }
  };
  return { dir, git, write, commit, sha, gate, run, readAll };
}

export const lock = (deps) => ({ lockfileVersion: 3, packages: Object.fromEntries(Object.entries(deps).map(([n, v]) => [`node_modules/${n}`, typeof v === "string" ? { version: v } : v])) });
const HEADERS = "/*\n Content-Security-Policy: default-src 'self'\n Strict-Transport-Security: max-age=1\n X-Frame-Options: DENY\n X-Content-Type-Options: nosniff\n Referrer-Policy: same-origin\n";
export const mobile = { "app.json": { expo: { name: "a", version: "1.2.3" } }, "package.json": { version: "0.0.1", dependencies: { expo: "1" } }, "package-lock.json": lock({ expo: "1.0.0" }), "src/session.ts": "AsyncStorage.setItem('t', t)\n" };
export const site = { "index.html": "<h1>Hi</h1>", "_headers": HEADERS };
