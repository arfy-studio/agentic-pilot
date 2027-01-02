// security-gate-config.mjs: what is read in workflows, package managers, MCP servers and
// GitHub's settings. Each rule has a case that must be found and one that must not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { coversTag, hiddenCharacters, installScripts, looseServers, looseTools, policyFlaws, repoOf, workflowFlaws } from "../plugins/pilot/skills/setup/scripts/security-gate-config.mjs";
import { project, lock, site } from "./gate-helpers.mjs";

const SHA40 = "a".repeat(40);
const rules = (text, options) => workflowFlaws(text, options).map((f) => `${f.rule}:${f.severity}`);
const workflow = (steps, { on = "pull_request", permissions = "permissions:\n  contents: read\n" } = {}) => `on: ${on}\n${permissions}jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n${steps}`;
const SAFE = workflow(`      - uses: actions/checkout@${SHA40} # v5\n        with:\n          persist-credentials: false\n      - run: npm ci && npx eslint .\n`);

test("a safe workflow has no flaw", () => assert.deepEqual(rules(SAFE), []));

test("actions: a full SHA, a digest, a local path or the lockfile", () => {
  const use = (name, o) => rules(workflow(`      - uses: ${name}\n`), o);
  assert.deepEqual(use("acme/build@v2"), ["action-not-pinned:medium"]);
  assert.deepEqual(use("acme/build@abc1234"), ["action-not-pinned:medium"]);
  assert.deepEqual(use("actions/cache@v4"), ["action-not-pinned:low"]);
  assert.deepEqual(use("docker://alpine:3"), ["action-not-pinned:medium"]);
  for (const ok of ["./.github/actions/x", `acme/build@${SHA40}`, `docker://alpine@sha256:${"b".repeat(64)}`, `"acme/build@${SHA40}"`]) assert.deepEqual(use(ok), [], ok);
  assert.deepEqual(use("acme/build@v2", { locked: true }), []);
  assert.deepEqual(use("acme/ci/.github/workflows/build.yml@v2", { locked: true }), ["action-not-pinned:medium"], "the lockfile does not cover reusable workflows");
  assert.deepEqual(rules(workflow("      # - uses: acme/build@v2\n")), []);
});

test("a pull request that removes the lockfile of the actions, or a package, answers for what it covered", (t) => {
  const lockfile = ".github/workflows/actions.lock", ci = workflow("      - uses: acme/build@v2\n      - run: npx -y eslint .\n");
  const p = project(t, { ...site, "package.json": { devDependencies: { eslint: "1" } }, "package-lock.json": lock({ eslint: "1.0.0" }), [lockfile]: "x", ".github/workflows/ci.yml": ci });
  const pr = (at) => p.run(at, ["--stage", "pr", "--base", p.sha]).report;
  assert.doesNotMatch(pr(p.commit({ ".github/workflows/ci.yml": `${ci}      - run: npm test\n` })), /action-not-pinned|tool-without-version/);
  // The workflow itself is not touched by these two.
  assert.match(pr(p.commit({ ".github/workflows/ci.yml": ci, [lockfile]: null })), /action-not-pinned-[0-9a-f]{6} · medium · \.github\/workflows\/ci\.yml/);
  assert.match(pr(p.commit({ [lockfile]: "x", "package.json": {}, "package-lock.json": lock({}) })), /tool-without-version/);
});

test("a pull request that removes a lockfile answers for the manifests it covered", (t) => {
  const manifest = { dependencies: { left: "1" } };
  const p = project(t, { ...site, "package.json": manifest, "package-lock.json": lock({ left: "1.0.0" }), "old/package.json": manifest, "old/package-lock.json": lock({ left: "1.0.0" }) });
  const report = (base, at) => p.run(at, ["--stage", "pr", "--base", base]).report;
  const covered = p.commit({ "old/package-lock.json": null });
  assert.doesNotMatch(report(p.sha, covered), /lockfile-[0-9a-f]{6}/, "the one above still covers it");
  const bare = p.commit({ "package-lock.json": null });
  for (const f of ["package\\.json", "old\\/package\\.json"]) assert.match(report(covered, bare), new RegExp(`lockfile-[0-9a-f]{6} · medium · ${f}`));
  assert.doesNotMatch(report(bare, p.commit({ "about.html": "<h1>About</h1>" })), /lockfile-[0-9a-f]{6}/, "an old problem is not this change's doing");
});

