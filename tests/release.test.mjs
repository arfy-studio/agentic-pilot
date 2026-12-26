// release.mjs creates public tags and releases: it must never move a tag, never guess
// a commit, and refuse a changelog or a README that does not describe the version.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh } from "./helpers.mjs";
import { compare, names, parseChangelog } from "../plugins/pilot/skills/release/scripts/release.mjs";

const script = new URL("../plugins/pilot/skills/release/scripts/release.mjs", import.meta.url).pathname;
const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);
const LOG = `# Changelog

## v1.1.0 · Dark mode (2026-03-14)

### Added
- Dark mode.

## v1.0.0 · First version (2026-01-02)

- Everything.
`;

// A small GitHub kept in a JSON file: tags { name: commit }, releases, known commits.
const GH = `
const fs = require("node:fs");
const db = JSON.parse(fs.readFileSync(env.DB, "utf8"));
const out = (v) => { fs.writeFileSync(env.DB, JSON.stringify(db)); console.log(JSON.stringify(v)); process.exit(0); };
const no = (code) => { console.error("gh: error (HTTP " + code + ")"); process.exit(1); };
if (db.down) no(500);
const path = args[1], body = args.includes("--input") ? JSON.parse(fs.readFileSync(0, "utf8")) : null;
const page = (list) => { const n = Number(path.match(/&page=(\\d+)/)[1]); return list.slice((n - 1) * 100, n * 100); };
if (path === "repos/{owner}/{repo}") out({ full_name: "acme/app" });
if (path.startsWith("repos/acme/app/tags?")) out(page(Object.keys(db.tags).map((name) => ({ name }))));
if (path.startsWith("repos/acme/app/releases?")) out(page(db.releases));
let m;
if ((m = path.match(/commits\\/(.+)$/))) db.commits.includes(m[1]) ? out({ sha: m[1] }) : no(404);
if ((m = path.match(/git\\/ref\\/tags\\/(.+)$/))) out({ object: { type: "tag", sha: "obj-" + m[1] } });
if ((m = path.match(/git\\/tags\\/obj-(.+)$/))) out({ object: { type: "commit", sha: db.tags[m[1]] } });
if (path.endsWith("/git/tags")) { db.pending = body; out({ sha: "obj" }); }
if (path.endsWith("/git/refs")) { db.tags[body.ref.replace("refs/tags/", "")] = db.pending.object; out({}); }
if (path.endsWith("/releases")) { const r = { ...body, html_url: "https://x/" + body.tag_name }; db.releases.push(r); out(r); }
no(404);
`;

