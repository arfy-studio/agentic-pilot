// dashboard.mjs reads a version from GitHub and writes one HTML page with the
// data inlined. A fake gh serves a small milestone; the tests read the data back.
// The rules that decide each state are pure functions in model.mjs, tested directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir, fakeGh } from "./helpers.mjs";
import { buildModel, collectTests, parseJUnit, readConfig, stateOf, table, toShared } from "../plugins/pilot/skills/dashboard/scripts/model.mjs";
import { demoFrames } from "../plugins/pilot/skills/dashboard/scripts/demo.mjs";

const script = new URL("../plugins/pilot/skills/dashboard/scripts/dashboard.mjs", import.meta.url).pathname;
const HEAD10 = "1".repeat(40);
const HEAD11 = "2".repeat(40);

const issues = [
  { number: 1, title: "Onboarding", state: "CLOSED", labels: [], url: "u1", createdAt: "2026-12-01T00:00:00Z", closedAt: "2026-12-02T00:00:00Z" },
  { number: 2, title: "Paywall", state: "OPEN", labels: [], url: "u2", createdAt: "2026-12-01T00:00:00Z", closedAt: null },
  { number: 3, title: "Settings", state: "OPEN", labels: [], url: "u3", createdAt: "2026-12-01T00:00:00Z", closedAt: null },
];
const pr10 = { number: 10, title: "Paywall", body: "Closes #2", state: "MERGED", url: "p10", headRefOid: HEAD10, headRefName: "paywall",
  baseRefName: "release/1.2.0", mergedAt: "2026-12-03T00:00:00Z", isDraft: false, additions: 40, deletions: 2,
  statusCheckRollup: [{ conclusion: "SUCCESS", status: "COMPLETED" }] };
const pr11 = { number: 11, title: "Settings", body: "Part of #3", state: "OPEN", url: "p11", headRefOid: HEAD11, headRefName: "settings",
  baseRefName: "release/1.2.0", mergedAt: null, isDraft: false, additions: 80, deletions: 5,
  statusCheckRollup: [{ conclusion: "FAILURE", status: "COMPLETED" }, { conclusion: "SUCCESS", status: "COMPLETED" }] };
const reviews = {
  10: [],
  11: [{ id: 7, user: { login: "chatgpt-codex-connector[bot]" }, body: "P1.1 the toggle is not saved.\nVerdict: changes needed.", commit_id: HEAD11, html_url: "r11", submitted_at: "2026-12-03T00:00:00Z" }],
};
const comments = {
  10: [{ user: { login: "chatgpt-codex-connector[bot]" }, body: "Codex Review: Didn't find any major issues.\n\nReviewed commit: `1111111`", html_url: "c10", created_at: "2026-12-02T12:00:00Z" }],
  11: [],
};

const ghSource = (issueList) => `
const data = ${JSON.stringify({ issues: issueList, prs: [pr10, pr11], reviews, comments })};
const out = (v) => { console.log(JSON.stringify(v)); process.exit(0); };
const [a, b] = args;
if (a === "repo" && b === "view") out({ nameWithOwner: "owner/app", url: "https://github.com/owner/app" });
if (a === "issue" && b === "list") out(data.issues);
if (a === "pr" && b === "list") {
  const search = args[args.indexOf("--search") + 1];
  // Both searches find PR 10: the dashboard must list it once.
  out(search.startsWith("milestone:") ? [data.prs[0]] : data.prs);
}
if (a === "api") {
  if (/milestones/.test(b)) out([[{ title: "v1.2.0" }]]);
  let m = b.match(/pulls\\/(\\d+)\\/reviews\\/\\d+\\/comments$/);
  if (m) out([[]]);
  m = b.match(/pulls\\/(\\d+)\\/reviews$/);
  if (m) out([data.reviews[m[1]]]);
  m = b.match(/issues\\/(\\d+)\\/comments$/);
  if (m) out([data.comments[m[1]]]);
}
console.error("unexpected gh " + args.join(" ")); process.exit(99);
`;

