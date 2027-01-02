// security-gate.mjs, first half: what it looks at. It must never check another commit, call
// "passed" what nobody looked at, or show a secret.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync, chmodSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { mask, sqlHints, suspectVariables } from "../plugins/pilot/skills/setup/scripts/security-gate.mjs";
import { script, project, FAKE, lock, mobile, site } from "./gate-helpers.mjs";

test("finds the type of a project, several at once in a monorepo", (t) => {
  const cases = [
    ["mobile", mobile, ["mobile"]],
    ["web with an API route", { "package.json": { dependencies: { next: "1" } }, "app/api/pay/route.ts": "export const POST = 1" }, ["web"]],
    ["static site", site, ["web"]],
    ["static site in docs/", { "docs/index.html": "x" }, ["web"]],
    ["supabase", { "supabase/migrations/1.sql": "create table notes (id int);" }, ["backend"]],
    ["AI, by package", { "package.json": { dependencies: { openai: "1" } } }, ["ai"]],
    ["AI, by address", { "lib/a.py": "url = 'https://api.anthropic.com/v1/messages'" }, ["ai"]],
    ["Nuxt, whose app.config.ts is not Expo's", { "package.json": { dependencies: { nuxt: "4" } }, "app.config.ts": "export default defineAppConfig({})" }, ["web"]],
    ["monorepo", { "apps/phone/app.json": { expo: {} }, "apps/site/package.json": { dependencies: { astro: "1" } }, "supabase/functions/chat/index.ts": "import OpenAI from \"npm:openai\"" }, ["mobile", "web", "backend", "ai"]],
    ["nothing known", { "main.c": "int main(){}" }, []],
    ["pilot's own scripts and docs", { "scripts/pilot/x.mjs": "api.openai.com", "docs/pilot/a.html": "x" }, []],
  ];
  for (const [what, files, types] of cases) { const p = project(t, files); assert.deepEqual(p.run(p.sha).marker.project_types, types, what); }
});

test("an unknown project is not a pass, and --types says what it is", (t) => {
  const p = project(t, { "main.c": "int main(){}" });
  p.readAll(p.sha);
  assert.equal(p.run(p.sha).code, 0, "once a person said what was read");
  const q = project(t, { "main.c": "int main(){}" });
  const r = q.run(q.sha);
  assert.equal(r.code, 3);
  assert.match(r.report, /project-type · not verified/);
  assert.match(q.run(q.sha, ["--types", "backend"]).report, /server-access · not verified/);
});

test("a static site gets the light check", (t) => {
  const p = project(t, site);
  const r = p.run(p.sha);
  assert.match(r.report, /static, light check/);
  assert.doesNotMatch(r.report, /server-access|web-forms/);
  p.readAll(p.sha);
  assert.equal(p.run(p.sha).marker.verdict, "pass");
  // A name outside the host's configuration, or in a comment, proves nothing.
  const names = "Content-Security-Policy Strict-Transport-Security X-Frame-Options X-Content-Type-Options Referrer-Policy";
  const none = project(t, { "index.html": "x", "tests/a.js": `// ${names}` });
  assert.match(none.run(none.sha).report, /web-headers · not verified · no hosting configuration/);
  none.readAll(none.sha); // what the run leaves open can be recorded, here from the host's dashboard
  assert.match(none.run(none.sha).report, /web-headers · done · passed/);
  const comment = project(t, { "index.html": "x", "netlify.toml": `# ${names}\n` });
  assert.match(comment.run(comment.sha).report, /web-headers-missing/);
  const form = project(t, { ...site, "contact.html": "<form method=post>" });
  assert.match(form.run(form.sha).report, /web-forms · not verified/);
});

test("refuses another commit, a modified copy, a short SHA and an unknown stage", (t) => {
  const p = project(t, site);
  const next = p.commit({ "index.html": "2" });
  const refusals = [
    [["run", "--sha", p.sha, "--stage", "candidate"], /this checkout is at/],
    [["run", "--sha", next.slice(0, 7), "--stage", "candidate"], /40-character/],
    [["run", "--sha", "a".repeat(40), "--stage", "candidate"], /not in this clone/],
    [["run", "--sha", next, "--stage", "beta"], /--stage must be/],
    [["run", "--sha", next, "--stage", "pr"], /needs --base/],
    [["run", "--sha", next, "--stage", "candidate", "--out", "../x"], /folder of this repository/],
  ];
  for (const [args, message] of refusals) { const r = p.gate(args); assert.equal(r.code, 2, args.join(" ")); assert.match(r.err, message); }
  for (const change of [{ "index.html": "3" }, { "index.html": "2", "new.js": "x" }]) {
    p.write(change);
    const r = p.gate(["run", "--sha", next, "--stage", "candidate"]);
    assert.equal(r.code, 2);
    assert.match(r.err, /changes that are not in/);
  }
});