function run(t, cliArgs, { log = LOG, files = {}, db = {} } = {}) {
  const dir = tempDir(t);
  execFileSync("git", ["init", "-q", dir]);
  if (log !== null) writeFileSync(join(dir, "CHANGELOG.md"), log);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const dbFile = join(dir, "db.json");
  writeFileSync(dbFile, JSON.stringify({ tags: {}, releases: [], commits: [A, B, C], ...db }));
  const r = spawnSync(process.execPath, [script, ...cliArgs], { cwd: dir, env: { ...fakeGh(dir, GH), DB: dbFile }, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, db: JSON.parse(readFileSync(dbFile, "utf8")) };
}
const rel = (v, extra = {}) => ({ tag_name: v, draft: false, prerelease: false, html_url: `https://x/${v}`, ...extra });

test("versions are ordered like semver, pre-releases first", () => {
  const sorted = ["1.0.0", "0.10.0", "0.9.0", "1.0.0-beta.10", "1.0.0-beta.2"].sort(compare);
  assert.deepEqual(sorted, ["0.9.0", "0.10.0", "1.0.0-beta.2", "1.0.0-beta.10", "1.0.0"]);
});

test("a file names a version only when it is exactly that one", () => {
  for (const yes of ["v1.1.0", '"1.1.0"', "It is 1.1.0.", "1.1.0, out"]) assert.ok(names(yes, "1.1.0"), yes);
  for (const no of ["11.1.0", "1.1.01", "1.1.0-beta.1", "2.1.1.0", "1.1.0.4", "1x1y0"]) assert.ok(!names(no, "1.1.0"), no);
});

const faults = [
  ["a heading in another format", "## [1.1.0] - 2026-03-14\n- x", /should read/],
  ["an impossible date", "## v1.1.0 · T (2026-02-30)\n- x", /not a date/],
  ["a version with nothing in it", "## v1.1.0 · T (2026-03-14)\n\n### Added\n", /no line says/],
  ["a line still to write", "## v1.1.0 · T (2026-03-14)\n- …", /still to be written/],
  ["the oldest version first", "## v1.0.0 · T (2026-01-01)\n- x\n## v1.1.0 · T (2026-01-02)\n- x", /newest first/],
  ["the same version twice", "## v1.0.0 · T (2026-01-01)\n- x\n## v1.0.0 · T (2026-01-01)\n- x", /each version once/],
];
for (const [what, text, message] of faults) test(`the changelog refuses ${what}`, () => assert.match(parseChangelog(text).errors.join("\n"), message));

test("an Unreleased section and headings inside code are not versions", () => {
  const { versions, errors } = parseChangelog(`## Unreleased\n- soon\n${LOG}\n\`\`\`\n## not a version\n\`\`\`\n`);
  assert.deepEqual(errors, []);
  assert.deepEqual(versions.map((v) => v.version), ["1.1.0", "1.0.0"]);
  assert.doesNotMatch(versions[0].notes, /soon|Everything/);
});

test("check passes when the files name the version, and says which one does not", (t) => {
  const files = { "README.md": "Now at v1.1.0.", "package.json": '{"version":"1.0.0"}' };
  assert.equal(run(t, ["check", "1.1.0", "--in", "README.md"], { files }).status, 0);
  const r = run(t, ["check", "--in", "README.md", "--in", "package.json"], { files });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /package\.json does not name version 1\.1\.0/);
  assert.doesNotMatch(r.stderr, /README/);
  assert.equal(run(t, ["check"], { log: null }).status, 1);
  assert.equal(run(t, ["check"], { log: "# Changelog\n" }).status, 1);
});

