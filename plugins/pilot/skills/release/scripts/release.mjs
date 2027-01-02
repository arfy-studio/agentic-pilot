#!/usr/bin/env node
// Versions, tags and GitHub Releases ("pilot" method, reference/releases.md).
// CHANGELOG.md is the source: the text of a version there is the text of its release.
// No dependencies. Run from inside the repository (copied to scripts/pilot/release.mjs by setup).
//
//   node release.mjs check [X.Y.Z] [--in <file>]...   the changelog is valid and each file names the version
//   node release.mjs notes X.Y.Z                      print the text of a version
//   node release.mjs status                           what misses a tag or a release (exit 1 if anything does)
//   node release.mjs publish X.Y.Z <sha> --owner-ok "<the owner's words>"
//   node release.mjs sync <sha>                       for CI: publish what is missing; <sha> gets the newest version
//
// Never moves a tag, never rewrites a published release.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const HEADING = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?) · (.+) \((\d{4}-\d{2}-\d{2})\)$/;
const COMMIT = /^<!-- commit: ([0-9a-f]{40}) -->$/m;

export function compare(a, b) {
  const split = (v) => {
    const i = v.indexOf("-");
    return i < 0 ? [v.split(".").map(Number), null] : [v.slice(0, i).split(".").map(Number), v.slice(i + 1).split(".")];
  };
  const [x, xp] = split(a), [y, yp] = split(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  if (!xp || !yp) return (xp ? 0 : 1) - (yp ? 0 : 1); // 1.0.0-beta comes before 1.0.0
  for (let i = 0; i < Math.max(xp.length, yp.length); i++) {
    if (xp[i] === undefined || yp[i] === undefined) return xp[i] === undefined ? -1 : 1;
    if (xp[i] === yp[i]) continue;
    const nx = /^\d+$/.test(xp[i]), ny = /^\d+$/.test(yp[i]);
    if (nx && ny) return Number(xp[i]) - Number(yp[i]);
    if (nx !== ny) return nx ? -1 : 1;
    return xp[i] < yp[i] ? -1 : 1;
  }
  return 0;
}

// { versions: [{ version, title, date, notes }], errors: [] }, newest first as written.
export function parseChangelog(text) {
  const versions = [], errors = [];
  let current = null, fence = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    const h = fence ? null : line.match(/^## +(.+?)\s*$/);
    if (!h) { if (current) current.lines.push(line); continue; }
    current = null;
    if (/^unreleased$/i.test(h[1])) continue;
    const m = h[1].match(HEADING);
    if (!m) { errors.push(`"## ${h[1]}" should read "## vX.Y.Z · Title (YYYY-MM-DD)"`); continue; }
    const [, version, title, date] = m;
    const day = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) errors.push(`v${version}: ${date} is not a date`);
    current = { version, title, date, lines: [] };
    versions.push(current);
  }
  for (const v of versions) {
    const body = v.lines.join("\n");
    v.commit = body.match(COMMIT)?.[1]; // a past version: the commit that was built, for sync
    v.notes = body.replace(COMMIT, "").trim();
    delete v.lines;
    v.untagged = /^_Not tagged: .+_$/m.test(v.notes); // shipped, but nothing proves which commit it was
    if (!v.untagged && !/^[-*] \S/m.test(v.notes)) errors.push(`v${v.version}: no line says what changed`);
    if (/^[-*] *(…|\.\.\.|TODO|TBD)/m.test(v.notes)) errors.push(`v${v.version}: a line is still to be written`);
  }
  for (let i = 1; i < versions.length; i++)
    if (compare(versions[i - 1].version, versions[i].version) <= 0) errors.push(`v${versions[i].version} is written below v${versions[i - 1].version}: newest first, each version once`);
  return { versions, errors };
}

// True when the text names exactly this version (0.18.0 is not in "10.18.0" nor in "0.18.0-beta").
export function names(text, version) {
  return new RegExp(`(?<![\\d.])${version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\d-]|\\.\\d)`).test(text);
}

const die = (msg, code = 1) => { console.error(msg); process.exit(code); };

function readChangelog() {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const file = join(root, "CHANGELOG.md");
  if (!existsSync(file)) die("no CHANGELOG.md at the root of the repository (reference/releases.md)");
  const { versions, errors } = parseChangelog(readFileSync(file, "utf8"));
  if (errors.length) die(errors.map((e) => `✗ CHANGELOG.md: ${e}`).join("\n"));
  return { root, versions };
}

// `gh api` only: cloud sessions refuse the GraphQL API behind `gh release`.
function api(path, body, method = "POST") {
  const args = ["api", path];
  if (body) args.push("-X", method, "--input", "-");
  try {
    return JSON.parse(execFileSync("gh", args, { encoding: "utf8", input: body ? JSON.stringify(body) : undefined, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }));
  } catch (e) {
    if (!body && /HTTP 404/.test(String(e.stderr))) return null;
    die(`gh api ${path} failed: ${String(e.stderr || e.message).trim()}`);
  }
}
function all(path) {
  const out = [];
  for (let page = 1; ; page++) {
    const items = api(`${path}?per_page=100&page=${page}`) ?? [];
    out.push(...items);
    if (items.length < 100) return out;
  }
}

function github() {
  const repo = api("repos/{owner}/{repo}")?.full_name ?? die("this repository is not on GitHub, or gh cannot read it");
  const tags = new Set(all(`repos/${repo}/tags`).map((t) => t.name));
  const releases = new Map(all(`repos/${repo}/releases`).map((r) => [r.tag_name, r]));
  return { repo, tags, releases };
}

function tagCommit(repo, tag) {
  let object = api(`repos/${repo}/git/ref/tags/${tag}`)?.object;
  while (object?.type === "tag") object = api(`repos/${repo}/git/tags/${object.sha}`)?.object;
  return object?.sha;
}