test("what the base fixed after the branch left is not this change's doing", (t) => {
  const ci = workflow("      - uses: acme/build@v2\n");
  const p = project(t, { ...site, "package.json": { dependencies: { hot: "1", gone: "1" } }, "package-lock.json": lock({ hot: "1.0.0", gone: "1.0.0" }), ".github/workflows/ci.yml": ci });
  p.git("checkout", "-qb", "work");
  const mine = p.commit({ "about.html": "<h1>About</h1>" });
  p.git("checkout", "-q", "main");
  const base = p.commit({ "package.json": { dependencies: { hot: "2" } }, "package-lock.json": lock({ hot: "2.0.0" }), ".github/workflows/ci.yml": SAFE });
  p.git("checkout", "-q", "work");
  // The base removed the package that has a flaw; the branch still has it, as before.
  const env = { VULNS: JSON.stringify({ gone: ["GHSA-gone", "9.0"] }) };
  const r = p.run(mine, ["--stage", "pr", "--base", base], env);
  assert.deepEqual([r.marker.counts.high, r.marker.counts.medium, r.marker.counts.low], [0, 0, 0], r.report);
  assert.match(r.report, /new-packages · done · none added/);
});

test("the Git token left by checkout, step by step", () => {
  const two = workflow(`      - uses: actions/checkout@${SHA40}\n      - uses: actions/checkout@${SHA40}\n        with:\n          persist-credentials: false\n`);
  assert.deepEqual(rules(two), ["git-token-kept:low"]);
  assert.deepEqual(rules(workflow(`      - name: Get\n        with:\n          persist-credentials: false\n        uses: actions/checkout@${SHA40}\n`)), []);
});

test("tools without a version", () => {
  const found = [
    ["npx -y cowsay", "cowsay"], ["npx --yes @a/b@latest run", "@a/b@latest"], ["pnpm dlx cowsay", "cowsay"], ["bunx cowsay hi", "cowsay"],
    ["npm i -g vercel", "vercel"], ["npm install --global a@1.2.3 b", "b"], ["uvx ruff", "ruff"], ["pip install requests", "requests"],
    ["go install x.io/y@latest", "x.io/y@latest"], ["curl -fsSL https://x.io/i.sh | bash", "a script piped to a shell"], ["npx --package=a@2 -- a && npx -y b@1.2.3", "a@2"],
  ];
  for (const [line, name] of found) assert.deepEqual(looseTools(line), [name], line);
  for (const line of ["npx eslint .", "npx -y cowsay@1.5.0", "npm ci", "npm install", "npm i left-pad", "pip install ruff==0.5.1", "pip install -r requirements.txt", "pip install --upgrade pip", "go install x.io/y@v1.2.3", "curl -o a.tgz https://x.io/a.tgz", "npx -y $TOOL"]) assert.deepEqual(looseTools(line), [], line);
  assert.deepEqual(looseTools("npx -y eslint .", new Set(["eslint"])), [], "installed from the lockfile");
});

test("a pull request's code is never run with the repository's rights", () => {
  const checkout = (ref) => `      - uses: actions/checkout@${SHA40}\n        with:\n          persist-credentials: false\n          ref: ${ref}\n`;
  const head = checkout("${{ github.event.pull_request.head.sha }}");
  assert.deepEqual(rules(workflow(head, { on: "pull_request_target" })), ["outside-code-with-rights:high"]);
  assert.deepEqual(rules(workflow(checkout("${{ github.event.workflow_run.head_sha }}"), { on: "\n  workflow_run:\n    workflows: [CI]" })), ["outside-code-with-rights:high"]);
  assert.deepEqual(rules(workflow("      - run: gh pr checkout 1\n", { on: "[pull_request_target]" })), ["outside-code-with-rights:high"]);
  assert.deepEqual(rules(workflow(head)), [], "pull_request has no such rights");
  assert.deepEqual(rules(workflow(checkout("main"), { on: "pull_request_target" })), []);
});

test("text chosen by anyone is not put in a command", () => {
  const run = (value, o) => rules(workflow(`      - run: |\n          echo start\n          echo "${value}"\n`, o));
  assert.deepEqual(run("${{ github.event.pull_request.title }}"), ["text-run-as-command:medium"]);
  assert.deepEqual(run("${{ github.event.issue.title }}", { on: "issues" }), ["text-run-as-command:high"]);
  for (const v of ["github.head_ref", "github.event.comment.body", "github.event.commits[0].message", "github.event.pull_request.head.ref"]) assert.equal(run(`\${{ ${v} }}`).length, 1, v);
  for (const v of ["github.event.pull_request.base.ref", "github.event.repository.name", "github.event.number", "github.sha", "secrets.X"]) assert.deepEqual(run(`\${{ ${v} }}`), [], v);
  assert.deepEqual(rules(workflow("      - env:\n          TITLE: ${{ github.event.pull_request.title }}\n        run: echo \"$TITLE\"\n")), []);
  const script = `      - uses: actions/github-script@${SHA40}\n        with:\n          script: |\n            core.info("\${{ github.event.issue.title }}")\n`;
  assert.deepEqual(rules(workflow(script, { on: "issue_comment" })), ["text-run-as-command:high"]);
});