const PILOT = `# Pilot v1.2.0 · Paywall

Candidate SHA: \`abc1234\`

## Workstreams
| L | Title | Issues (order) | State | PR |
|---|---|---|---|---|
| A | Paywall | #1, #2 | in progress | #10 |
| B | Settings | #3 | in Codex review | #11 |

## Waiting for the owner
(full queue in DECISIONS.md; here only what blocks a merge)

## Log
- 2026-12-02: secret internal note
`;

function setup(t, issueList = issues) {
  const dir = tempDir(t);
  const env = fakeGh(dir, ghSource(issueList));
  const repo = join(dir, "repo");
  spawnSync("git", ["init", "-q", repo]);
  mkdirSync(join(repo, "docs", "versions", "v1.2.0", "reports"), { recursive: true });
  writeFileSync(join(repo, "docs", "versions", "v1.2.0", "PILOT.md"), PILOT);
  return { dir, env, repo };
}
const dataOf = (html) => JSON.parse(html.match(/let DATA = (.*);\n/)[1]);
function build(t, issueList, extra = [], prepare = () => {}) {
  const { dir, env, repo } = setup(t, issueList);
  prepare(repo);
  const out = join(dir, "dash.html");
  const r = spawnSync(process.execPath, [script, "1.2.0", "--out", out, ...extra.map((a) => a.replace("{dir}", dir))], { cwd: repo, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(out, "utf8");
  return { html, dir, data: dataOf(html) };
}

test("writes the version's tickets, workstreams and stages into the page", (t) => {
  const { html, data } = build(t);
  assert.equal(data.version, "1.2.0");
  assert.equal(data.releaseBranch, "release/1.2.0");
  assert.equal(data.theme, "Paywall");
  assert.deepEqual(data.issues.map((i) => i.number), [1, 2, 3]);
  assert.deepEqual(data.workstreams.map((w) => [w.letter, w.phase]), [["A", 4], ["B", 2]]);
  assert.deepEqual(data.stages.map((s) => [s.id, s.state]), [["scope", "done"], ["build", "running"], ["review", "running"], ["tests", "todo"], ["beta", "todo"], ["release", "todo"]]);
  assert.equal(data.stages[data.current].id, "build");
  assert.equal(data.waiting, "", "a template placeholder is not a decision");
  assert.doesNotMatch(html, /\/\*__\w+__\*\//, "every placeholder of the template is filled");
  assert.doesNotMatch(html, /Part of #3/, "PR bodies are not published");
});

test("a page loads nothing from another site", (t) => {
  const { html } = build(t);
  assert.doesNotMatch(html, /<(?:script|link|img|iframe)[^>]+(?:src|href)=["']https?:/i);
  assert.doesNotMatch(html, /url\(["']?https?:/i);
});

test("an open issue closed by a merged PR into the release branch counts as delivered", (t) => {
  const { data } = build(t);
  const byNumber = Object.fromEntries(data.issues.map((i) => [i.number, i]));
  assert.equal(byNumber[2].state, "done");
  assert.equal(byNumber[2].inBranch, true);
  assert.equal(byNumber[2].pr.number, 10);
  assert.notEqual(byNumber[3].state, "done", "\"Part of #3\" does not close it");
});

test("reads the Codex verdict and the checks of each PR", (t) => {
  const { data } = build(t);
  const review = data.stages.find((s) => s.id === "review");
  assert.deepEqual([review.done, review.total], [1, 2], "a PR found by both searches is counted once");
  assert.deepEqual(review.steps.find((s) => /^#11 /.test(s.p.text || "")).note.slice(0, 2), ["ciRed", { n: 1 }]);
  assert.equal(data.health, "bad");
  assert.deepEqual(data.alerts.map((a) => a.k), ["prsRed", "prsToFix"]);
});

test("reads JUnit reports of the version folder", (t) => {
  const { data } = build(t, issues, [], (repo) => writeFileSync(join(repo, "docs/versions/v1.2.0/reports/e2e-ios-abc1234.xml"),
    '<testsuites><testsuite name="Paywall"><testcase name="buys" time="3.2"/><testcase name="restores"><failure message="no receipt &amp; no error">trace</failure></testcase></testsuite></testsuites>'));
  assert.deepEqual(data.tests.items.map((x) => [x.title, x.status, x.platform, x.area]), [["buys", "passed", "ios", "Paywall"], ["restores", "failed", "ios", "Paywall"]]);
  assert.equal(data.tests.items[1].message, "no receipt & no error");
  const link = new URL(data.tests.items[1].create);
  assert.equal(link.pathname, "/owner/app/issues/new");
  assert.equal(link.searchParams.get("milestone"), "v1.2.0");
  assert.equal(link.searchParams.get("labels"), "bug");
});

test("--share writes a page without internal notes or repository links", (t) => {
  const { dir } = build(t, issues, ["--share", "{dir}/share.html"]);
  const data = dataOf(readFileSync(join(dir, "share.html"), "utf8")), text = JSON.stringify(data);
  assert.equal(data.shared, true);
  assert.doesNotMatch(text, /secret internal note|github\.com|owner\/app/);
  assert.equal(data.issues.length, 3);
});

test("escapes markup so a title cannot close the inline script", (t) => {
  const { html, data } = build(t, [{ ...issues[0], title: "</script><b>x" }, ...issues.slice(1)]);
  assert.equal(html.includes("</script><b>x"), false);
  assert.equal(data.issues[0].title, "</script><b>x");
});

test("the project's settings name the page, choose its stages and inline its icon", (t) => {
  const { data } = build(t, issues, [], (repo) => {
    mkdirSync(join(repo, "docs/pilot"), { recursive: true });
    writeFileSync(join(repo, "icon.svg"), "<svg/>");
    writeFileSync(join(repo, "docs/pilot/dashboard.json"), JSON.stringify({ name: "My app", icon: "icon.svg", accent: "#0b7a75", stages: ["build", "tests", { id: "store", label: "App Store" }] }));
  });
  assert.equal(data.config.name, "My app");
  assert.match(data.config.icon, /^data:image\/svg\+xml;base64,/);
  assert.deepEqual(data.stages.map((s) => s.id), ["build", "tests", "store"]);
  assert.equal(readConfig('{"accent":"red;}","icon":"../x.png"}').accent, "", "only a hex colour is accepted");
  assert.deepEqual(readConfig("not json"), readConfig(""));
});

test("--serve answers on this machine only and follows the version folder", async (t) => {
  const { env, repo } = setup(t);
  const child = spawn(process.execPath, [script, "--serve", repo, "--port", "0"], { env });
  t.after(() => child.kill());
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  const base = await new Promise((ok, no) => {
    let out = "";
    child.stdout.on("data", (d) => { out += d; const m = out.match(/http:\/\/127\.0\.0\.1:\d+\//); if (m) ok(m[0]); });
    child.on("close", () => no(new Error(err || "server stopped")));
  });
  const get = async () => (await fetch(`${base}repo/data.json`)).json();
  assert.equal((await get()).theme, "Paywall");
  assert.equal((await fetch(`${base}repo/`)).status, 200);
  assert.equal((await fetch(`${base}repo/%2e%2e%2frepo.cache.json`)).status, 404, "nothing outside the pages is served");
  const { request } = await import("node:http");
  const foreign = await new Promise((ok) => request(`${base}repo/data.json`, { headers: { host: "evil.example" } }, (r) => { r.resume(); ok(r.statusCode); }).end());
  assert.equal(foreign, 403);
  writeFileSync(join(repo, "docs/versions/v1.2.0/PILOT.md"), PILOT.replace("· Paywall", "· New theme"));
  for (let i = 0; i < 50 && (await get()).theme !== "New theme"; i++) await new Promise((r) => setTimeout(r, 200));
  assert.equal((await get()).theme, "New theme");
});

// ── model.mjs ──
const base = (over) => buildModel({ version: "1.0.0", repo: { nameWithOwner: "o/r", url: "https://github.com/o/r" }, generatedAt: "2026-01-01T00:00:00Z", issues: [], prs: [], ...over });
const stage = (d, id) => d.stages.find((s) => s.id === id);

test("understands states written in English and French", () => {
  for (const [text, state] of [["passed", "done"], ["réussi", "done"], ["not done", "todo"], ["à faire", "todo"], ["", "todo"], ["échoué", "failed"], ["in review", "running"], ["en cours", "running"], ["bloqué", "blocked"], ["n/a", "skipped"]])
    assert.equal(stateOf(text), state, text);
});

test("a table cell may hold an escaped pipe", () => {
  assert.deepEqual(table("| A | B |\n|---|---|\n| x \\| y | z |"), [{ a: "x | y", b: "z" }]);
});

test("a JUnit result updates its case, and a result of another SHA is stale", () => {
  const cases = "| ID | Case | Platform |\n|---|---|---|\n| T-1 | Buy | iOS |\n| T-10 | Restore | iOS |\n| T-2 | Open | iOS |";
  const xml = (sha, body) => ({ file: `ios-${sha}.xml`, xml: `<testsuite name="s">${body}</testsuite>` });
  const list = collectTests({ cases, candidate: "bbbbbbb", reports: [xml("bbbbbbb", '<testcase name="T-10 restore"/>'), xml("aaaaaaa", '<testcase name="T-1 buy"/><testcase name="T-10 restore"><failure message="old"/></testcase>')] });
  assert.deepEqual(list.map((x) => [x.id, x.status]), [["T-1", "stale"], ["T-10", "passed"], ["T-2", "todo"]]);
});

test("reads failures, errors, skips and CDATA from JUnit", () => {
  const list = parseJUnit('<testsuite name="web"><testcase name="a > b"/><testcase name="c"><error><![CDATA[boom <x>]]></error></testcase><testcase name="d"><skipped/></testcase></testsuite>');
  assert.deepEqual(list.map((x) => [x.title, x.status, x.message]), [["a > b", "passed", ""], ["c", "failed", "boom <x>"], ["d", "skipped", ""]]);
});

test("a failed test asks for a ticket until a bug names it", () => {
  const tests = { results: "| ID | Case | State |\n|---|---|---|\n| T-1 | Buy | failed |" };
  const bug = { number: 9, title: "T-1: nothing happens", state: "OPEN", url: "https://github.com/o/r/issues/9", labels: [{ name: "bug" }, { name: "P1" }] };
  const before = base({ tests }), after = base({ tests, issues: [bug] });
  assert.equal(before.tests.toCreate, 1);
  assert.ok(before.tests.items[0].create);
  assert.equal(after.tests.toCreate, 0);
  assert.equal(after.tests.items[0].bug, 9);
  assert.deepEqual([after.bugs[0].severity, after.bugs[0].test], ["P1", "T-1"]);
});

test("fixing a bug found by the tests does not send the version back to review", () => {
  const work = { number: 1, title: "Buy", state: "CLOSED", closedAt: "2026-01-01", labels: [] }, bug = { number: 9, title: "Broken", state: "OPEN", labels: [{ name: "bug" }] };
  const pr = (number, state, closes) => ({ number, title: "x", state, closes, isDraft: false, checks: { total: 1, failed: 0, pending: 0 } });
  const d = base({ issues: [work, bug], prs: [pr(2, "MERGED", [1]), pr(3, "OPEN", [9])], tests: { results: "| ID | Case | State |\n|---|---|---|\n| T-1 | Buy | passed |" } });
  assert.equal(stage(d, "review").state, "done");
  assert.equal(stage(d, "tests").state, "running", "the open fix still has to land");
  assert.equal(d.stages[d.current].id, "tests");
});

test("a published release, not a draft, ends the pipeline", () => {
  const release = { url: "https://github.com/o/r/releases/tag/v1.0.0" };
  assert.equal(base({ release: { ...release, draft: true } }).released, false);
  const d = base({ release });
  assert.deepEqual([d.released, d.percent, d.health], [true, 100, "done"]);
});

test("the shared copy hides what the project asks to hide", () => {
  const d = base({ config: readConfig('{"share":{"hide":["bugs","activity"]}}'), issues: [{ number: 9, title: "Leak", state: "OPEN", labels: [{ name: "bug" }] }] });
  const s = toShared(d);
  assert.deepEqual(s.bugs, []);
  assert.doesNotMatch(JSON.stringify(s), /Leak/);
  assert.equal(d.bugs.length, 1, "the original is untouched");
});

test("the demo goes forward from scope to release", () => {
  const frames = demoFrames();
  assert.equal(frames.at(-1).released, true);
  for (let i = 1; i < frames.length; i++) assert.ok(frames[i].current >= frames[i - 1].current, `frame ${i} goes back`);
});

test("a finished build or finished notes do not announce a release", () => {
  const at = (rows) => base({ pilot: `# Pilot v1.0.0\n\n## Release\n| Step | State |\n|---|---|\n${rows}\n` }).released;
  assert.equal(at("| Release build | done |\n| Submission | to do |\n| Release | to do |"), false);
  assert.equal(at("| Release notes | done |"), false);
  for (const name of ["Release", "Production", "Release to the store", "Mise en ligne"]) assert.equal(at(`| ${name} | done |`), true, name);
});

test("a report of an older SHA does not replace a result on the candidate", () => {
  const head = "| ID | Case | State | SHA |\n|---|---|---|---|\n";
  const reports = [{ file: "ios-aaaaaaa.xml", xml: '<testsuite name="s"><testcase name="T-1 buys"/><testcase name="T-2 restores"/><testcase name="T-3 opens"/></testsuite>' }];
  const [one, two, three] = collectTests({ results: `${head}| T-1 | buys | failed | bbbbbbb |\n| T-2 | restores | running | |\n| T-3 | opens | to do | |`, reports, candidate: "bbbbbbb" });
  assert.deepEqual([one.status, two.status, three.status], ["failed", "running", "stale"]);
});

test("the shared copy leaves hidden titles out of the stages too", () => {
  const RAW = {
    issues: [{ number: 9, title: "Leak", state: "OPEN", labels: [{ name: "bug" }] }],
    prs: [{ number: 12, title: "Fix the Leak", state: "OPEN", closes: [9], checks: { failed: 0, pending: 0 }, codex: null }],
    tests: { results: "| ID | Case | State |\n|---|---|---|\n| T-1 | Secret flow | running |" },
  };
  const shared = (hide) => toShared(base({ ...RAW, config: readConfig(JSON.stringify({ share: { hide } })) }));
  const all = JSON.stringify(shared([]).stages);
  assert.match(all, /Secret flow/);
  assert.match(all, /Fix the Leak/);
  assert.doesNotMatch(JSON.stringify(shared(["tests"])), /Secret flow/);
  assert.doesNotMatch(JSON.stringify(shared(["bugs"])), /Leak/);
});

test("a version of bug fixes only goes through build and review", () => {
  const issues = [{ number: 9, title: "Crash", state: "CLOSED", labels: [{ name: "bug" }] }];
  const prs = [{ number: 12, title: "Fix", state: "MERGED", closes: [9], checks: { failed: 0, pending: 0 }, codex: null }];
  const d = base({ issues, prs, tests: { results: "| ID | Case | State |\n|---|---|---|\n| T-1 | opens | to do |\n| T-2 | buys | passed |" } });
  assert.deepEqual(["build", "review", "tests"].map((id) => stage(d, id).state), ["done", "done", "running"]);
});

test("a draft keeps the review open, the PR of the release branch does not", () => {
  const issues = [{ number: 1, title: "Paywall", state: "CLOSED", labels: [] }];
  const pr = (number, over) => ({ number, title: `PR ${number}`, state: "OPEN", isDraft: true, closes: [], checks: { failed: 0, pending: 0 }, codex: null, ...over });
  const review = (last) => stage(base({ releaseBranch: "release/1.0.0", issues, prs: [pr(10, { state: "MERGED", closes: [1] }), last] }), "review");
  assert.deepEqual([review(pr(11)).state, review(pr(11)).done, review(pr(11)).total], ["running", 1, 2]);
  const release = review(pr(12, { headRefName: "release/1.0.0" }));
  assert.equal(release.state, "done");
  assert.ok(release.steps.some((x) => x.p.text === "#12 PR 12"));
});

test("the shared copy leaves hidden workstream titles out", () => {
  const pilot = "## Workstreams\n| L | Title | Issues | State |\n|---|---|---|---|\n| A | Secret plan | #1 | blocked |\n";
  const d = (hide) => JSON.stringify(toShared(base({ pilot, issues: [{ number: 1, title: "One", state: "OPEN", labels: [] }], config: readConfig(JSON.stringify({ share: { hide } })) })));
  assert.match(d([]), /Secret plan/);
  assert.doesNotMatch(d(["workstreams"]), /Secret plan/);
});

test("a pass on one platform does not hide a failure on another", () => {
  const xml = (file, body = "/>") => ({ file, xml: `<testsuite name="s"><testcase name="T-1 buys"${body}</testsuite>` });
  const bad = '><failure message="no receipt"/></testcase>';
  const run = (platform, ...reports) => collectTests({ cases: `| ID | Case | Platform |\n|---|---|---|\n| T-1 | buys | ${platform} |`, reports, candidate: "bbbbbbb" });
  for (const platform of ["iOS, Android", ""]) {
    const [t, ...more] = run(platform, xml("android-bbbbbbb.xml", bad), xml("ios-bbbbbbb.xml"));
    assert.deepEqual([t.status, more.length], ["failed", 0]);
    assert.match(t.message, /android: no receipt/i);
  }
  // A later report of the same platform replaces the older one, and a platform left on an older build is not a pass.
  assert.equal(run("iOS, Android", xml("android-aaaaaaa.xml", bad), xml("android-bbbbbbb.xml"), xml("ios-bbbbbbb.xml"))[0].status, "passed");
  assert.equal(run("iOS, Android", xml("android-aaaaaaa.xml"), xml("ios-bbbbbbb.xml"))[0].status, "stale");
});

test("a case for several platforms waits for each of them", () => {
  const cases = "| ID | Case | Platform |\n|---|---|---|\n| T-1 | buys | iOS, Android |";
  const ios = { file: "ios-bbbbbbb.xml", xml: '<testsuite name="s"><testcase name="T-1 buys"/></testsuite>' };
  const run = (more) => collectTests({ cases, reports: [ios], candidate: "bbbbbbb", ...more })[0];
  assert.deepEqual([run().status, run().platform], ["todo", "Android"]);
  assert.equal(run({ reports: [ios, { ...ios, file: "android-bbbbbbb.xml" }] }).status, "passed");
  assert.equal(run({ reports: [{ ...ios, file: "e2e-bbbbbbb.xml" }] }).status, "passed", "a report that names no platform covers the case");
  assert.equal(run({ results: "| ID | State | SHA |\n|---|---|---|\n| T-1 | passed | bbbbbbb |" }).status, "passed", "signed off in TESTS.md");
});