test("works from main, on a detached checkout and in a worktree", (t) => {
  const p = project(t, site);
  assert.equal(p.run(p.sha).code, 3);
  p.git("checkout", "-q", "--detach", p.sha);
  assert.equal(p.run(p.sha).code, 3);
  const other = join(p.dir, "..", "other");
  p.git("worktree", "add", "-q", "--detach", other, p.sha);
  const r = spawnSync(process.execPath, [script, "run", "--sha", p.sha, "--stage", "candidate"], { cwd: other, encoding: "utf8" });
  assert.equal(r.status, 3, r.stderr);
});

test("refuses a commit that is not the candidate written in PILOT.md", (t) => {
  const p = project(t, mobile);
  const next = p.commit({ "src/a.ts": "1" });
  const note = (sha) => p.write({ "docs/versions/v1.2.3/PILOT.md": `Goal\nCandidate SHA: \`${sha}\`\n` });
  note(p.sha);
  assert.match(p.gate(["run", "--sha", next, "--stage", "candidate"]).err, /the candidate of v1\.2\.3 in PILOT\.md is/);
  note(next.slice(0, 9));
  assert.equal(p.run(next).code, 3, "and PILOT.md itself, not committed, does not make the copy dirty");
});

test("a secret is found in the change, and its value is shown nowhere", (t) => {
  const p = project(t, site);
  p.commit({ "tests/a.test.js": `const k = "${FAKE}"` });
  const head = p.commit({ "tests/a.test.js": "const k = process.env.K" });
  for (const args of [["--stage", "pr", "--base", p.sha], []]) {
    const r = p.run(head, args);
    assert.equal(r.code, 1);
    assert.equal(r.marker.verdict, "blocked");
    assert.equal(r.marker.counts.blocking, 1, "removed in a later commit, it is still in the history");
    assert.match(r.report, /secret-[0-9a-f]{8} · blocking · tests\/a\.test\.js:1/);
    for (const f of readdirSync(p.dir, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && /security-gate|gates/.test(x.parentPath))) assert.ok(!readFileSync(join(f.parentPath, f.name), "utf8").includes(FAKE), f.name);
    assert.ok(!(r.out + r.err).includes(FAKE));
  }
});

test("a secret typed while resolving a merge is found too", (t) => {
  const p = project(t, { ...site, "a.js": "0" });
  p.git("checkout", "-qb", "feature");
  p.commit({ "a.js": "1" });
  p.git("checkout", "-q", "main");
  const base = p.commit({ "a.js": "2" });
  p.git("checkout", "-q", "feature");
  try { p.git("merge", "main"); } catch { /* the conflict is the point */ }
  const head = p.commit({ "a.js": FAKE });
  assert.equal(p.run(head, ["--stage", "pr", "--base", base]).marker.counts.blocking, 1);
});

test("a pull request cannot add its own scanner exception", (t) => {
  const p = project(t, site);
  const head = p.commit({ "a.js": FAKE, ".gitleaks.toml": "a.js" });
  const r = p.run(head, ["--stage", "pr", "--base", p.sha]);
  assert.equal(r.marker.counts.blocking, 1);
  assert.match(r.report, /guardrails · not verified/);
});

test("a missing or failing scanner is never a pass", (t) => {
  const p = project(t, { ...site, "package.json": { dependencies: { a: "1" } }, "package-lock.json": lock({ a: "1" }) }, { tools: [] });
  p.readAll(p.sha);
  p.gate(["record", "secrets", "clear", "--evidence", "x", "--sha", p.sha, "--stage", "candidate"]);
  p.gate(["record", "dependencies", "clear", "--evidence", "x", "--sha", p.sha, "--stage", "candidate"]);
  const r = p.run(p.sha);
  assert.equal(r.code, 3);
  assert.equal(r.marker.verdict, "needs_review");
  assert.equal(r.marker.counts.not_verified, 2);
  assert.match(r.report, /secrets · not verified · gitleaks is not installed/);
  assert.match(r.report, /dependencies · not verified · osv-scanner is not installed/);
  // gitleaks exits with 0 and an empty list when git fails.
  const broken = join(p.dir, "..", "bin", "broken");
  for (const [source, id] of [["console.log('[]'); console.error('ERR [git] fatal: bad revision')", "gitleaks"], ["process.exit(127)", "osv"], ["console.log('{\"results\":[]}'); process.exit(1)", "osv"]]) {
    writeFileSync(broken, `#!/usr/bin/env node\n${source}`);
    chmodSync(broken, 0o755);
    assert.match(p.run(p.sha, [`--${id}`, broken]).report, new RegExp(`not verified · ${id}.* did not finish`));
  }
});

