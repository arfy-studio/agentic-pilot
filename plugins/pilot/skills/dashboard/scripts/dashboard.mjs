#!/usr/bin/env node
// Build the dashboard of a version: its pipeline stage by stage, workstreams, tests,
// bugs, what is done, what is left and what waits for the owner. Reads GitHub and the
// version folder. Part of the "pilot" method. No dependencies: needs node and an
// authenticated gh (GH_TOKEN in CI). Run from inside the project repository.
//
//   node dashboard.mjs X.Y.Z [--out file.html] [--pilot PILOT.md] [--decisions DECISIONS.md]
//   node dashboard.mjs X.Y.Z --share file.html   the version to send outside the team
//   node dashboard.mjs --serve [repo …] [--port 4747] [--open]   live page of every open version
//   node dashboard.mjs --site <dir>              one page per open milestone vX.Y.Z, for a static host
//   node dashboard.mjs --demo file.html          a made-up version that plays from start to release
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModel, closingRefs, readConfig, toShared } from "./model.mjs";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : undefined; };
const usage = () => {
  console.error("usage: node dashboard.mjs X.Y.Z [--out file.html] [--share file.html] | --serve [repo …] [--port N] [--open] | --site <dir> | --demo <file.html>");
  process.exit(2);
};

const here = dirname(fileURLToPath(import.meta.url));
const asset = (f) => readFileSync(join(here, f), "utf8");

// ── Writing pages ──
const inline = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
let template;
function page(data) {
  template ??= asset("dashboard.template.html")
    .replace("/*__FONTS__*/", () => asset("assets/fonts.css"))
    .replace("/*__ICONS__*/null", () => inline(JSON.parse(asset("assets/icons.json"))))
    .replace("/*__TO_SHARED__*/null", () => toShared.toString());
  return template.replace("/*__DATA__*/null", () => inline(data));
}
function write(out, data, { json = false } = {}) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page(data));
  if (json) writeFileSync(join(dirname(out), "data.json"), JSON.stringify(data));
  console.log(out);
}

if (args.includes("--demo")) {
  const { demoFrames } = await import("./demo.mjs");
  const frames = demoFrames();
  write(opt("--demo") || usage(), { ...frames[0], frames });
  process.exit(0);
}
if (args.includes("--serve")) {
  const { serve } = await import("./serve.mjs");
  const paths = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--port");
  await serve({ script: fileURLToPath(import.meta.url), repos: paths.length ? paths : [process.cwd()], port: Number(opt("--port") ?? 4747), open: args.includes("--open") });
  await new Promise(() => {}); // until Ctrl+C
}

