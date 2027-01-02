// security-gate.mjs, second half: what it concludes, and what it leaves behind.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseRisks } from "../plugins/pilot/skills/setup/scripts/security-gate.mjs";
import { project, FAKE, day, lock, mobile, site } from "./gate-helpers.mjs";

test("a blocking finding blocks; recorded results count for the same code only", (t) => {
  const p = project(t, mobile);
  p.readAll(p.sha);
  assert.equal(p.run(p.sha).code, 0);
  const rec = (...a) => p.gate(["record", ...a, "--sha", p.sha, "--stage", "candidate"]);
  assert.equal(rec("mobile-storage", "pass").code, 2, "no evidence");
  assert.equal(rec("nothing", "pass", "--evidence", "x").code, 2);
  assert.equal(rec("mobile-storage", "finding", "--severity", "huge", "--at", "a", "--evidence", "x", "--fix", "y").code, 2);
  assert.equal(rec("mobile-storage", "finding", "--severity", "blocking", "--at", "src/session.ts:1", "--evidence", `token kept in AsyncStorage, for example ${FAKE}`, "--fix", "SecureStore").code, 0);
  const r = p.run(p.sha);
  assert.equal(r.code, 1);
  assert.equal(r.marker.verdict, "blocked");
  assert.match(r.report, /mobile-storage-[0-9a-f]{8} · blocking · src\/session\.ts:1/);
  assert.ok(!r.report.includes(FAKE));
  assert.match(rec("mobile-storage", "pass", "--evidence", "x").err, /has findings/);
  rec("mobile-storage", "clear", "--evidence", "the value is a theme, not a token");
  rec("mobile-storage", "pass", "--evidence", "read src/session.ts");
  const after = p.run(p.sha);
  assert.equal(after.code, 0);
  assert.match(after.report, /Withdrawn findings[\s\S]*the value is a theme/);
  assert.equal(p.run(p.commit({ "src/new.ts": "1" })).code, 3, "new code, everything to read again");
});

test("a scanner that ran cannot be overruled by hand", (t) => {
  const p = project(t, { ...site, "a.js": FAKE });
  assert.equal(p.gate(["record", "secrets", "pass", "--evidence", "https://example.com/run/1", "--sha", p.sha, "--stage", "candidate"]).code, 0);
  assert.equal(p.run(p.sha).code, 1);
  assert.match(p.gate(["record", "secrets", "pass", "--evidence", "looked at it", "--sha", p.sha, "--stage", "candidate"]).err, /needs the link/);
  for (const scan of ["secrets", "dependencies"]) assert.match(p.gate(["record", scan, "not-applicable", "--evidence", "not installed here, https://example.com", "--sha", p.sha, "--stage", "candidate"]).err, /always applies/);
  const blind = project(t, site, { tools: ["osv-scanner"] });
  blind.gate(["record", "secrets", "finding", "--severity", "low", "--at", "a", "--evidence", "x", "--fix", "y", "--sha", blind.sha, "--stage", "candidate"]);
  assert.match(blind.run(blind.sha).report, /secrets · not verified/);
});

test("a recorded finding stays when another run no longer asks for the reading", (t) => {
  const p = project(t, site);
  const withPackage = p.commit({ "package.json": { dependencies: { left: "1" } }, "package-lock.json": lock({ left: "1.0.0" }) });
  const later = p.commit({ "about.html": "<h1>About</h1>" });
  const at = ["--sha", later, "--stage", "candidate"];
  const old = ["--base", p.sha], recent = ["--base", withPackage];
  p.readAll(later);
  assert.equal(p.run(later).code, 0);
  assert.equal(p.gate(["record", "new-packages", "finding", "--severity", "high", "--at", "package.json", "--evidence", "not the official package", "--fix", "remove it", ...at]).code, 0);
  assert.equal(p.run(later).code, 1);
  const r = p.run(later, recent);
  assert.equal(r.code, 1, "no package is new since this base, and the finding is still there");
  assert.match(r.report, /none added since the base; 1 found by reading/);
  assert.equal(p.gate(["record", "new-packages", "clear", "--evidence", "it is the official one", ...at, ...recent]).code, 0);
  assert.equal(p.run(later, recent).code, 0);
  // A reading against a recent base does not stand for an older one, where more is new.
  assert.equal(p.gate(["record", "new-packages", "pass", "--evidence", "nothing new", ...at, ...recent]).code, 0);
  const wider = p.run(later, old);
  assert.match(wider.report, /new-packages · not verified · read against [0-9a-f]{7}, not this base/);
});