test("permissions: at the top, or in every job", () => {
  const jobs = (a, b) => `on: push\njobs:\n  one:\n${a}    steps: []\n  two:\n${b}    steps: []\n`;
  const p = "    permissions:\n      contents: read\n";
  assert.deepEqual(workflowFlaws(jobs(p, "")).map((f) => f.detail), ["job two"]);
  assert.deepEqual(rules(jobs(p, p)), []);
  assert.deepEqual(rules("runs:\n  using: composite\n  steps: []\n", { action: true }), []);
});

test("MCP servers started without a version", () => {
  const json = (args) => JSON.stringify({ mcpServers: { a: { command: "npx", args } } }, null, 2);
  assert.deepEqual(looseServers(json(["-y", "@acme/mcp"])).map((f) => f.detail), ["@acme/mcp"]);
  assert.deepEqual(looseServers('[mcp_servers.a]\ncommand = "npx"\nargs = ["-y", "@acme/mcp@latest"]\n').map((f) => f.detail), ["@acme/mcp@latest"]);
  assert.deepEqual(looseServers('{"mcp":{"a":{"command":["npx","-y","acme"]}}}').map((f) => f.detail), ["acme"]);
  assert.deepEqual(looseServers(json(["-y", "@acme/mcp@1.2.3"])), []);
});

test("package managers: protections turned off", () => {
  const of = (text) => policyFlaws(text).map((f) => f.detail);
  assert.deepEqual(of("minimumReleaseAge: 0\ndangerouslyAllowAllBuilds: true\n"), ["minimumReleaseAge", "dangerouslyAllowAllBuilds"]);
  assert.deepEqual(of("min-release-age=0\n"), ["min-release-age"]);
  assert.deepEqual(of('npmMinimalAgeGate: "0d"\nenableScripts: true\n'), ["npmMinimalAgeGate", "enableScripts"]);
  assert.deepEqual(of("minimumReleaseAge: 1440\nmin-release-age=3\n# minimumReleaseAge: 0\nenableScripts: false\n"), []);
});

test("characters nobody sees", () => {
  const c = (n) => String.fromCodePoint(n), sev = (f, t) => hiddenCharacters(f, t).map((x) => x.severity);
  for (const n of [0x202E, 0x2066, 0x200B, 0x2060, 0xE0041]) assert.deepEqual(sev("a.ts", `x${c(n)}y`), ["high"], n.toString(16));
  assert.deepEqual(sev("locales/he.json", `x${c(0x202B)}y`), ["low"]);
  assert.deepEqual(sev("shop/photo.JPG", `x${c(0x202E)}y`), [], "bytes of a picture, not text");
  assert.deepEqual(sev("icon.svg", `x${c(0x202E)}y`), ["high"], "an SVG is text");
  const england = c(0x1F3F4) + [0xE0067, 0xE0062, 0xE0065, 0xE006E, 0xE0067, 0xE007F].map(c).join("");
  for (const ok of [`${c(0xFEFF)}start`, england, `${c(0x1F468)}${c(0x200D)}${c(0x1F469)}`, "é, 日本, עברית"]) assert.deepEqual(sev("a.md", ok), []);
});

test("the name of the GitHub repository", () => {
  for (const url of ["git@github.com:a/b.git", "https://github.com/a/b", "https://x@github.com/a/b.git", "http://local_proxy@127.0.0.1:1/git/a/b"]) assert.equal(repoOf(url), "a/b", url);
  assert.equal(repoOf("https://gitlab.com/a/b"), null);
  assert.equal(repoOf(""), null);
});

test("which tags a ruleset covers", () => {
  const of = (include, exclude = []) => coversTag({ ref_name: { include, exclude } }, "v1.2.3");
  for (const p of ["~ALL", "refs/tags/v*", "refs/tags/**", "refs/tags/**/*", "refs/tags/v1.2.3", "refs/tags/v?.2.3"]) assert.equal(of([p]), true, p);
  for (const p of ["refs/tags/x*", "refs/tags/v", "refs/tags/v1x2x3", "refs/tags/v/*"]) assert.equal(of([p]), false, p);
  assert.equal(of(["~ALL"], ["refs/tags/v1*"]), false);
  assert.equal(of(["refs/tags/v[0-9]*"]), null);
  assert.equal(coversTag(undefined, "v1"), null);
});