// ── Reading GitHub ──
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const gh = (...a) => JSON.parse(execFileSync("gh", a, { encoding: "utf8", maxBuffer: 64 << 20 }));
// Every page of a REST list: --paginate prints one JSON array per page, --slurp wraps them in one array.
const ghAll = (path) => gh("api", path, "--paginate", "--slurp").flat();
const repo = gh("repo", "view", "--json", "nameWithOwner,url");
// The live server rebuilds every minute: reviews of a PR that did not change come from this file.
const cacheFile = process.env.PILOT_DASHBOARD_CACHE;
const cache = cacheFile && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
const semver = (v) => v.split(/[.-]/).slice(0, 3).map(Number);
const releaseBranch = (v) => process.env.PILOT_RELEASE_BRANCH_PREFIX ? `${process.env.PILOT_RELEASE_BRANCH_PREFIX}${v}` : `release/${v}`;
const bySemver = (a, b) => { const x = semver(a), y = semver(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

function collect(version, { pilot, decisions } = {}) {
  const milestone = `v${version}`;
  const versionDir = join(root, "docs", "versions", milestone);
  const issues = gh("issue", "list", "--milestone", milestone, "--state", "all", "--limit", "500",
    "--json", "number,title,state,labels,url,createdAt,closedAt");
  const prFields = "number,title,body,state,url,headRefOid,headRefName,baseRefName,mergedAt,updatedAt,isDraft,statusCheckRollup,additions,deletions";
  // PRs of the version: those in the milestone, plus every PR based on the release
  // branch (release/X.Y.Z), which often carry no milestone.
  const prs = [];
  for (const search of [`milestone:${milestone}`, `base:${releaseBranch(version)}`]) {
    for (const pr of gh("pr", "list", "--state", "all", "--limit", "200", "--search", search, "--json", prFields))
      if (!prs.some((p) => p.number === pr.number)) prs.push(pr);
  }

  // Latest review by the project's reviewer (Codex, or another one through codex-review.sh), and whether it is on the head SHA.
  for (const pr of prs) {
    const key = `${repo.nameWithOwner}#${pr.number}@${pr.headRefOid}@${pr.updatedAt}`;
    if (cacheFile && key in cache) { if (cache[key]) pr.codex = cache[key]; }
    else try {
      const reviews = ghAll(`repos/${repo.nameWithOwner}/pulls/${pr.number}/reviews`);
      const codex = reviews.filter((r) => /codex|_pilot review by /i.test(`${r.user?.login || ""} ${r.body || ""}`)).pop();
      if (codex) {
        const body = codex.body || "";
        const verdict = /\b(favorable|favourable|approved?)\b/i.test(body.split("\n").slice(-40).join("\n"))
          && !/\bnot favorable|unfavorable|défavorable\b/i.test(body) ? "favorable" : "changes";
        // Findings: "P1.2" items in the body (Codex CLI script), or P0-P2 badges in the
        // review's inline comments (Codex in GitHub).
        let findings = (body.match(/\bP[0-2]\.\d+/g) || []).length;
        if (!findings) {
          const comments = ghAll(`repos/${repo.nameWithOwner}/pulls/${pr.number}/reviews/${codex.id}/comments`);
          findings = comments.filter((c) => /\bP[0-2] Badge\b|^\s*\**P[0-2]\b/m.test(c.body || "")).length;
        }
        pr.codex = { sha: codex.commit_id, onHead: codex.commit_id === pr.headRefOid, verdict, findings, url: codex.html_url, at: codex.submitted_at };
      }
      // Codex in GitHub answers a clean review with a PR comment, not a review:
      // "Didn't find any major issues" and "Reviewed commit: `<sha>`".
      const comments = ghAll(`repos/${repo.nameWithOwner}/issues/${pr.number}/comments`);
      const clean = comments.filter((c) => /codex/i.test(c.user?.login || "") && /didn.t find any major issues/i.test(c.body || "")).pop();
      const cleanSha = clean && (clean.body.match(/Reviewed commit:\**\s*`([0-9a-f]{7,40})`/i) || [])[1];
      if (cleanSha && (!pr.codex || clean.created_at > pr.codex.at)) {
        pr.codex = { sha: cleanSha, onHead: pr.headRefOid.startsWith(cleanSha), verdict: "favorable", findings: 0, url: clean.html_url, at: clean.created_at };
      }
      cache[key] = pr.codex || null;
    } catch { /* review lookup is best effort */ }
    const checks = pr.statusCheckRollup || [];
    pr.checks = {
      total: checks.length,
      failed: checks.filter((c) => ["FAILURE", "ERROR", "CANCELLED", "TIMED_OUT"].includes(c.conclusion || c.state)).length,
      pending: checks.filter((c) => !(c.conclusion || c.state) || ["PENDING", "IN_PROGRESS", "QUEUED", "EXPECTED"].includes(c.status || c.state)).length,
    };
    delete pr.statusCheckRollup;
  }

  // An issue is delivered when it is closed, or when a merged PR into the release branch
  // closes it ("Closes #N", "Fixes #N", "Resolves #N"). GitHub only closes issues when the
  // PR lands on the default branch, so release-branch work would otherwise stay "Todo"
  // until the release is merged back into main.
  const deliveredBy = new Map();
  for (const pr of prs) {
    if (pr.state !== "MERGED" || pr.baseRefName !== releaseBranch(version)) continue;
    for (const n of closingRefs(`${pr.title}\n${pr.body || ""}`)) if (!deliveredBy.has(n)) deliveredBy.set(n, { pr: pr.number, at: pr.mergedAt });
  }
  for (const i of issues) {
    const by = deliveredBy.get(i.number);
    if (i.state === "OPEN" && by) i.deliveredIn = by;
  }
  for (const pr of prs) { pr.closes = [...closingRefs(`${pr.title}\n${pr.body || ""}`)]; delete pr.body; }
  if (cacheFile) writeFileSync(cacheFile, JSON.stringify(cache));

  // The working copies may be named in English or in French (PILOTE.md, DECISIONS-<owner>.md).
  const read = (names, override) => {
    if (override) return existsSync(override) ? readFileSync(override, "utf8") : "";
    for (const n of names) { const p = join(versionDir, n); if (existsSync(p)) return readFileSync(p, "utf8"); }
    return "";
  };
  const decisionFiles = existsSync(versionDir) ? readdirSync(versionDir).filter((f) => /^DECISIONS-[\w-]+\.md$/i.test(f)).sort() : [];
  decisionFiles.unshift("DECISIONS.md"); // the canonical inbox wins over owner-specific files

  // Tests: the acceptance cases, the results table and the JUnit reports of the version folder.
  const reportDir = join(versionDir, "reports");
  const reports = existsSync(reportDir) ? readdirSync(reportDir).filter((f) => /\.xml$/i.test(f)).sort().map((file) => ({ file, xml: readFileSync(join(reportDir, file), "utf8") })) : [];
  const casesFile = join(root, "e2e", "acceptance", `${milestone}.md`);
  const tests = { cases: existsSync(casesFile) ? readFileSync(casesFile, "utf8") : "", results: read(["TESTS.md"]), reports };

  // A published GitHub Release ends the pipeline. None yet is the normal case, so stay quiet.
  let release = null;
  try {
    const r = JSON.parse(execFileSync("gh", ["api", `repos/${repo.nameWithOwner}/releases/tags/${milestone}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    if (r.tag_name) release = { url: r.html_url, at: r.published_at, draft: r.draft };
  } catch { /* not released */ }

  return buildModel({
    version, repo, generatedAt: new Date().toISOString(), releaseBranch: releaseBranch(version), config: projectConfig(),
    issues, prs, tests, release, pilot: read(["PILOT.md", "PILOTE.md"], pilot), decisions: read(decisionFiles, decisions),
  });
}

// docs/pilot/dashboard.json: name, icon, colour, language, stages and sections of the project.
function projectConfig() {
  const file = join(root, "docs", "pilot", "dashboard.json");
  const config = readConfig(existsSync(file) ? readFileSync(file, "utf8") : "");
  // An icon given as a path becomes part of the page. It must be an image of this repository.
  const type = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp", ".svg": "svg+xml" }[extname(config.icon).toLowerCase()];
  if (type) {
    const path = resolve(root, config.icon);
    config.icon = path.startsWith(root + sep) && existsSync(path) ? `data:image/${type};base64,${readFileSync(path).toString("base64")}` : "";
  }
  return config;
}

const site = opt("--site");
if (site) {
  // Every open milestone named vX.Y.Z, oldest version first; the oldest is also the home page.
  // `live` is how often an open page looks for a newer data.json, in seconds.
  const live = process.env.PILOT_DASHBOARD_SERVE ? 5 : 120, serve = !!process.env.PILOT_DASHBOARD_SERVE;
  const milestones = ghAll(`repos/${repo.nameWithOwner}/milestones?state=open&per_page=100`);
  const versions = milestones.map((m) => m.title.match(/^v(\d+\.\d+\.\d+\S*)$/)?.[1]).filter(Boolean).sort(bySemver);
  if (!versions.length) {
    write(join(site, "index.html"), { version: null, versions, repo, config: projectConfig(), generatedAt: new Date().toISOString(), base: "", live, serve }, { json: true });
  } else {
    for (const v of versions) {
      const data = { ...collect(v), versions, live, serve };
      write(join(site, `v${v}`, "index.html"), { ...data, base: "../" }, { json: true });
      if (v === versions[0]) write(join(site, "index.html"), { ...data, base: "" }, { json: true });
    }
  }
  writeFileSync(join(site, ".nojekyll"), "");
} else {
  const version = (args[0] || "").replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+/.test(version)) usage();
  const data = { ...collect(version, { pilot: opt("--pilot"), decisions: opt("--decisions") }), versions: [version], base: null, live: 0 };
  const share = opt("--share");
  if (share) write(share, toShared(data));
  if (!share || opt("--out")) write(opt("--out") || join(root, "docs", "versions", `v${version}`, "dashboard.html"), data);
}
