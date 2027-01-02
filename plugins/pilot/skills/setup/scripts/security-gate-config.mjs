// Second half of the security gate ("pilot" method, reference/security-gate.md): what it finds
// by reading workflows, package manager settings, MCP servers and GitHub's settings.
// Used by security-gate.mjs, next to it. Reads text, and GitHub through `gh api` in GET only.
import { spawnSync } from "node:child_process";

// --- Workflows ----------------------------------------------------------------

export const isWorkflow = (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f);
export const isAction = (f) => /(^|\/)action\.ya?ml$/.test(f);

const indent = (l) => l.match(/^ */)[0].length;
const uncomment = (l) => l.replace(/(^|\s)#.*$/, "");

// Text that anyone can choose: the title of an issue, the name of a branch, a commit message.
// The base branch, the repository and the workflow's own name are not in that case.
const CHOSEN = /\bgithub\.(head_ref|event\.(?!pull_request\.base\.ref\b|repository\.|workflow_run\.name\b|workflow\.|inputs\.)[\w.*[\]'"-]*\.(body|default_branch|email|label|message|name|page_name|ref|title|head_branch|display_title))\b/;
const PRIVILEGED = /\b(pull_request_target|workflow_run|issue_comment|issues|discussion|discussion_comment)\b/;
const FIXED = /(@v?|==)\d+\.\d+(\.\d+)?/;

// The packages a command line downloads and runs without saying which version.
export function looseTools(line, deps = new Set()) {
  const found = [];
  const add = (name) => { if (name && !/^[.~/$-]/.test(name) && !FIXED.test(name)) found.push(name.replace(/["']/g, "")); };
  const bare = (n) => n.replace(/^["']|["']$/g, "").replace(/(?!^)@.*$/, "");
  const words = (s) => s.split(/&&|\|\||[;|]/)[0].trim().split(/\s+/).filter(Boolean);
  for (const m of line.matchAll(/\b(npx|pnpx|bunx|(?:pnpm|yarn) dlx|bun x|uvx|uv tool (?:run|install)|pipx (?:run|install))\s+(.*)$/g)) {
    const all = words(m[2]), name = all.find((w) => !w.startsWith("-"));
    // npx and bunx first use what the project installed from its lockfile.
    if (m[1] === "npx" && !all.some((w) => /^(-y|--yes|-p|--package(=.*)?)$/.test(w))) continue;
    const named = all.find((w) => w.startsWith("--package="))?.slice(10);
    if (!deps.has(bare(named ?? name ?? ""))) add(named ?? name);
  }
  for (const m of line.matchAll(/\bnpm (?:i|install|add)\s+(.*)$/g)) { const all = words(m[1]); if (all.some((w) => /^(-g|--global)$/.test(w))) all.filter((w) => !w.startsWith("-")).forEach(add); }
  for (const m of line.matchAll(/\bpip3? install\s+(.*)$/g)) { const all = words(m[1]); if (!all.some((w) => /^(-r|-e|--requirement|--editable|--require-hashes)/.test(w))) all.filter((w) => !w.startsWith("-") && !/^["']?pip["']?$/.test(w)).forEach(add); }
  for (const m of line.matchAll(/\bgo (?:install|run)\s+(\S+@(?:latest|main|master))\b/g)) found.push(m[1]);
  if (/\b(curl|wget)\b[^|;]*\|\s*(sudo\s+(-\S+\s+)*)?(ba|z|da)?sh\b/.test(line)) found.push("a script piped to a shell");
  return found;
}

// The flaws of one workflow or composite action, with a detail that does not depend on the
// line: the same flaw on the base is recognised.
export function workflowFlaws(text, { deps, locked = false, action = false } = {}) {
  const lines = text.replace(/\r/g, "").split("\n"), flaws = [];
  const add = (rule, severity, i, detail) => flaws.push({ rule, severity, line: i + 1, detail });

  // The top level: what starts it, and its permissions.
  const section = (name) => {
    const from = lines.findIndex((l) => new RegExp(`^["']?${name}["']?\\s*:`).test(l));
    if (from < 0) return null;
    let to = from + 1;
    while (to < lines.length && !/^[^\s#]/.test(lines[to])) to++;
    return { from, to };
  };
  const on = section("on"), jobs = section("jobs");
  const events = on ? lines.slice(on.from, on.to).map(uncomment).join("\n") : "";
  const privileged = PRIVILEGED.test(events);
  const external = /\b(pull_request_target|workflow_run)\b/.test(events);
  if (!action && jobs && !section("permissions")) {
    const body = lines.slice(jobs.from + 1, jobs.to).map(uncomment).map((l, i) => [l, jobs.from + 1 + i]).filter(([l]) => l.trim());
    const level = body.length ? indent(body[0][0]) : 0;
    const names = body.filter(([l]) => indent(l) === level);
    for (const [k, [l, i]] of names.entries()) {
      const end = names[k + 1]?.[1] ?? jobs.to;
      const inside = body.filter(([, n]) => n > i && n < end), key = inside.length ? indent(inside[0][0]) : 0;
      if (!inside.some(([t]) => indent(t) === key && /^\s*permissions\s*:/.test(t))) add("no-permissions", "medium", i, `job ${l.trim().replace(/:.*$/, "")}`);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = uncomment(lines[i]);
    const uses = line.match(/^\s*(?:-\s+)?uses\s*:\s*["']?([^\s"']+)/);
    if (uses) {
      const name = uses[1], reusable = /\.github\/workflows\//.test(name);
      const pinned = name.startsWith("./") || (name.startsWith("docker://") ? /@sha256:[0-9a-f]{64}$/ : /@[0-9a-f]{40}$/).test(name);
      if (!pinned && (!locked || reusable)) add("action-not-pinned", /^(actions|github)\//.test(name) ? "low" : "medium", i, name);
      if (/^actions\/checkout@/i.test(name)) {
        // The step: from its dash to the next line that is not deeper.
        let from = i;
        while (from > 0 && !/^\s*-\s/.test(lines[from])) from--;
        let to = i + 1;
        while (to < lines.length && (!lines[to].trim() || indent(lines[to]) > indent(lines[from]))) to++;
        const step = lines.slice(from, to).map(uncomment).join("\n");
        if (!/persist-credentials\s*:\s*["']?false/.test(step)) add("git-token-kept", "low", i, "actions/checkout");
        if (external && /^\s*(ref|repository)\s*:.*(head\.(sha|ref|repo)|head_ref|head_sha|head_branch|head_repository|refs\/pull|(pull_request|event)\.number)/m.test(step)) add("outside-code-with-rights", "high", i, "actions/checkout");
      }
    }
    const run = lines[i].match(/^(\s*(?:-\s+)?)(run|script)\s*:\s*(.*)$/);
    if (!run) continue;
    const block = [[run[3], i]];
    if (/^[|>]/.test(run[3]) || !run[3].trim()) { block.length = 0; while (i + 1 < lines.length && (!lines[i + 1].trim() || indent(lines[i + 1]) > run[1].length)) { i++; block.push([lines[i], i]); } }
    for (const [raw, n] of block) {
      for (const e of raw.matchAll(/\$\{\{(.*?)\}\}/g)) { const m = e[1].match(CHOSEN); if (m) add("text-run-as-command", privileged ? "high" : "medium", n, m[0]); }
      const command = uncomment(raw);
      if (run[2] === "script") continue;
      if (external && /\bgh pr checkout\b|\bgit (fetch|pull|checkout)\b.*(pull\/|head)/i.test(command) && /gh pr checkout|refs\/pull|pull\/|head[._](sha|ref|branch)/i.test(command)) add("outside-code-with-rights", "high", n, command.trim().split(/\s+/).slice(0, 3).join(" "));
      for (const name of looseTools(command, deps)) add("tool-without-version", "medium", n, name);
    }
  }
  return flaws;
}

// MCP servers started with a package whose version is not fixed: it can change after the OK.
export function looseServers(text) {
  const flaws = [];
  for (const m of text.matchAll(/["']?command["']?\s*[:=]\s*(\[\s*)?["'](npx|uvx|bunx|pnpx)["']/g)) {
    const rest = text.slice(m.index + m[0].length, text.indexOf("]", m.index + m[0].length) + 1);
    const name = [...rest.matchAll(/(["'])((?:(?!\1).)*)\1\s*(?![\s:=])/g)].map((x) => x[2]).find((w) => w !== "args" && !w.startsWith("-"));
    if (name && !FIXED.test(name) && !/^[./~$]/.test(name)) flaws.push({ rule: "tool-without-version", severity: "medium", line: text.slice(0, m.index).split("\n").length, detail: name });
  }
  return flaws;
}

// --- Package managers ------------------------------------------------------------

export const isPolicy = (f) => /(^|\/)(\.npmrc|pnpm-workspace\.yaml|\.yarnrc\.yml|bunfig\.toml|package\.json)$/.test(f);
// Their protections, turned off: the waiting period, and the block on install scripts.
export function policyFlaws(text) {
  const flaws = [];
  text.split("\n").forEach((l, i) => {
    const line = uncomment(l), add = (rule, detail) => flaws.push({ rule, severity: "medium", line: i + 1, detail });
    const wait = line.match(/["']?\b(minimumReleaseAge|minimum-release-age|min-release-age|npmMinimalAgeGate)["']?\s*[:=]\s*["']?0[a-z]*["']?\s*,?\s*$/);
    if (wait) add("no-waiting-period", wait[1]);
    const all = line.match(/["']?\b(dangerouslyAllowAllBuilds|dangerously-allow-all-builds|dangerously-allow-all-scripts|enableScripts)["']?\s*[:=]\s*["']?true\b/);
    if (all) add("install-scripts-open", all[1]);
  });
  return flaws;
}

// Packages of an npm lockfile that run a program when they are installed.
export function installScripts(text) {
  try { return Object.entries(JSON.parse(text).packages ?? {}).filter(([k, v]) => k && v.hasInstallScript).map(([k]) => k.replace(/^.*node_modules\//, "")); } catch { return []; }
}

// --- Characters nobody sees --------------------------------------------------------

const BIDI = /[\u202A-\u202E\u2066-\u2069]/;
const HIDDEN = /[\u200B\u2060-\u2064\u180E]|[\u{E0001}-\u{E007F}]/u;
export const HIDDEN_BYTES = ["\u202A", "\u202B", "\u202C", "\u202D", "\u202E", "\u2066", "\u2067", "\u2068", "\u2069", "\u200B", "\u2060", "\u2061", "\u2062", "\u2063", "\u2064", "\u180E", "\uFEFF",
  ...Array.from({ length: 95 }, (_, i) => String.fromCodePoint(0xE0020 + i))];
// Text to translate needs some of them: right-to-left languages are written with them.
const isTranslation = (f) => /(^|\/)(locales?|i18n|l10n|lang|translations?|values-[a-z]{2}[^/]*|[a-z]{2}(-\w+)?\.lproj)\/|\.(po|pot|arb|xliff|xlf|strings|xcstrings)$/i.test(f);
// The bytes of a picture can form one of these characters by chance, and nobody reads them as text.
const isMedia = (f) => /\.(jpe?g|png|gif|webp|avif|heic|ico|icns|bmp|tiff?|pdf|woff2?|ttf|otf|eot|mp[34]|m4[av]|mov|webm|wav|ogg|aac|zip|gz|tgz|jar|keystore|sqlite|wasm|riv|glb)$/i.test(f);
export function hiddenCharacters(file, text) {
  if (isMedia(file)) return [];
  const flaws = [];
  // A byte order mark at the start and the tags that draw a few flags are ordinary.
  text.replace(/^\uFEFF/, "").replace(/\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}/gu, "").split("\n").forEach((l, i) => {
    const kind = BIDI.test(l) ? "changes the reading direction" : HIDDEN.test(l) || l.includes("\uFEFF") ? "invisible" : null;
    if (kind) flaws.push({ rule: "hidden-characters", severity: isTranslation(file) ? "low" : "high", line: i + 1, detail: `a character that ${kind === "invisible" ? "nobody sees" : kind}` });
  });
  return flaws;
}

// --- GitHub's settings, read only ----------------------------------------------------

export const repoOf = (url) => url?.trim().match(/(?:github\.com[:/]|\/git\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/)?.[1] ?? null;

// Does a ruleset apply to this tag? null when its conditions are missing or use a pattern
// that this does not read.
export function coversTag(conditions, tag) {
  const names = conditions?.ref_name;
  if (!Array.isArray(names?.include) || !Array.isArray(names.exclude)) return null;
  const matches = (p) => {
    if (p === "~ALL") return true;
    if (/[[\]{}\\]/.test(p) || p.startsWith("~")) return null;
    const source = p.split(/(\*\*\/?|\*|\?)/).map((x) => ({ "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]" })[x] ?? x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("");
    return new RegExp(`^${source}$`).test(`refs/tags/${tag}`);
  };
  const any = (patterns) => { const all = patterns.map(matches); return all.includes(true) ? true : all.includes(null) ? null : false; };
  const out = any(names.exclude), into = any(names.include);
  return out === true || into === false ? false : out === null || into === null ? null : true;
}

// Three answers for each setting: right, wrong (a finding), or not readable with this access.
export function githubSettings(repo, { hasPolicy }) {
  const api = (path) => {
    const r = spawnSync("gh", ["api", "-X", "GET", `repos/${repo}${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
    if (r.error) return { missing: true };
    let body; try { body = JSON.parse(r.stdout || "null"); } catch { body = undefined; }
    return r.status === 0 && body !== undefined ? { ok: true, body } : { ok: false, code: Number(r.stderr.match(/HTTP (\d{3})/)?.[1]) };
  };
  const info = api("");
  if (info.missing) return { why: "gh is not installed here" };
  if (!info.ok || !info.body?.default_branch) return { why: `gh cannot read ${repo}` };
  const right = [], unread = [], findings = [];
  const judge = (name, value, severity, problem, fix) => { if (value === true) right.push(name); else if (value === false) findings.push({ key: name, severity, problem, fix }); else unread.push(name); };
  const open = info.body.private === false, branch = info.body.default_branch;

  const rules = api(`/rules/branches/${encodeURIComponent(branch)}?per_page=100`);
  const types = rules.ok ? rules.body.filter((r) => r.type !== "required_status_checks" || r.parameters?.required_status_checks?.length !== 0).map((r) => r.type) : null;
  const wanted = { pull_request: "a pull request", required_status_checks: "green checks", non_fast_forward: "no force push", deletion: "no deletion" };
  const lacks = types && Object.keys(wanted).filter((t) => !types.includes(t));
  // The older kind of protection is not in these rules, and only an administrator reads its detail.
  // It can complete a ruleset: what is missing here may be there.
  const older = lacks?.length ? api(`/branches/${encodeURIComponent(branch)}`).body?.protection?.enabled !== false : false;
  judge("default branch protected", !types ? null : !lacks.length ? true : older ? null : false, "medium",
    `${branch}: GitHub does not require ${(lacks ?? []).map((t) => wanted[t]).join(", ")}`, "Settings → Rules → Rulesets (setup, step 3), with the owner's OK. Refused on a private repository of a free plan: accept it in writing.");

  const sets = api("/rulesets?per_page=100");
  const detail = sets.ok ? sets.body.filter((s) => s.enforcement === "active").map((s) => { const d = api(`/rulesets/${s.id}`); return { ok: d.ok, id: s.id, target: d.body?.target ?? s.target, ...(d.ok ? d.body : {}) }; }) : [];
  // Only those that hold the default branch, when GitHub says which.
  const holding = new Set(rules.ok ? rules.body.map((r) => r.ruleset_id) : []);
  const main = detail.filter((d) => (!d.target || d.target === "branch") && (!rules.ok || holding.has(undefined) || holding.has(d.id)));
  const hidden = !sets.ok || main.some((d) => !Array.isArray(d.bypass_actors));
  if (!sets.ok || main.length) judge("no one bypasses the branch rules", main.some((d) => d.bypass_actors?.length) ? false : hidden ? null : true, "medium", "a ruleset has a bypass list that is not empty", "Empty it: an exception cancels the protection.");

  const scan = info.body.security_and_analysis, on = (k) => (scan?.[k]?.status ? scan[k].status === "enabled" : null);
  if (open) {
    judge("secret scanning", on("secret_scanning"), "medium", "secret scanning is off", "Settings → Advanced Security → Secret Protection.");
    judge("push protection", on("secret_scanning_push_protection"), "medium", "push protection is off", "Settings → Advanced Security → Push protection.");
    const report = api("/private-vulnerability-reporting");
    judge("private reporting of flaws", report.ok ? report.body.enabled : null, "low", "nobody can report a flaw in private", "Settings → Advanced Security → Private vulnerability reporting.");
    judge("security policy", hasPolicy, "low", "no SECURITY.md says how to report a flaw", "Add .github/SECURITY.md (setup, step 2).");
  } else if (on("secret_scanning") === true) right.push("secret scanning"); // needs a paid plan on a private repository
  judge("Dependabot security updates", on("dependabot_security_updates"), "low", "Dependabot security updates are off", "Settings → Advanced Security → Dependabot security updates.");

  const last = api("/releases/latest");
  if (last.ok) {
    judge("releases that cannot change", typeof last.body.immutable === "boolean" ? last.body.immutable : null, "low", "the latest release can still be changed", "Settings → General → Releases → Enable release immutability: it applies to the next ones.");
    const tags = detail.filter((d) => !d.target || d.target === "tag");
    // Each of the two rules, by a ruleset that covers this tag and that nobody bypasses.
    const holds = (type) => {
      const all = tags.map((d) => {
        if (!d.ok) return null;
        if (!d.rules?.some((r) => r.type === type)) return false;
        const covers = coversTag(d.conditions, last.body.tag_name ?? "");
        return covers !== true ? covers : Array.isArray(d.bypass_actors) ? !d.bypass_actors.length : null;
      });
      return all.includes(true) ? true : !sets.ok || all.includes(null) ? null : false;
    };
    const held = [holds("deletion"), holds("update")];
    judge("version tags protected", held.includes(false) ? false : held.includes(null) ? null : true, "low", `${last.body.tag_name}: this tag can be moved or deleted`, "Settings → Rules → New tag ruleset on v*: restrict updates and deletions.");
  }
  if (!last.ok && last.code !== 404) unread.push("releases"); // 404: none yet
  return { right, unread, findings };
}