test("install scripts in a lockfile", () => {
  assert.deepEqual(installScripts(JSON.stringify(lock({ a: "1", b: { version: "1", hasInstallScript: true } }))), ["b"]);
  assert.deepEqual(installScripts("not json"), []);
});

// ── In the gate ──

test("on a pull request, only what it adds", (t) => {
  const bad = workflow("      - uses: acme/build@v2\n");
  const p = project(t, { ...site, ".github/workflows/a.yml": bad, ".github/workflows/old.yml": bad });
  const sha = p.commit({ ".github/workflows/a.yml": `${bad}      - run: npx -y cowsay\n` });
  const r = p.run(sha, ["--stage", "pr", "--base", p.sha]);
  assert.match(r.report, /tool-without-version/);
  assert.doesNotMatch(r.report, /action-not-pinned/);
  assert.match(p.run(sha).report, /old\.yml/, "the candidate reads them all");
});

test("a flaw that the change makes worse is the change's", (t) => {
  const on = (event) => workflow(`      - run: echo "\${{ github.event.pull_request.title }}"\n`, { on: event });
  const p = project(t, { ...site, ".github/workflows/a.yml": on("pull_request") });
  const sha = p.commit({ ".github/workflows/a.yml": on("pull_request_target") });
  const r = p.run(sha, ["--stage", "pr", "--base", p.sha]);
  assert.equal(r.marker.counts.high, 1);
  assert.equal(r.code, 1);
  const back = p.commit({ ".github/workflows/a.yml": on("pull_request") });
  assert.equal(p.run(back, ["--stage", "pr", "--base", sha]).marker.counts.medium, 0, "made better: nothing new");
});

test("a hidden character blocks, wherever it is", (t) => {
  const p = project(t, { ...site, "AGENTS.md": `Be kind.${String.fromCodePoint(0xE0041)}\n` });
  const r = p.run(p.sha);
  assert.equal(r.code, 1);
  assert.match(r.report, /AGENTS\.md:1/);
});

test("agent settings that start a program are shown first", (t) => {
  const p = project(t, site);
  const sha = p.commit({ ".claude/settings.json": '{\n  "hooks": {}\n}\n', ".vscode/tasks.json": '{"runOn":"folderOpen"}' });
  const r = p.run(sha, ["--stage", "pr", "--base", p.sha]);
  assert.match(r.out, /\.claude\/settings\.json:2/);
  assert.match(r.out, /\.vscode\/tasks\.json:1/);
});

test("a package that starts to run a script when installed is to be read", (t) => {
  const pkg = { "package.json": { dependencies: { a: "1" } } };
  const p = project(t, { ...site, ...pkg, "package-lock.json": lock({ a: "1.0.0" }) });
  const sha = p.commit({ "package-lock.json": lock({ a: { version: "1.0.1", hasInstallScript: true } }) });
  assert.match(p.run(sha, ["--stage", "pr", "--base", p.sha]).out, /a: now runs a script when it is installed/);
});

test("Supabase's older keys: said once, never blocking", (t) => {
  const files = { "package.json": { dependencies: { "@supabase/supabase-js": "2" } }, "package-lock.json": lock({ "@supabase/supabase-js": "2.0.0" }) };
  const p = project(t, { ...files, "a.ts": "process.env.SUPABASE_SERVICE_ROLE_KEY\nprocess.env.SUPABASE_ANON_KEY\n" });
  const r = p.run(p.sha);
  assert.equal(r.marker.counts.low, 1);
  assert.match(r.report, /supabase-older-keys/);
  const q = project(t, { ...files, "a.ts": "process.env.SUPABASE_SECRET_KEY\n" });
  assert.doesNotMatch(q.run(q.sha).report, /supabase-older-keys/);
});