function publish(gh, versions, entry, sha) {
  const { repo, tags, releases } = gh;
  const tag = `v${entry.version}`;
  const title = `${tag} · ${entry.title}`;
  if (entry.untagged) die(`CHANGELOG.md says that the commit of ${tag} is unknown: it gets no tag`);
  if (entry.commit && sha && sha !== entry.commit) die(`CHANGELOG.md says that ${tag} is ${entry.commit}, not ${sha}`);
  sha ??= entry.commit;
  const existing = releases.get(tag);
  if (existing?.draft) die(`${tag} has a draft release on GitHub: publish it or delete it first`);
  if (tags.has(tag)) {
    const at = tagCommit(repo, tag);
    if (sha && at !== sha) die(`${tag} already points to ${at}, not ${sha}. A published tag never moves: fix it in a new version.`);
  } else {
    if (!sha) die(`${tag} has no tag, and nothing says which commit it is: node release.mjs publish ${entry.version} <sha> --owner-ok "…"`);
    if (!api(`repos/${repo}/commits/${sha}`)) die(`commit ${sha} is not on GitHub`);
    const object = api(`repos/${repo}/git/tags`, { tag, message: title, object: sha, type: "commit" });
    api(`repos/${repo}/git/refs`, { ref: `refs/tags/${tag}`, sha: object.sha });
    tags.add(tag);
  }
  if (existing) return console.log(`${tag} is already released: ${existing.html_url}`);
  const older = versions.find((v) => compare(v.version, entry.version) < 0 && tags.has(`v${v.version}`));
  const link = older ? `\n\n**All changes**: https://github.com/${repo}/compare/v${older.version}...${tag}` : "";
  const prerelease = entry.version.includes("-");
  const stable = [...releases.values()].filter((r) => !r.draft && !r.prerelease && /^v\d+\.\d+\.\d+$/.test(r.tag_name));
  const latest = !prerelease && stable.every((r) => compare(r.tag_name.slice(1), entry.version) < 0);
  const release = api(`repos/${repo}/releases`, {
    tag_name: tag, name: title, prerelease, make_latest: String(latest),
    body: `_${entry.date}_\n\n${entry.notes}${link}`,
  });
  releases.set(tag, release);
  console.log(`released ${title}: ${release.html_url}`);
}

function main([command, ...rest]) {
  const args = [], files = [];
  let ownerOk = "";
  while (rest.length) {
    const a = rest.shift();
    if (a === "--in") files.push(rest.shift() ?? die("--in needs a file", 2));
    else if (a === "--owner-ok") ownerOk = rest.shift() ?? "";
    else if (a.startsWith("--")) die(`unknown option ${a}`, 2);
    else args.push(a);
  }
  const wanted = args[0]?.replace(/^v/, "");
  const find = (versions) => versions.find((v) => v.version === wanted) ?? die(`CHANGELOG.md has no v${wanted}`);
  const fullSha = (s) => (/^[0-9a-f]{40}$/.test(s ?? "") ? s : die("the commit must be its full 40-character SHA", 2));

  if (command === "check") {
    const { root, versions } = readChangelog();
    const entry = wanted ? find(versions) : versions[0] ?? die("✗ CHANGELOG.md: no version yet");
    const missing = files.filter((f) => !existsSync(join(root, f)) || !names(readFileSync(join(root, f), "utf8"), entry.version));
    if (missing.length) die(missing.map((f) => `✗ ${f} does not name version ${entry.version}`).join("\n"));
    console.log(`✓ v${entry.version} · ${entry.title}`);
  } else if (command === "notes" && wanted) {
    console.log(find(readChangelog().versions).notes);
  } else if (command === "status") {
    const { versions } = readChangelog();
    const { tags, releases } = github();
    const known = new Set(versions.map((v) => `v${v.version}`));
    const lines = versions.flatMap(({ version, untagged }) => {
      if (untagged) return [];
      const tag = `v${version}`, r = releases.get(tag);
      const lacks = [!tags.has(tag) && "tag", (!r || r.draft) && "release"].filter(Boolean);
      return lacks.length ? [`✗ ${tag}: no ${lacks.join(", no ")}`] : [];
    });
    for (const t of tags) if (/^v\d+\.\d+\.\d+/.test(t) && !known.has(t)) lines.push(`✗ ${t}: tagged, but not in CHANGELOG.md`);
    if (lines.length) die(lines.join("\n"));
    console.log(versions.length ? "✓ every version has its tag and its release" : "✓ no version released yet");
  } else if (command === "publish" && wanted) {
    const sha = fullSha(args[1]);
    if (!ownerOk.trim()) die("a tag and a release need the owner's OK on the version, the commit and the text: --owner-ok \"<their words>\"");
    const { versions } = readChangelog();
    publish(github(), versions, find(versions), sha);
  } else if (command === "sync") {
    const sha = fullSha(args[0]);
    const { versions } = readChangelog();
    const gh = github();
    // Oldest first, so that GitHub lists them in order. A past version gets a tag
    // only on the commit that its entry names.
    for (const entry of [...versions].reverse()) {
      if (entry.untagged) continue;
      if (gh.releases.get(`v${entry.version}`)?.draft === false && gh.tags.has(`v${entry.version}`)) continue;
      publish(gh, versions, entry, entry === versions[0] && !entry.commit && !gh.tags.has(`v${entry.version}`) ? sha : undefined);
    }
    console.log(versions.length ? `✓ up to date: v${versions[0].version}` : "✓ no version to release yet");
  } else {
    die("usage: release.mjs check [X.Y.Z] [--in <file>]… | notes X.Y.Z | status | publish X.Y.Z <sha> --owner-ok \"…\" | sync <sha>", 2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