test("a finding recorded under a project type given by hand stays, and can be withdrawn, without it", (t) => {
  const p = project(t, site);
  const at = ["--sha", p.sha, "--stage", "candidate"];
  assert.equal(p.gate(["record", "mobile-storage", "finding", "--severity", "high", "--at", "a", "--evidence", "token in clear", "--fix", "b", ...at, "--types", "mobile"]).code, 0);
  assert.equal(p.run(p.sha).code, 1);
  assert.equal(p.gate(["record", "mobile-storage", "clear", "--evidence", "no such token", ...at]).code, 0);
  assert.notEqual(p.run(p.sha).code, 1);
});

const table = (...rows) => `# Threat model\n\n## Accepted risks\n<!-- note -->\n| Finding | Why it is acceptable | Limit | Applies to | Expires | Owner's words (date) |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n\n## Out of scope\n`;

test("exceptions: valid, expired, another commit, incomplete, brought by the pull request", (t) => {
  const env = { VULNS: JSON.stringify({ hot: ["GHSA-hot", "8.1"] }) };
  const files = { ...site, "package.json": { version: "2.0.0", dependencies: { hot: "1" } }, "package-lock.json": lock({ hot: "1" }) };
  const first = project(t, files);
  const id = first.run(first.sha, [], env).report.match(/GHSA-hot-[0-9a-f]{6}/)[0];
  const row = (over = {}) => Object.values({ id, why: "not reachable", limit: "until 2.1", scope: "v2.0.0", expires: day(5), words: "yes, accept it", ...over });
  const page = (...rows) => project(t, { ...files, "docs/SECURITY.md": table(...rows) });
  const verdict = (...rows) => { const p = page(...rows); return p.run(p.sha, [], env); };

  const fine = page(row());
  fine.readAll(fine.sha, undefined, env);
  const good = fine.run(fine.sha, [], env);
  assert.equal(good.code, 0, good.out);
  assert.equal(good.marker.verdict, "pass_with_accepted_risks");
  assert.deepEqual(good.marker.accepted_risks, [{ id, severity: "high", applies_to: "2.0.0", expires: day(5) }]);
  assert.match(good.report, /"yes, accept it"/);
  // Each row alone would be refused: together they must not count either.
  const refused = verdict(...[{ expires: day(-1) }, { scope: "v1.9.0" }, { scope: "b".repeat(40) }, { words: "" }, { why: "" }, { expires: "…" }, { expires: "2999-02-31" }, { id: "GHSA-hot-000000" }].map(row));
  assert.equal(refused.marker.verdict, "blocked");
  assert.deepEqual(refused.marker.accepted_risks, []);
  assert.match(refused.report, /Exceptions that do not count[\s\S]*: expired since[\s\S]*no owner's words/);

  // On a pull request, the page is read from the base.
  const p = project(t, site);
  const head = p.commit({ ...files, "docs/SECURITY.md": table(row()) });
  assert.equal(p.run(head, ["--stage", "pr", "--base", p.sha], env).marker.verdict, "blocked");
  assert.match(p.gate(["run", "--sha", head, "--stage", "pr", "--base", p.sha, "--risks-at", head], env).err, /read at --base only/);

  // Accepted after the candidate was built: the candidate keeps its commit.
  const q = project(t, files);
  q.readAll(q.sha, undefined, env);
  const later = q.commit({ "docs/SECURITY.md": table(row({ scope: q.sha })) });
  q.git("checkout", "-q", "--detach", q.sha);
  assert.equal(q.run(q.sha, [], env).code, 1);
  assert.equal(q.run(q.sha, ["--risks-at", later], env).code, 0);
});

test("the same files after a key was added and removed are not the same history", (t) => {
  const p = project(t, site), status = (sha) => p.gate(["status", "--sha", sha]);
  p.git("checkout", "-qb", "work");
  const checked = p.commit({ "about.html": "<h1>About</h1>" });
  p.readAll(checked);
  assert.equal(p.run(checked).code, 0);
  // The same files in one commit on main, as a squash merge leaves them: nothing new to read.
  p.git("checkout", "-q", "main"); p.git("merge", "-q", "--squash", "work"); p.git("commit", "-qm", "squash");
  assert.equal(status(p.git("rev-parse", "HEAD")).code, 0);
  p.git("checkout", "-q", "work");
  p.commit({ "key.txt": FAKE });
  const after = p.commit({ "key.txt": null });
  assert.equal(status(after).code, 1);
  assert.equal(p.run(after).code, 1);
  assert.equal(status(after).code, 1);
});

test("a scan recorded by hand covers its own history only", (t) => {
  const p = project(t, site, { tools: ["osv-scanner"] });
  p.readAll(p.sha);
  assert.equal(p.run(p.sha).code, 0);
  p.commit({ "key.txt": FAKE });
  const after = p.commit({ "key.txt": null });
  assert.match(p.run(after).report, /secrets · not verified · .*did not cover the commits since/);
});

test("risks lists what expired, and the older table without an expiry", (t) => {
  const p = project(t, { "docs/SECURITY.md": table(["a-1", "w", "l", "v1.0.0", day(3), "ok"], ["a-2", "w", "l", "v1.0.0", day(-3), "ok"]) });
  const r = p.gate(["risks"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /✓ a-1[\s\S]*✗ a-2 .* expired/);
  const old = parseRisks("## Accepted risks\n| Risk | Why it is acceptable | Limit | Owner's OK (date) |\n|---|---|---|---|\n| No rate limit | small | 100 users | ok (2026-01-01) |\n");
  assert.equal(old[0].state, "incomplete");
  assert.deepEqual(parseRisks("## Accepted risks\n| a | b |\n|---|---|\n"), []);
  const row = (id) => `| ${id} | w | l | v1.0.0 | ${day(3)} | ok |\n`;
  const rows = (between) => parseRisks(`## Accepted risks\n<!-- how -->\n| Finding | Why | Limit | Applies to | Expires | Owner |\n|---|---|---|---|---|---|\n${row("a-1")}${between}${row("a-2")}`).map((r) => r.id);
  assert.deepEqual(rows("<!-- note -->\n").length, 2);
  assert.deepEqual(rows("<!-- never closed\n"), ["a-1"], "a hidden row does not count");
});

test("the marker has the documented fields, and the report sits next to it", (t) => {
  const p = project(t, { ...mobile, "docs/versions/README.md": "x" });
  const r = p.run(p.sha, ["--base", p.sha]);
  assert.deepEqual(Object.keys(r.marker), ["schema", "kind", "stage", "version", "sha", "base_sha", "project_types", "verdict", "counts", "accepted_risks", "report", "checked_at"]);
  assert.deepEqual(Object.keys(r.marker.counts), ["blocking", "high", "medium", "low", "not_verified"]);
  assert.equal(r.marker.schema, 1);
  assert.equal(r.marker.kind, "pilot-security-gate");
  assert.equal(r.marker.version, "1.2.3", "app.json, which the build reads, wins over package.json");
  assert.equal(r.marker.base_sha, p.sha);
  assert.equal(r.marker.report, `docs/versions/v1.2.3/security/SECURITY-GATE-candidate-${p.sha.slice(0, 7)}.md`);
  assert.ok(existsSync(join(p.dir, r.marker.report)));
  assert.deepEqual(JSON.parse(readFileSync(join(p.dir, r.marker.report.replace(/md$/, "json")), "utf8")), r.marker);
  assert.match(r.out, /versions disagree/);
  const pr = p.run(p.commit({ "src/a.ts": "1" }), ["--stage", "pr", "--base", p.sha]);
  assert.equal(pr.marker.report, null, "a pull request writes nothing in the repository");
  assert.equal(p.git("status", "--porcelain"), "");
});

test("in a public repository, the committed files hold no detail", (t) => {
  const p = project(t, { ...site, "a.js": FAKE });
  p.gate(["run", "--sha", p.sha, "--stage", "candidate"]);
  const dir = join(p.dir, "docs/security/gates");
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /a\.js|github-pat|secret-/);
  assert.match(readFileSync(join(p.dir, ".git/pilot-security-gate", readdirSync(dir).find((f) => f.endsWith(".md"))), "utf8"), /a\.js:1/);
});

test("status: the same code is still checked after a tracking commit, not after a change", (t) => {
  const p = project(t, { ...mobile, "docs/versions/README.md": "x" });
  assert.equal(p.gate(["status", "--sha", p.sha]).code, 1);
  p.run(p.sha);
  assert.equal(p.gate(["status", "--sha", p.sha]).code, 3);
  p.readAll(p.sha);
  p.run(p.sha);
  const kept = p.commit({ "docs/versions/v1.2.3/PILOT.md": "Candidate SHA: —\n" });
  rmSync(join(p.dir, ".git/pilot-security-gate"), { recursive: true }); // another computer has the committed marker only
  const r = p.gate(["status", "--sha", kept]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /same code/);
  assert.equal(p.gate(["status", "--sha", kept, "--stage", "production"]).code, 1);
  const hidden = p.commit({ "docs/versions/v1.2.3/run.js": "code is code, wherever it is" });
  assert.equal(p.gate(["status", "--sha", hidden]).code, 1);
  assert.equal(p.gate(["status", "--sha", p.commit({ "app.json": { expo: { version: "1.2.4" } } })]).code, 1);
});