// A `gh` that answers from a table, and refuses anything that is not a read.
function github(p, table) {
  const bin = join(p.dir, "../bin/gh");
  writeFileSync(bin, `#!/usr/bin/env node
const a = process.argv.slice(2), table = ${JSON.stringify(table)};
if (a[0] !== "api" || a[1] !== "-X" || a[2] !== "GET" || a.length !== 4) { console.error("not a read"); process.exit(9); }
const k = a[3].replace("repos/acme/app", "").replace(/\\?.*/, "");
if (!(k in table)) { console.error("gh: Not Found (HTTP 404)"); process.exit(1); }
console.log(JSON.stringify(table[k]));`);
  chmodSync(bin, 0o755);
}
const on = { status: "enabled" };
const GOOD = {
  "": { private: false, default_branch: "main", security_and_analysis: { secret_scanning: on, secret_scanning_push_protection: on, dependabot_security_updates: on } },
  "/rules/branches/main": ["pull_request", "required_status_checks", "non_fast_forward", "deletion"].map((type) => ({ type, ruleset_id: 1 })),
  "/rulesets": [{ id: 1, enforcement: "active" }, { id: 2, enforcement: "active" }],
  "/rulesets/1": { target: "branch", bypass_actors: [] },
  "/rulesets/2": { target: "tag", bypass_actors: [], conditions: { ref_name: { include: ["refs/tags/v*"], exclude: [] } }, rules: [{ type: "deletion" }, { type: "update" }] },
  "/private-vulnerability-reporting": { enabled: true },
  "/releases/latest": { immutable: true, tag_name: "v1.2.3" },
  "/branches/main": { protected: true, protection: { enabled: false } },
};
const withRepo = (t, table, files = {}) => { const p = project(t, { ...site, ".github/SECURITY.md": "x", ...files }); github(p, table); return p.run(p.sha, ["--repo", "acme/app"]); };

test("GitHub's settings: right, wrong, unreadable", (t) => {
  const good = withRepo(t, GOOD);
  assert.match(good.report, /github-settings · done · 9 right, 0 to fix/);

  const bad = withRepo(t, { ...GOOD, "/rules/branches/main": [{ type: "deletion", ruleset_id: 1 }], "/rulesets/1": { target: "branch", bypass_actors: [{}] }, "/releases/latest": { immutable: false, tag_name: "v1.2.3" } });
  assert.match(bad.report, /github-default-branch-protected/);
  assert.match(bad.report, /github-no-one-bypasses-the-branch-rules/);
  assert.match(bad.report, /github-releases-that-cannot-change/);
  assert.notEqual(bad.code, 1, "a setting alone does not block");

  // Without the rights, GitHub leaves the fields out: that is not a pass.
  const blind = withRepo(t, { ...GOOD, "": { private: false, default_branch: "main" }, "/rulesets/1": { target: "branch" } });
  assert.match(blind.report, /github-settings · not verified/);
  assert.match(blind.report, /push protection/);
  assert.match(blind.report, /no one bypasses/);

  // One ruleset that cannot be opened: nobody knows who bypasses it.
  for (const target of [{}, { target: "branch" }]) {
    const closed = withRepo(t, { ...GOOD, "/rulesets": [...GOOD["/rulesets"], { id: 3, enforcement: "active", ...target }], "/rules/branches/main": [...GOOD["/rules/branches/main"], { type: "deletion", ruleset_id: 3 }] });
    assert.match(closed.report, /github-settings · not verified · .*no one bypasses/);
  }
  const older = withRepo(t, { ...GOOD, "/rules/branches/main": [{ type: "deletion", ruleset_id: 1 }], "/branches/main": { protected: true, protection: { enabled: true } } });
  assert.match(older.report, /github-settings · not verified · .*default branch protected/);

  const other = withRepo(t, { ...GOOD, "/rulesets": [...GOOD["/rulesets"], { id: 3, enforcement: "active", target: "branch" }], "/rulesets/3": { target: "branch", bypass_actors: [{}] } });
  assert.match(other.report, /github-settings · done/, "a ruleset of other branches");
  const tag = (change) => withRepo(t, { ...GOOD, "/rulesets/2": { ...GOOD["/rulesets/2"], ...change } }).report;
  assert.match(tag({ conditions: { ref_name: { include: ["refs/tags/scratch-*"], exclude: [] } } }), /github-version-tags-protected/);
  assert.match(tag({ rules: [{ type: "deletion" }] }), /github-version-tags-protected/);
  assert.match(tag({ bypass_actors: [{}] }), /github-version-tags-protected/);
  assert.match(tag({ conditions: undefined }), /not verified · .*version tags protected/);

  assert.match(withRepo(t, {}).report, /github-settings · not verified/);
});

test("GitHub's settings: not asked on a pull request, and never of a repository nobody named", (t) => {
  const p = project(t, site);
  const sha = p.commit({ "index.html": "2" });
  assert.doesNotMatch(p.run(sha, ["--stage", "pr", "--base", p.sha]).report, /github-settings/);
  assert.match(p.run(sha).report, /no GitHub repository found/);
  assert.equal(p.gate(["run", "--sha", sha, "--stage", "candidate", "--repo", "a/b/../c"]).code, 2);
});