test("publish tags the commit, writes the changelog's text and links to the previous version", (t) => {
  const r = run(t, ["publish", "1.1.0", B, "--owner-ok", "yes, publish"], { db: { tags: { "v1.0.0": A }, releases: [rel("v1.0.0")] } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.db.tags["v1.1.0"], B);
  const made = r.db.releases.at(-1);
  assert.equal(made.name, "v1.1.0 · Dark mode");
  assert.equal(made.make_latest, "true");
  assert.match(made.body, /^_2026-03-14_\n\n### Added\n- Dark mode\.\n\n\*\*All changes\*\*: .*compare\/v1\.0\.0\.\.\.v1\.1\.0$/);
  assert.doesNotMatch(JSON.stringify(r.db), /yes, publish/, "the owner's words stay private");
});

test("a past version is released without becoming the latest", (t) => {
  const r = run(t, ["publish", "1.0.0", A, "--owner-ok", "ok"], { db: { tags: { "v1.1.0": B }, releases: [rel("v1.1.0")] } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.db.releases.at(-1).make_latest, "false");
});

const refusals = [
  ["without the owner's OK", ["publish", "1.1.0", B], {}, /owner's OK/],
  ["with a short SHA", ["publish", "1.1.0", "abc1234", "--owner-ok", "ok"], {}, /40-character/],
  ["a commit GitHub does not have", ["publish", "1.1.0", "d".repeat(40), "--owner-ok", "ok"], {}, /not on GitHub/],
  ["a version the changelog does not have", ["publish", "1.2.0", B, "--owner-ok", "ok"], {}, /has no v1\.2\.0/],
  ["to move a tag", ["publish", "1.1.0", B, "--owner-ok", "ok"], { tags: { "v1.1.0": A } }, /never moves/],
  ["over a draft", ["publish", "1.1.0", B, "--owner-ok", "ok"], { releases: [rel("v1.1.0", { draft: true })] }, /draft/],
  ["when GitHub answers with an error", ["publish", "1.1.0", B, "--owner-ok", "ok"], { down: true }, /failed/],
];
for (const [what, cliArgs, db, message] of refusals) {
  test(`publish refuses ${what}, and changes nothing`, (t) => {
    const r = run(t, cliArgs, { db });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
    assert.deepEqual([r.db.tags, r.db.releases], [db.tags ?? {}, db.releases ?? []]);
  });
}

test("sync releases the tagged past oldest first, then tags the newest at the given commit", (t) => {
  const r = run(t, ["sync", C], { db: { tags: { "v1.0.0": A } } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.db.tags, { "v1.0.0": A, "v1.1.0": C });
  assert.deepEqual(r.db.releases.map((x) => x.tag_name), ["v1.0.0", "v1.1.0"]);
});

test("sync run again later changes nothing", (t) => {
  const db = { tags: { "v1.0.0": A, "v1.1.0": B }, releases: [rel("v1.0.0"), rel("v1.1.0")] };
  const r = run(t, ["sync", C], { db });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([r.db.tags, r.db.releases], [db.tags, db.releases]);
});

test("sync finishes a version whose tag exists but whose release failed", (t) => {
  const r = run(t, ["sync", C], { db: { tags: { "v1.0.0": A, "v1.1.0": B }, releases: [rel("v1.0.0")] } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.db.tags["v1.1.0"], B);
  assert.equal(r.db.releases.length, 2);
});

test("sync does not take a draft for a release", (t) => {
  const db = { tags: { "v1.0.0": A, "v1.1.0": B }, releases: [rel("v1.0.0"), rel("v1.1.0", { draft: true })] };
  const r = run(t, ["sync", C], { db });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /v1\.1\.0 has a draft/);
});

test("sync never guesses the commit of a past version", (t) => {
  const r = run(t, ["sync", C]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /v1\.0\.0 has no tag/);
  assert.deepEqual(r.db.tags, {});
});

test("sync tags a past version on the commit its entry names, which stays out of the release", (t) => {
  const log = LOG.replace("(2026-01-02)\n", `(2026-01-02)\n<!-- commit: ${A} -->\n`);
  const r = run(t, ["sync", C], { log });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.db.tags, { "v1.0.0": A, "v1.1.0": C });
  assert.doesNotMatch(r.db.releases[0].body, /commit:/);
  assert.match(run(t, ["publish", "1.0.0", B, "--owner-ok", "ok"], { log }).stderr, /CHANGELOG\.md says/);
  assert.match(run(t, ["sync", C], { log, db: { tags: { "v1.0.0": B } } }).stderr, /never moves/);
});

test("a version whose commit is unknown is left alone", (t) => {
  const log = LOG.replace("- Everything.", "_Not tagged: commit unknown._");
  const r = run(t, ["sync", C], { log });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(Object.keys(r.db.tags), ["v1.1.0"]);
  assert.equal(run(t, ["status"], { log, db: r.db }).status, 0);
  assert.equal(run(t, ["publish", "1.0.0", A, "--owner-ok", "ok"], { log }).status, 1);
});

test("status lists what is missing, across pages, and is quiet on a new project", (t) => {
  const r = run(t, ["status"], { db: { tags: { "v1.0.0": A, "v0.9.0": A }, releases: [] } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /v1\.1\.0: no tag, no release/);
  assert.match(r.stderr, /v1\.0\.0: no release/);
  assert.match(r.stderr, /v0\.9\.0: tagged, but not in CHANGELOG/);
  const others = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`other-${i}`, A]));
  const db = { tags: { ...others, "v1.0.0": A, "v1.1.0": B }, releases: [rel("v1.0.0"), rel("v1.1.0")] };
  assert.equal(run(t, ["status"], { db }).status, 0);
  assert.equal(run(t, ["status"], { log: "# Changelog\n" }).status, 0);
});