test("flawed packages: severity, what the change adds, development tools", (t) => {
  const env = { VULNS: JSON.stringify({ old: ["GHSA-old", "9.8"], hot: ["GHSA-hot", "8.1"], mild: ["GHSA-mild", "5.0"], odd: ["GHSA-odd", ""], evil: ["MAL-1", ""], tool: ["GHSA-tool", "9.0"] }) };
  const at = (deps) => ({ "package.json": { dependencies: Object.fromEntries(Object.keys(deps).map((d) => [d, "1"])) }, "package-lock.json": lock(deps) });
  const p = project(t, { ...site, ...at({ old: "1", tool: { version: "1", dev: true } }) });
  const gate = (deps) => { const head = p.commit(at(deps)); return p.run(head, ["--stage", "pr", "--base", p.sha], env); };
  const tool = { version: "1", dev: true };
  assert.equal(gate({ old: "1", tool, fine: "1" }).marker.counts.high, 0, "known before the change");
  const r = gate({ old: "1", tool, hot: "1", mild: "1", odd: "1", evil: "1" });
  assert.deepEqual([r.marker.counts.blocking, r.marker.counts.high, r.marker.counts.medium], [1, 2, 1]);
  assert.match(r.report, /GHSA-hot-[0-9a-f]{6} · high · package-lock\.json/);
  assert.equal(r.code, 1);
  assert.equal(gate({ old: "1", tool: "1" }).marker.counts.high, 1, "a development tool that now ships");
  const whole = p.run(p.git("rev-parse", "HEAD"), [], env);
  assert.equal(whole.marker.counts.high, 2, "the candidate is scanned whole");
});

test("on a pull request, only the checks that the change concerns", (t) => {
  const p = project(t, { ...mobile, "supabase/migrations/1.sql": "create table a (id int);", "src/pay.ts": "Purchases.configure()", "src/view.ts": "x" });
  const at = (files) => p.run(p.commit(files), ["--stage", "pr", "--base", p.sha]).report;
  const style = at({ "src/view.ts": "y" });
  assert.match(style, /change · not verified/);
  assert.match(style, /Outside this change, so not read: .*mobile-purchases/);
  assert.doesNotMatch(style, /mobile-purchases · not verified/);
  assert.match(at({ "src/pay.ts": "unlock()" }), /mobile-purchases · not verified/, "a protection that was removed");
  assert.match(at({ "supabase/migrations/2.sql": "alter table a add b int;" }), /database-access · not verified/);
});

test(".env files: tracked values, examples and .gitignore", (t) => {
  const p = project(t, { ...site, ".gitignore": "", ".env": "DB_PASSWORD=hunter2hunter2\n", ".env.example": "DB_PASSWORD=\nAPI_KEY=your-key\nPORT=3000\n" });
  const r = p.run(p.sha);
  assert.match(r.report, /env-[0-9a-f]{6} · high · \.env · .*DB_PASSWORD has a value \(not shown\)/);
  assert.match(r.report, /env-not-ignored · medium/);
  assert.ok(!r.report.includes("hunter2"));
  assert.doesNotMatch(r.report, /high · \.env\.example/);
  const head = p.commit({ "index.html": "2" });
  assert.equal(p.run(head, ["--stage", "pr", "--base", p.sha]).marker.counts.high, 0, "an old problem does not block new work");
  assert.deepEqual(suspectVariables("A_SECRET=abc123def\nNEXT_PUBLIC_KEY=abc\nURL=http://localhost:3000\nNAME=acme\nexport B_TOKEN='zzz9'\n", true), ["A_SECRET", "B_TOKEN"]);
});

test("SQL that deserves a look first", () => {
  const h = sqlHints([["1.sql", `create table public.a (id int); create table if not exists "b" (id int); create table private.c (id int);
    -- alter table b enable row level security;
    alter table a enable row level security;
    create policy "write" on a for insert with check (true); create policy r on a for select using (true);
    create function f() returns int language sql security definer as $$ select 1 $$;
    create function g() returns int language sql security definer set search_path = '' as $$ select 1; $$;
    create function k() returns int language sql as $$ select 1 $$ security definer;
    create view v as select 1; create view w with (security_invoker = on) as select 1;`]]);
  assert.deepEqual(h, { tables: ["b"], functions: ["f", "k"], views: ["v"], policies: ["write"] });
});

test("evidence typed by hand is masked, and ordinary text is not", () => {
  const letters = "abcdefghijKLMNOPQRSTuvwxyzABCDEFGHIJ"; // a valid key may hold no digit
  for (const prefix of ["ghp", "ghr", "github_pat", "npm", "sk_live", "re"]) assert.ok(!mask(`x ${prefix}_${letters} y`).includes(letters), prefix);
  for (const s of [FAKE, "sk-proj-abcdefgh12345678", "postgres://u:p4ssw0rd@host/db", "password: hunter2hunter2", "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc"]) assert.match(mask(`x ${s} y`), /\[masked\]/, s);
  for (const s of ["read src/auth/session.ts:12, no secret: nothing sent", `commit ${"a1".repeat(20)}`, "release 2026-12-30, GHSA-35jh-r3h4-6jhm", "git grep -n SECRET: 0 lines", "npm_config_registry is not set"]) assert.equal(mask(s), s);
});
