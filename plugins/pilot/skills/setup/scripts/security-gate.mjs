#!/usr/bin/env node
// Security gate ("pilot" method, reference/security-gate.md): one exact commit, checked
// before a sensitive merge, a build, a submission or a production deploy.
// It reads code, configuration and dependencies. It never attacks, and never prints a secret.
// No dependencies. Run from inside the repository (copied to scripts/pilot/ by setup, with security-gate-config.mjs).
//
//   node security-gate.mjs run    --sha <sha> --stage <stage> [--base <sha>] [options]
//   node security-gate.mjs record <check> pass|not-applicable --evidence "<command or file read, and what it showed>" --sha … --stage …
//   node security-gate.mjs record <check> finding --severity <s> --at <file:line> --evidence "…" --fix "…" --sha … --stage …
//   node security-gate.mjs record <check> clear --evidence "<why it is withdrawn>" --sha … --stage …
//   node security-gate.mjs status --sha <sha> [--stage <stage>]   was this code checked, and with what verdict?
//   node security-gate.mjs risks  [--sha <sha>]                   accepted risks: valid, expired or incomplete
//
//   stages      pr (needs --base) | candidate | pre-submit | production
//   severities  blocking | high | medium | low
//   options     --version X.Y.Z   --types mobile,web,backend,ai (adds to what is detected)
//               --visibility private|public (default public: no detail in the repository)
//               --out <folder>    --risks-file <path>   --risks-at <sha>
//               --gitleaks "<command>"   --osv "<command>" (when they are not on the PATH)
//               --repo owner/name (GitHub settings, read only; default: the "origin" remote)
//
// Exit: 0 pass, or pass with accepted risks · 1 blocked · 3 needs review · 2 refused, nothing was checked
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, posix, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { HIDDEN_BYTES, githubSettings, hiddenCharacters, installScripts, isAction, isPolicy, isWorkflow, looseServers, policyFlaws, repoOf, workflowFlaws } from "./security-gate-config.mjs";

const STAGES = ["pr", "candidate", "pre-submit", "production"];
const TYPES = ["mobile", "web", "backend", "ai"];
const SEVERITIES = ["blocking", "high", "medium", "low"];
const EXIT = { pass: 0, pass_with_accepted_risks: 0, blocked: 1, needs_review: 3 };
const SHA = /^[0-9a-f]{40}$/;

class Refused extends Error {}
const refuse = (msg) => { throw new Refused(msg); };
const hash = (s) => createHash("sha256").update(s).digest("hex");
const list = (items, max = 8) => items.slice(0, max).join(", ") + (items.length > max ? ` and ${items.length - max} more` : "");

// Evidence is typed by an agent: whatever looks like a secret is masked before it is written.
export function mask(text) {
  return String(text ?? "")
    .replace(/-----BEGIN[\s\S]*?(-----END[^-]*-----|$)/g, "[masked]")
    .replace(/(:\/\/[^\s:/@]+:)[^\s@]+@/g, "$1[masked]@")
    .replace(/\b(sk[-_](?:live|test|proj|ant|svcacct|admin)[-_]|rk_(?:live|test)_|gh[oprsu]_|github_pat_|glpat-|xox[a-z]-|whsec_|sbp_|sb_secret_|shpat_|AKIA|ASIA|AIza|ya29\.)[\w.-]{12,}/g, "$1[masked]")
    // These prefixes also start ordinary names (npm_config_registry): a digit or a long run of letters gives the key away.
    .replace(/\b(sk[-_]|pk_|rk_|re_|npm_|hf_)(?=[\w.-]*\d|[A-Za-z]{20})[\w.-]{12,}/g, "$1[masked]")
    .replace(/\beyJ[\w-]{10,}(\.[\w-]+)*/g, "[masked]")
    .replace(/\b([\w-]*(?:secret|token|passw(?:or)?d|api[_-]?key|private[_-]?key)[\w-]*["']?\s*[:=]\s*["']?)(?!\[masked\])(?=[^\s"',;]*\d|[^\s"',;]{20})[^\s"',;]{8,}/gi, "$1[masked]")
    .replace(/\b(?=(?:\w*\d){2})(?=\w*[a-z])(?=\w*[A-Z])\w{24,}\b/g, "[masked]")
    .replace(/\b[0-9a-f]{48,}\b/gi, "[masked]");
}

// --- Git ------------------------------------------------------------------

function git(args, { ok = false, input } = {}) {
  const r = spawnSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8", input, maxBuffer: 1 << 29 });
  if (r.error || r.status !== 0) {
    if (ok) return null;
    refuse(`git ${args[0]} failed: ${mask((r.stderr || r.error?.message || "").trim().split("\n")[0])}`);
  }
  return r.stdout;
}
const zsplit = (s) => (s ?? "").split("\0").filter(Boolean);
const show = (ref, file) => git(["show", `${ref}:${file}`], { ok: true });

// What pilot writes while it follows a version. It is not the product: a commit that
// touches nothing else leaves a gate valid.
const isTracking = (f) =>
  /^docs\/versions\/v\d[^/]*\/.*\.(md|json|xml|png|jpe?g|webp|txt|log)$/i.test(f) ||
  /(^|\/)SECURITY-GATE-(pr|candidate|pre-submit|production)-[0-9a-f]{7}\.(md|json)$/.test(f);

// The same value for two commits whose code and configuration are the same.
function codeId(sha) {
  const tree = git(["ls-tree", "-r", "-z", "--full-tree", sha], { ok: true });
  return tree === null ? null : hash(zsplit(tree).filter((l) => !isTracking(l.slice(l.indexOf("\t") + 1))).join("\0"));
}

// Two commits can end with the same files while the second went through others: a key that was
// added then removed stays in the history. Did every commit since then hold only files of the first?
function nothingBetween(checked, sha) {
  if (checked === sha) return true;
  const log = git(["log", "--raw", "-m", "--no-renames", "--no-abbrev", "-z", "--format=", `${checked}..${sha}`], { ok: true });
  const tree = git(["ls-tree", "-r", "-z", "--full-tree", checked], { ok: true });
  if (log === null || tree === null) return false;
  const seen = new Set(zsplit(tree).map((l) => l.split(/[ \t]/)[2])), parts = zsplit(log);
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i].match(/^\s*:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) [A-Z]/);
    if (m && !/^0+$/.test(m[1]) && !seen.has(m[1]) && !isTracking(parts[i + 1] ?? "")) return false;
  }
  return true;
}

// Lines of a commit that match an extended regular expression: "file:line", never the text.
function grep(ref, pattern, files, keep = isCode) {
  if (files && !files.length) return [];
  const out = [];
  for (let i = 0; i < (files ? files.length : 1); i += 400) {
    const paths = files ? files.slice(i, i + 400).map((f) => `:(top,literal)${f}`) : [":(top)"];
    for (const line of (git(["grep", "-n", "-I", "-z", "-E", pattern, ref, "--", ...paths], { ok: true }) ?? "").split("\n")) {
      const [name, n] = line.split("\0");
      const file = name.slice(ref.length + 1);
      if (/^\d+$/.test(n ?? "") && keep(file)) out.push(`${file}:${n}`);
    }
  }
  return out;
}

// --- What is in the repository -----------------------------------------------

const LOCKFILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb", "Gemfile.lock", "gems.locked", "composer.lock",
  "Cargo.lock", "go.mod", "poetry.lock", "Pipfile.lock", "pdm.lock", "uv.lock", "pylock.toml", "pubspec.lock", "mix.lock", "gradle.lockfile", "buildscript-gradle.lockfile", "pom.xml", "packages.lock.json", "Package.resolved"]);
const isLock = (f) => LOCKFILES.has(basename(f)) || /^requirements.*\.txt$/.test(basename(f));
// Files that say nothing about what the product does.
const isNoise = (f) => /(^|\/)(node_modules|vendor|Pods|fixtures|__fixtures__|testdata|\.claude|\.agents|\.codex|\.opencode)\//.test(f) || /^(scripts\/pilot|docs\/(pilot|versions|security))\//.test(f);
const isCode = (f) => !isNoise(f) && !isLock(f) && !/\.(md|mdx|svg|lock|map|snap|txt)$|\.min\.(js|css)$/i.test(f);

const GUARDS = /^(\.github\/(workflows|actions|agents|skills|hooks|instructions)\/|\.github\/dependabot\.ya?ml$|\.vscode\/(tasks|mcp|settings)\.json$|\.(husky|githooks|devcontainer)\/|lefthook\.ya?ml$|scripts\/pilot\/|docs\/SECURITY\.md$|docs\/pilot\/(sensitive-paths\.txt|PROJECT\.md|RULES\.md|TASTE\.md|agents\/)|\.gitlab-ci\.yml$|\.circleci\/)|(^|\/)(CODEOWNERS|CLAUDE(\.local)?\.md|AGENTS(\.override)?\.md|GEMINI\.md|copilot-instructions\.md|\.mcp\.json|\.cursorrules|opencode\.jsonc?|\.gitleaks\.toml|\.gitleaksignore|osv-scanner\.toml)$|(^|\/)\.(claude|agents|codex|opencode|grok|cursor|gemini|agent)\//i;

const MODEL_SDKS = /^(openai|ai|ollama|cohere-ai|groq-sdk|replicate|@anthropic-ai\/.+|@openai\/.+|@google\/(genai|generative-ai)|@ai-sdk\/.+|@langchain\/.+|langchain|@mistralai\/.+|@openrouter\/.+)$/;
const MODEL_CALL = "api\\.openai\\.com|api\\.anthropic\\.com|generativelanguage\\.googleapis\\.com|openrouter\\.ai/api|api\\.mistral\\.ai|api\\.x\\.ai|api\\.groq\\.com|api\\.cohere\\.|bedrock-runtime|(from|import|require\\()[ (]*[\"'](npm:|https://esm\\.sh/)?(openai|@anthropic-ai/sdk|@google/genai|@ai-sdk/)|^(from|import) (openai|anthropic|litellm|langchain|google\\.genai)";
const WEB_DEPS = /^(next|astro|nuxt|gatsby|vite|@sveltejs\/kit|@remix-run\/.+|@react-router\/.+|@angular\/core|react-scripts|@11ty\/eleventy)$/;
const SERVER_DEPS = /^(express|fastify|hono|koa|@nestjs\/core|@trpc\/server|@prisma\/client|drizzle-orm|firebase-admin)$/;
const ACCOUNT_DEPS = /^(@supabase\/.+|firebase|next-auth|@auth\/.+|@clerk\/.+|better-auth|stripe|@stripe\/.+)$/;
const SERVER_PATHS = /(^|\/)(route\.[jt]sx?|(middleware|proxy)\.[jt]s|pages\/api\/.+|pages\/.+\.(js|ts)|\+server\.[jt]s|\+page\.server\.[jt]s|api\/.+\.(js|ts|py|go|rb|php)|netlify\/functions\/.+|functions\/.+\.(js|ts))$/;
const SERVER_CODE = "[\"']use server[\"']|output: *[\"'](server|hybrid)|<form|method[=:] *[\"']?(POST|post)";

export function describe(sha, extra = []) {
  const files = zsplit(git(["ls-tree", "-r", "-z", "--full-tree", "--name-only", sha]));
  const used = files.filter((f) => !isNoise(f));
  const deps = new Set(), manifests = [];
  for (const f of used.filter((x) => basename(x) === "package.json")) {
    try {
      const p = JSON.parse(show(sha, f));
      const names = Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.optionalDependencies });
      manifests.push({ file: f, names });
      names.forEach((n) => deps.add(n));
    } catch { manifests.push({ file: f, names: [], unreadable: true }); }
  }
  const has = (re) => used.some((f) => re.test(f));
  const dep = (re) => [...deps].some((d) => re.test(d));
  const isExpo = used.some((f) => basename(f) === "app.json" && /"expo"\s*:/.test(show(sha, f) ?? ""));
  const flutter = used.some((f) => basename(f) === "pubspec.yaml" && /^\s*flutter:/m.test(show(sha, f) ?? ""));
  const python = used.some((f) => /^(requirements.*\.txt|pyproject\.toml)$/.test(basename(f)) && /\b(openai|anthropic|google-genai|langchain|litellm)\b/.test(show(sha, f) ?? ""));

  const supabase = has(/(^|\/)supabase\/(config\.toml|migrations\/|functions\/)/);
  const types = {
    mobile: isExpo || flutter || dep(/^(expo|react-native)$/) || has(/\.xcodeproj\/|(^|\/)AndroidManifest\.xml$/) ||
      used.some((f) => /(^|\/)app\.config\.(js|ts|mjs|cjs)$/.test(f) && /\bexpo\b|bundleIdentifier|\bandroid\b/i.test(show(sha, f) ?? "")), // Nuxt has a file of that name too
    web: dep(WEB_DEPS) || has(/(^|\/)(next|astro|nuxt|gatsby|svelte|remix)\.config\.[a-z]+$/) ||
      used.some((f) => basename(f) === "index.html" && !/(^|\/)(ios|android|assets|tests?|e2e|coverage)\//.test(f)),
    backend: supabase || dep(SERVER_DEPS) || has(/(^|\/)(migrations\/.+|prisma\/schema\.prisma|firestore\.rules|firebase\.json|wrangler\.(toml|jsonc?)|manage\.py)$/),
    ai: dep(MODEL_SDKS) || python || grep(sha, MODEL_CALL).length > 0,
  };
  const found = TYPES.filter((t) => types[t] || extra.includes(t));
  // No account, no server code, no form: secrets, dependencies and headers are enough.
  const light = found.join() === "web" && !has(SERVER_PATHS) && !dep(ACCOUNT_DEPS) && !grep(sha, SERVER_CODE).length;
  return { files, used, manifests, types: found, supabase, light };
}

// The version, from the files a build reads. No branch name is involved.
export function readVersion(sha, files) {
  const at = (re) => files.filter((f) => re.test(f)).map((f) => [f, show(sha, f) ?? ""]);
  const found = [];
  const add = (file, v) => { if (/^\d+\.\d+\.\d+/.test(v ?? "")) found.push({ file, version: v }); };
  const json = (text) => { try { return JSON.parse(text); } catch { return {}; } };
  for (const [f, t] of at(/^app\.json$/)) add(f, json(t).expo?.version ?? json(t).version);
  for (const [f, t] of at(/^app\.config\.(js|ts|mjs|cjs)$/)) add(f, t.match(/\bversion\s*:\s*["'`](\d+\.\d+\.\d+[^"'`]*)/)?.[1]);
  for (const [f, t] of at(/^package\.json$/)) add(f, json(t).version);
  for (const [f, t] of at(/^CHANGELOG\.md$/)) add(f, t.match(/^## +\[?v?(\d+\.\d+\.\d+[0-9A-Za-z.-]*)/m)?.[1]);
  return found;
}

// --- The checks -------------------------------------------------------------

// Read by an agent or a person, who records the result. `path` and `code` say where to look,
// and, on a PR, whether the change concerns the check at all.
const REVIEWS = [
  { id: "mobile-keys", types: ["mobile"], ask: "No secret key in the bundle, app.json, app.config.*, the assets or native code: only the public keys meant for a client.",
    path: /(^|\/)(app\.json|app\.config\.\w+|eas\.json|Info\.plist|AndroidManifest\.xml|google-services\.json|GoogleService-Info\.plist)$/, code: "EXPO_PUBLIC_|[Aa]pi_?[Kk]ey|API_KEY|SECRET|service_role" },
  { id: "mobile-storage", types: ["mobile"], ask: "Tokens and sensitive data are in the platform's secure storage, never in plain storage.",
    code: "AsyncStorage|MMKV|SecureStore|[Kk]eychain|UserDefaults|SharedPreferences|localStorage|flutter_secure_storage" },
  { id: "mobile-links", types: ["mobile"], ask: "Deep and universal links: parameters are validated, and no sensitive action starts from a link without a check.",
    path: /\+native-intent|apple-app-site-association|assetlinks\.json/, code: "Linking\\.|useURL|expo-linking|associatedDomains|intentFilters|onOpenURL|intent-filter" },
  { id: "mobile-permissions", types: ["mobile"], minor: true, ask: "Permissions and their texts match what the app really does; the ones it does not use are gone.",
    path: /(^|\/)(app\.json|app\.config\.\w+|Info\.plist|AndroidManifest\.xml)$/, code: "request[A-Za-z]*Permission|UsageDescription|uses-permission" },
  { id: "mobile-purchases", types: ["mobile"], ask: "What a purchase unlocks is decided on the server (webhook, server table), never by the client alone.",
    code: "Purchases|RevenueCat|StoreKit|expo-iap|react-native-iap|BillingClient|[Ee]ntitlement|isPro|isPremium|[Ss]uperwall|[Pp]aywall" },
  { id: "mobile-logs", types: ["mobile"], ask: "No personal data and no token in logs, analytics or crash reports.",
    code: "console\\.(log|info|warn|error)|NSLog|Log\\.[dewi]\\(|posthog|[Aa]nalytics|Sentry|[Aa]mplitude|[Mm]ixpanel|\\.capture\\(|\\.track\\(" },
  { id: "mobile-updates", types: ["mobile"], ask: "Over-the-air updates: channel and configuration are right, and no test build listens to the production channel.",
    path: /(^|\/)eas\.json$/, code: "expo-updates|runtimeVersion|\"channel\"|[Cc]ode[Pp]ush" },
  { id: "web-headers", types: ["web"], ask: "The configuration sets CSP, HSTS, a protection against framing, X-Content-Type-Options and Referrer-Policy. Read the configuration; send nothing to the live site unless PROJECT.md allows reading its public headers.",
    path: /(^|\/)(next|astro|nuxt|svelte)\.config\.\w+$|(^|\/)(vercel\.json|netlify\.toml|_headers|firebase\.json|\.htaccess|(middleware|proxy)\.[jt]s)$|nginx.*\.conf$|(^|\/)Caddyfile$/ },
  { id: "web-forms", types: ["web"], ask: "Forms: validated on the server, limited in rate or protected against abuse, no secret in the code sent to the browser.",
    code: "<form|<Form|useForm|FormData|formData|onSubmit|method[=:] *[\"']?(POST|post)" },
  { id: "web-public-variables", types: ["web"], ask: "Public variables (NEXT_PUBLIC_ and the like) hold no secret value.",
    path: /(^|\/)\.env/, code: "(NEXT_PUBLIC|VITE|PUBLIC|NUXT_PUBLIC|GATSBY|REACT_APP)_[A-Z]" },
  { id: "server-access", types: ["web", "backend"], ask: "API routes, server actions and middleware: sign-in and rights are checked on the server, inputs are validated, no open redirect.",
    path: SERVER_PATHS, code: "[\"']use server[\"']|redirect\\(|getServerSession|getUser\\(|req\\.(body|query|params)|request\\.json\\(|app\\.(get|post|put|patch|delete)\\(|router\\." },
  { id: "database-access", types: ["backend"], ask: "Every exposed table has its access rules (RLS on Supabase and Postgres). No write policy is simply `true` without a written reason.",
    path: /(^|\/)(migrations\/.+|schema\.prisma|firestore\.rules|storage\.rules)$|\.sql$/i, code: "[Cc][Rr][Ee][Aa][Tt][Ee] +([Tt][Aa][Bb][Ll][Ee]|[Pp][Oo][Ll][Ii][Cc][Yy])|service_role|SERVICE_ROLE" },
  { id: "database-functions", types: ["backend"], supabase: true, ask: "SECURITY DEFINER functions fix their search_path, and EXECUTE is granted only to who needs it.",
    code: "[Ss][Ee][Cc][Uu][Rr][Ii][Tt][Yy] +[Dd][Ee][Ff][Ii][Nn][Ee][Rr]|[Gg][Rr][Aa][Nn][Tt] +[Ee][Xx][Ee][Cc][Uu][Tt][Ee]" },
  { id: "database-views", types: ["backend"], supabase: true, ask: "Exposed views that read protected data use security_invoker.",
    code: "[Cc][Rr][Ee][Aa][Tt][Ee] .*[Vv][Ii][Ee][Ww] " },
  { id: "edge-functions", types: ["backend"], supabase: true, ask: "verify_jwt is what the configuration intends. A public function checks its caller itself (webhook signature, shared secret).",
    path: /(^|\/)supabase\/(functions\/|config\.toml$)/, code: "verify_jwt" },
  { id: "storage-buckets", types: ["backend"], supabase: true, ask: "Buckets are private when their content is, and signed URLs expire.",
    code: "storage\\.(buckets|objects|from)|createSignedUrl|getPublicUrl|\\[storage" },
  { id: "migrations-applied", types: ["backend"], ask: "The migrations are the ones applied, compared through read-only access. No such access: leave this check open.",
    path: /(^|\/)migrations\// },
  { id: "scheduled-jobs", types: ["backend"], ask: "Scheduled jobs hold no secret in plain text in their definition.",
    path: /(^|\/)(vercel\.json|wrangler\.\w+)$/, code: "cron\\.schedule|pg_cron|net\\.http_post|schedule\\(" },
  { id: "ai-key", types: ["ai"], ask: "The model provider's key is on the server only.", code: `${MODEL_CALL}|(OPENAI|ANTHROPIC|GEMINI|GOOGLE_AI|MISTRAL|OPENROUTER|GROQ)_[A-Z_]*KEY` },
  { id: "ai-untrusted-text", types: ["ai"], ask: "Text from a user or from outside is treated as data, not as instructions, and the part that reads it does not act.", code: `${MODEL_CALL}|[Pp]rompt|messages:|system:` },
  { id: "ai-actions", types: ["ai"], ask: "The possible actions are a fixed list, and a person confirms what cannot be undone.", code: `${MODEL_CALL}|tools:|tool_choice|function_call|toolCalls|tool_use` },
  { id: "ai-limits", types: ["ai"], ask: "Requests and spending are limited.", code: `${MODEL_CALL}|max_tokens|maxOutputTokens|max_output_tokens|[Rr]ate_?[Ll]imit` },
  { id: "ai-privacy", types: ["ai"], ask: "No needless personal data in the prompts or in the logs.", code: `${MODEL_CALL}|[Pp]rompt|messages:` },
  { id: "ai-hostile-test", types: ["ai"], ask: "A test puts a hostile instruction in each source the feature reads, and nothing happens (ai-features.md §4).", path: /(^|\/)evals?\//, code: `${MODEL_CALL}|[Pp]rompt|tools:` },
];

const done = (id, result, extra = {}) => ({ id, status: "done", result, ...extra });
const open = (id, why, extra = {}) => ({ id, status: "not_verified", result: why, sensitive: true, ...extra });

// Runs a scanner without a shell. Its messages are never copied into the report.
function scanner(command, fallback, args, env = {}) {
  const [bin, ...first] = (command || fallback).trim().split(/\s+/);
  const r = spawnSync(bin, [...first, ...args], { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "pipe"] });
  if (r.error) return { missing: r.error.code === "ENOENT", out: "", err: "" };
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const parse = (text) => { try { return JSON.parse(text); } catch { return undefined; } };

function checkSecrets(ctx) {
  const { sha, base, delta, work } = ctx;
  // The scanner's own exceptions come from the base: a PR cannot add one for itself.
  const rules = delta ? base : sha;
  const ignore = join(work, "gitleaksignore");
  writeFileSync(ignore, show(rules, ".gitleaksignore") ?? "");
  // remerge: a secret typed while resolving a conflict is in no other diff.
  const range = `--diff-merges=remerge ${delta ? `${base}..${sha}` : sha}`;
  // Reading from the Git folder keeps the working copy's settings out.
  const r = scanner(ctx.opts.gitleaks, "gitleaks", ["git", ctx.gitDir, `--log-opts=${range}`, "--redact", "--ignore-gitleaks-allow", "--no-banner", "--no-color",
    "--gitleaks-ignore-path", ignore, "--report-format", "json", "--report-path", "-", "--exit-code", "0"],
  { GITLEAKS_CONFIG: "", GITLEAKS_CONFIG_TOML: show(rules, ".gitleaks.toml") ?? "[extend]\nuseDefault = true\n" });
  if (r.missing) return { check: open("secrets", "gitleaks is not installed here (--gitleaks \"<command>\")") };
  const leaks = parse(r.out);
  // gitleaks answers "no leak" and exit code 0 even when git refused to read the commits.
  if (r.status !== 0 || !Array.isArray(leaks) || /\bERR\b|\bFTL\b|fatal:/.test(r.err)) return { check: open("secrets", "gitleaks did not finish") };
  const findings = leaks.map((l) => {
    const commit = SHA.test(l.Commit ?? "") ? l.Commit : sha;
    let file = String(l.File ?? "?");
    if (file.startsWith("b/") && git(["cat-file", "-e", `${commit}:${file}`], { ok: true }) === null) file = file.slice(2);
    return {
      id: `secret-${hash(`${l.RuleID}:${commit}:${file}:${l.StartLine}`).slice(0, 8)}`, check: "secrets", severity: "blocking", at: `${file}:${l.StartLine}`,
      evidence: `gitleaks, rule ${l.RuleID}, commit ${commit.slice(0, 7)}; value not shown`,
      fix: "Tell the owner privately. Replace the key first, then remove it: the history keeps it.",
    };
  });
  const scope = delta ? "the commits of the change" : "the whole history";
  if (!findings.length && !delta && git(["rev-parse", "--is-shallow-repository"]).trim() === "true")
    return { check: open("secrets", "this clone holds only part of the history (git fetch --unshallow)") };
  return { check: done("secrets", `gitleaks on ${scope}: ${findings.length} found`), findings };
}

const isDev = (p) => p.dependency_groups?.length > 0 && p.dependency_groups.every((g) => /^(dev|test|development)$/i.test(g));
function osv(ctx, dir) {
  const r = scanner(ctx.opts.osv, "osv-scanner", ["scan", "source", "-r", "--allow-no-lockfiles", "--format", "json", dir]);
  if (r.missing) return { why: "osv-scanner is not installed here (--osv \"<command>\")" };
  const report = parse(r.out);
  // 0: nothing found, 1: something found. `go run` turns every other code into 1, hence the report.
  if (![0, 1].includes(r.status) || !Array.isArray(report?.results) || (r.status === 1 && !report.results.length)) return { why: "osv-scanner did not finish" };
  const flaws = [];
  for (const res of report.results) for (const p of res.packages ?? []) for (const g of p.groups ?? []) {
    const path = String(res.source?.path ?? "");
    flaws.push({ file: isAbsolute(path) ? relative(dir, path) : path, name: `${p.package?.ecosystem}/${p.package?.name}`, version: p.package?.version, ids: g.ids ?? [], score: Number.parseFloat(g.max_severity), dev: isDev(p) });
  }
  return { flaws };
}

function severityOf({ ids, score, dev }) {
  if (ids.some((i) => i.startsWith("MAL-"))) return "blocking"; // a malicious package, not a flaw
  const level = !(score >= 0) ? "high" : score >= 7 ? "high" : score >= 4 ? "medium" : "low"; // no score: assume the worst
  return dev && level === "high" ? "medium" : level; // a build tool is not shipped to users
}

function checkDependencies(ctx) {
  const { from, delta, info } = ctx;
  if (!info.files.some(isLock)) return { check: done("dependencies", "no lockfile, nothing to scan") };
  if (delta && ctx.changed.some((f) => basename(f) === "osv-scanner.toml")) return { check: open("dependencies", "the change edits the scanner's exceptions: read them") };
  const now = osv(ctx, ctx.root);
  if (now.why) return { check: open("dependencies", now.why) };
  let flaws = now.flaws, scope = "the whole repository";
  if (delta) {
    scope = "what the change adds";
    const dir = mkdtempSync(join(tmpdir(), "pilot-gate-"));
    try {
      for (const f of zsplit(git(["ls-tree", "-r", "-z", "--full-tree", "--name-only", from])).filter((x) => isLock(x) || basename(x) === "osv-scanner.toml")) {
        mkdirSync(dirname(join(dir, f)), { recursive: true });
        writeFileSync(join(dir, f), show(from, f) ?? "");
      }
      const before = osv(ctx, dir);
      if (before.why) return { check: open("dependencies", `${before.why} on the base`) };
      // Known before, and not worse: a development tool that becomes part of the product is worse.
      const known = (f) => before.flaws.some((b) => b.file === f.file && b.name === f.name && b.ids.some((i) => f.ids.includes(i)) && !(b.dev && !f.dev));
      flaws = flaws.filter((f) => !known(f));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const findings = flaws.map((f) => ({
    id: `${f.ids[0]}-${hash(`${f.file}:${f.name}`).slice(0, 6)}`, check: "dependencies", severity: severityOf(f), at: f.file,
    evidence: `osv-scanner: ${f.name} ${f.version}, ${f.ids.join(", ")}, score ${f.score >= 0 ? f.score : "unknown"}${f.dev ? ", development only" : ""}`,
    fix: "Update to a fixed version, or remove the package.",
  }));
  return { check: done("dependencies", `osv-scanner on ${scope}: ${findings.length} found`), findings };
}

// On a PR, only what it touches: an old problem never blocks new work.
const inScope = (ctx, f) => !ctx.delta || ctx.changed.includes(f);

function checkLockfiles(ctx) {
  const { info } = ctx;
  const need = { "package.json": ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb"], Gemfile: ["Gemfile.lock"], "composer.json": ["composer.lock"], Pipfile: ["Pipfile.lock"] };
  const all = new Set(info.files);
  // A manifest that the change does not touch counts too when the change takes its lockfile away.
  const old = new Set(ctx.delta ? zsplit(git(["ls-tree", "-r", "-z", "--full-tree", "--name-only", ctx.from])) : []);
  const covered = (file, locks, all) => { for (let d = posix.dirname(file); ; d = posix.dirname(d)) { if (locks.some((l) => all.has(posix.join(d, l)))) return true; if (d === ".") return false; } };
  const empty = new Set(info.manifests.filter((m) => !m.names.length && !m.unreadable).map((m) => m.file));
  const bare = info.used.filter((f) => need[basename(f)] && !empty.has(f) && !covered(f, need[basename(f)], all) && (inScope(ctx, f) || covered(f, need[basename(f)], old)));
  return { check: done("lockfiles", bare.length ? "missing" : "every manifest has its lockfile, or no manifest"),
    findings: bare.map((f) => ({ id: `lockfile-${hash(f).slice(0, 6)}`, check: "lockfiles", severity: "medium", at: f, evidence: "git ls-tree: no lockfile next to it or above", fix: "Commit the lockfile, so that every machine installs the same packages." })) };
}

function checkNewPackages(ctx) {
  const ask = "Each added package exists on the official registry, is the one its own site links to, and has a history (security.md §3). A script that it runs when installed has a reason.";
  if (!ctx.base) return { check: open("new-packages", "no --base to compare with", { ask }) };
  const before = new Set(describe(ctx.from).manifests.flatMap((m) => m.names));
  const added = [...new Set(ctx.info.manifests.flatMap((m) => m.names))].filter((n) => !before.has(n));
  const others = ctx.changed.filter((f) => /^(requirements.*\.txt|pyproject\.toml|Gemfile|Cargo\.toml|go\.mod|composer\.json|Pipfile|pubspec\.yaml|Podfile|build\.gradle(\.kts)?|Package\.swift)$/.test(basename(f)));
  // A package that starts to run a program when it is installed, even one that was already there.
  const scripts = (ref, files) => new Set(files.filter((f) => /^(package-lock|npm-shrinkwrap)\.json$/.test(basename(f))).flatMap((f) => installScripts(show(ref, f) ?? "")));
  const old = scripts(ctx.from, ctx.changed), runs = [...scripts(ctx.sha, ctx.changed)].filter((n) => !old.has(n));
  if (!added.length && !others.length && !runs.length) return { check: done("new-packages", "none added since the base") };
  return { check: open("new-packages", "to read", { ask, look: [...runs.map((n) => `${n}: now runs a script when it is installed`), ...added, ...others] }) };
}

function checkGuards(ctx) {
  const ask = "Workflows, permissions, pilot's scripts, agent settings and instructions: nothing gives more power or loosens a check.";
  // First, what starts a program by itself or gives an agent more room.
  const risky = grep(ctx.sha, "pull_request_target|workflow_run|permissions: *write-all|--dangerously|bypassPermissions|danger-full-access|enableAllProjectMcpServers|[\"']hooks[\"'] *:|mcpServers|mcp_servers|folderOpen|postCreateCommand",
    (ctx.base ? ctx.changed.filter((f) => ctx.info.files.includes(f)) : ctx.info.files).filter((f) => GUARDS.test(f)), () => true);
  if (!ctx.base) {
    const guards = ctx.info.files.filter((f) => GUARDS.test(f));
    return { check: guards.length ? open("guardrails", "to read", { ask, look: [...risky, ...guards] }) : done("guardrails", "no workflow and no agent setting") };
  }
  const touched = ctx.changed.filter((f) => GUARDS.test(f));
  return { check: touched.length ? open("guardrails", "to read", { ask, look: [...risky, ...touched] }) : done("guardrails", "none changed since the base") };
}

const CONFIG = {
  "action-not-pinned": "Pin it to its full commit SHA, with the version in a comment: a tag can be moved.",
  "git-token-kept": "persist-credentials: false, unless this job pushes with git.",
  "tool-without-version": "Give it a fixed version: the next run would take whatever is published by then.",
  "outside-code-with-rights": "Never check out the code of a pull request in a workflow that has the repository's rights: use pull_request.",
  "text-run-as-command": "Pass it through env: and use the shell variable, in quotes.",
  "no-permissions": "permissions: contents: read at the top, more only in the job that needs it.",
  "no-waiting-period": "Put the waiting period back: a malicious version is usually removed within hours or days.",
  "install-scripts-open": "Name the few packages that may run a script when they are installed.",
  "hidden-characters": "Remove it, and read the line again: what it says may not be what you see.",
};

function checkConfig(ctx) {
  const { sha, from, delta, info } = ctx;
  // Each side with its own packages and its own lockfile of actions: removing one can open what it covered.
  const around = (i) => ({ deps: new Set(i.manifests.flatMap((m) => m.names)), locked: i.files.includes(".github/workflows/actions.lock") });
  const head = around(info), before = delta && around(describe(from));
  const suspects = new Set(zsplit(git(["grep", "-l", "-z", "-I", "-F", ...HIDDEN_BYTES.flatMap((c) => ["-e", c]), sha, "--", ":(top)"], { ok: true })).map((f) => f.slice(sha.length + 1)));
  const flaws = (ref, f, side, has = () => true) => {
    const isConfig = isWorkflow(f) || isAction(f), text = isConfig || GUARDS.test(f) || isPolicy(f) || has(f) ? show(ref, f) : null;
    if (!text) return [];
    return [...(isConfig ? workflowFlaws(text, { ...side, action: isAction(f) }) : GUARDS.test(f) ? looseServers(text) : []), ...(isPolicy(f) ? policyFlaws(text) : []), ...hiddenCharacters(f, text)];
  };
  const groups = new Map();
  for (const f of info.files.filter((x) => (inScope(ctx, x) || isWorkflow(x) || isAction(x)) && !/(^|\/)node_modules\//.test(x))) {
    const now = flaws(sha, f, head, (x) => suspects.has(x));
    // What the same file already had on the base is not this change's doing, unless it became worse.
    const known = now.length && delta ? flaws(from, f, before) : [];
    for (const x of now) {
      const k = known.findIndex((b) => b.rule === x.rule && b.detail === x.detail && SEVERITIES.indexOf(b.severity) <= SEVERITIES.indexOf(x.severity));
      if (k >= 0) { known.splice(k, 1); continue; }
      const key = `${f}:${x.rule}:${x.severity}`;
      if (!groups.has(key)) groups.set(key, { ...x, file: f, details: [] });
      groups.get(key).details.push(x.detail);
    }
  }
  const findings = [...groups.values()].map((g) => {
    const details = [...new Set(g.details)].sort();
    return { id: `${g.rule}-${hash(`${g.file}:${g.details.length}:${details}`).slice(0, 6)}`, check: "configuration", severity: g.severity, at: `${g.file}:${g.line}`, evidence: `git show: ${list(details, 5)}${g.details.length > 1 ? ` (${g.details.length} times)` : ""}`, fix: CONFIG[g.rule] };
  });
  return { check: done("configuration", `workflows, package manager, MCP servers, hidden characters: ${findings.length} found`), findings };
}

// A setting of the repository is not in the commit: it is read on GitHub, never changed.
function checkGitHub(ctx) {
  const ask = "GitHub protects the default branch and nobody bypasses it; secret scanning, push protection and Dependabot are on where the plan has them; version tags and releases cannot change (security-playbook.md §1).";
  const settle = (why, extra) => open("github-settings", why, { ask, sensitive: false, ...extra });
  const repo = ctx.opts.repo ?? repoOf(git(["remote", "get-url", "origin"], { ok: true }));
  if (!repo) return { check: settle("no GitHub repository found (--repo owner/name)") };
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) refuse("--repo must look like owner/name");
  const r = githubSettings(repo, { hasPolicy: ctx.info.files.some((f) => /^(\.github\/|docs\/)?SECURITY\.md$/i.test(f)) });
  if (r.why) return { check: settle(r.why) };
  const findings = r.findings.map((f) => ({ id: `github-${f.key.toLowerCase().replace(/[^a-z]+/g, "-")}`, check: "github-settings", severity: f.severity, at: "GitHub settings", evidence: `gh api: ${f.problem}`, fix: f.fix }));
  return { check: r.unread.length ? settle(`not readable with this access: ${r.unread.join(", ")}`) : done("github-settings", `${r.right.length} right, ${findings.length} to fix`), findings };
}

const PUBLIC_NAME = /^(NEXT_PUBLIC|EXPO_PUBLIC|VITE|PUBLIC|NUXT_PUBLIC|GATSBY|REACT_APP)_/;
const EXAMPLE = /\.(example|sample|template|dist|defaults?)$/;
// Names of the variables of a .env file whose value could be a real secret.
export function suspectVariables(text, example) {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
    if (!m || PUBLIC_NAME.test(m[1])) return [];
    const value = m[2].replace(/^(["'])(.*)\1.*$/, "$2").replace(/\s+#.*$/, "").trim();
    if (!value || value.startsWith("#") || value.startsWith("encrypted:")) return [];
    if (/^(true|false|\d{1,6}|(https?:\/\/)?(localhost|127\.0\.0\.1)[^@]*)$/i.test(value)) return [];
    if (/^[<{[$].*|x{3,}|\.{3}|…|your|change.?me|example|placeholder|dummy|replace|todo/i.test(value)) return [];
    if (example && !/secret|token|key|passw|private|credential|dsn|_url$/i.test(m[1])) return [];
    return [m[1]];
  });
}

function checkEnvFiles(ctx) {
  const { sha, info, root } = ctx;
  const findings = [];
  for (const f of info.files.filter((x) => inScope(ctx, x) && /^\.env($|\.)/.test(basename(x)) && !/(^|\/)node_modules\//.test(x))) {
    const example = EXAMPLE.test(f), names = suspectVariables(show(sha, f) ?? "", example);
    if (example && !names.length) continue;
    findings.push({ id: `env-${hash(f).slice(0, 6)}`, check: "env-files", severity: names.length ? "high" : "low", at: f,
      evidence: names.length ? `git show: ${list(names)} ${names.length > 1 ? "have" : "has"} a value (not shown)` : "git ls-tree: tracked by Git, public or empty values only",
      fix: names.length ? "A real value: tell the owner, replace the key, stop tracking the file. An example file keeps empty values." : "Track only .env.example." });
  }
  const dirs = [...new Set(["", ...info.manifests.map((m) => posix.dirname(m.file)).filter((d) => d !== ".")])];
  const exposed = dirs.flatMap((d) => [".env", ".env.local"].map((e) => posix.join(d, e))).filter((f) => !info.files.includes(f) && git(["-C", root, "-c", "core.excludesFile=", "check-ignore", "-q", f], { ok: true }) === null);
  if (exposed.length && info.types.length && inScope(ctx, ".gitignore")) findings.push({ id: "env-not-ignored", check: "env-files", severity: "medium", at: ".gitignore", evidence: `git check-ignore: ${list(exposed, 4)} not ignored`, fix: "Add .env* to .gitignore, with !.env.example." });
  return { check: done("env-files", `${findings.length} found`), findings };
}

const HEADERS = { CSP: "[Cc]ontent-[Ss]ecurity-[Pp]olicy|contentSecurityPolicy", HSTS: "[Ss]trict-[Tt]ransport-[Ss]ecurity", framing: "[Xx]-[Ff]rame-[Oo]ptions|frame-ancestors", "X-Content-Type-Options": "[Xx]-[Cc]ontent-[Tt]ype-[Oo]ptions", "Referrer-Policy": "[Rr]eferrer-[Pp]olicy" };
// Where a host or a server reads its headers. A name in a test or a page of text proves nothing.
const HOSTING = /(^|\/)(_headers|_worker\.[jt]s|vercel\.(json|ts)|netlify\.toml|firebase\.json|staticwebapp\.config\.json|wrangler\.(toml|jsonc?)|Caddyfile|\.htaccess|(next|nuxt|astro|svelte|vite)\.config\.\w+|(middleware|proxy)\.[jt]s|[\w.-]*nginx[\w.-]*|[\w.-]+\.conf)$/;
function headers(ctx) {
  const files = ctx.info.files.filter((f) => HOSTING.test(f) && !isNoise(f) && !/(^|\/)(tests?|__tests__)\//.test(f));
  const text = files.map((f) => show(ctx.sha, f) ?? "").join("\n").split("\n").filter((l) => !/^\s*(#|\/\/|\/?\*(?!\s*$|\/?$))/.test(l)).join("\n");
  const missing = Object.keys(HEADERS).filter((h) => !new RegExp(HEADERS[h]).test(text));
  const where = files.length ? `in ${list(files, 4)}` : "no hosting configuration in the repository";
  if (!ctx.info.light) return { note: !files.length ? where : missing.length ? `${where}: no ${missing.join(", ")}` : `${where}: all five names appear; read their values` };
  // The host may set them in its own dashboard: nobody knows from here.
  if (!files.length) return { check: open("web-headers", where, { ask: REVIEWS.find((c) => c.id === "web-headers").ask, sensitive: false }) };
  return { check: done("web-headers", missing.length ? `not found ${where}: ${missing.join(", ")}` : `the five headers are named ${where}`),
    findings: missing.length ? [{ id: "web-headers-missing", check: "web-headers", severity: "medium", at: files[0], evidence: `git show: no ${missing.join(", ")} ${where}`, fix: "Set them there, unless the host already does." }] : [] };
}

// Tables, functions, views and policies that deserve a look first. Hints, not findings:
// a later migration, or a schema that is not exposed, can make them right.
export function sqlHints(files) {
  const text = files.map(([, t]) => t.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")).join(";\n");
  const name = (s) => s.replace(/"/g, "").toLowerCase().replace(/^public\./, "");
  const all = (re) => [...text.matchAll(re)].map((m) => name(m[1]));
  const id = '((?:"?\\w+"?\\.)?"?\\w+"?)';
  const secured = new Set(all(new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${id}\\s+(?:enable|force)\\s+row\\s+level\\s+security`, "gi")));
  const dropped = new Set(all(new RegExp(`drop\\s+table\\s+(?:if\\s+exists\\s+)?${id}`, "gi")));
  const tables = [...new Set(all(new RegExp(`create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${id}`, "gi")))].filter((t) => !t.includes(".") && !secured.has(t) && !dropped.has(t));
  const functions = text.split(/(?=create\s+(?:or\s+replace\s+)?function)/i).filter((s) => /^create/i.test(s)).flatMap((s) => {
    const quote = s.match(/\$\w*\$/)?.[0];
    const end = quote ? s.indexOf(quote, s.indexOf(quote) + quote.length) : -1;
    const head = end < 0 ? s : s.slice(0, s.indexOf(quote)) + s.slice(end).split(";")[0];
    return /security\s+definer/i.test(head) && !/set\s+search_path/i.test(head) ? [name(s.match(new RegExp(`function\\s+${id}`, "i"))?.[1] ?? "?")] : [];
  });
  const views = [...text.matchAll(new RegExp(`create\\s+(?:or\\s+replace\\s+)?view\\s+${id}([^;]*?)\\bas\\b`, "gi"))].filter((m) => !/security_invoker/i.test(m[2])).map((m) => name(m[1]));
  const policies = [...text.matchAll(/create\s+policy\s+("[^"]+"|\w+)([^;]*)/gi)].filter((m) => !/for\s+select/i.test(m[2]) && /(using|check)\s*\(\s*true\s*\)/i.test(m[2])).map((m) => name(m[1]));
  return { tables, functions: [...new Set(functions)], views: [...new Set(views)], policies: [...new Set(policies)] };
}

// Supabase is retiring its two older keys: said once, never blocking.
function checkLegacyKeys(ctx) {
  const uses = ctx.info.supabase || ctx.info.manifests.some((m) => m.names.some((n) => n.startsWith("@supabase/")));
  const at = uses ? grep(ctx.sha, "SUPABASE_(ANON|SERVICE_ROLE)_KEY|SUPABASE_[A-Z_]*ANON_KEY", ctx.delta ? ctx.changed.filter((f) => !isNoise(f)) : undefined) : [];
  return { check: done("older-keys", !uses ? "no Supabase" : at.length ? "the older anon or service_role keys are still named" : "none named"),
    findings: at.length ? [{ id: "supabase-older-keys", check: "older-keys", severity: "low", at: at[0], evidence: `git grep: ${at.length} line${at.length > 1 ? "s" : ""} name the anon or service_role key`, fix: "Plan the move to the publishable and secret keys (security-playbook.md §4), before Supabase removes these." }] : [] };
}

const asked = (info) => REVIEWS.filter((c) => c.types.some((t) => info.types.includes(t)) && (!c.supabase || info.supabase) && !info.light);
function reviews(ctx) {
  const { sha, from, delta, info, changed } = ctx;
  const sql = info.types.includes("backend") ? sqlHints(info.used.filter((f) => /\.sql$/i.test(f)).sort().map((f) => [f, show(sha, f) ?? ""])) : null;
  const first = sql && {
    "database-access": [...sql.tables.map((t) => `table ${t}: no "enable row level security"`), ...sql.policies.map((p) => `policy ${p}: write rule is "true"`)],
    "database-functions": sql.functions.map((f) => `function ${f}: SECURITY DEFINER without search_path`),
    "database-views": sql.views.map((v) => `view ${v}: no security_invoker`),
  };
  const out = [], untouched = [];
  const touched = changed.filter((f) => !isNoise(f));
  for (const c of asked(info)) {
    const paths = (delta ? touched : info.used).filter((f) => c.path?.test(f));
    const lines = c.code ? grep(sha, c.code, delta ? touched : undefined) : [];
    // Removing a protection matters as much as adding code: what the files held before counts too.
    if (delta && !paths.length && !lines.length && !(c.code && grep(from, c.code, touched).length)) { untouched.push(c.id); continue; }
    const extra = c.id === "web-headers" ? [headers(ctx).note] : [];
    out.push(open(c.id, "to read", { ask: c.ask, sensitive: !c.minor, look: [...(first?.[c.id] ?? []), ...extra, ...paths, ...lines] }));
  }
  if (delta) out.unshift(open("change", "to read", { ask: "Read the whole change as an attacker would: what does it let someone do that they could not do before? Cover the files that no other check names.", look: touched }));
  if (!info.types.length) out.unshift(open("project-type", "no known project type found", { ask: "Say what this project is with --types, or record what was read instead." }));
  return { out, untouched };
}

// --- Accepted risks ---------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);
export function parseRisks(text) {
  // What a comment hides does not count, even when the comment is never closed.
  const shown = (text ?? "").split("<!--").map((part, i) => (i === 0 ? part : part.includes("-->") ? part.slice(part.indexOf("-->") + 3) : "")).join(" ");
  const section = shown.split(/^#{1,6}\s+/m).find((s) => /^accepted risks\s*$/im.test(s.split("\n")[0]));
  const rows = (section ?? "").split("\n").filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|").replace(/^`(.*)`$/, "$1")));
  if (rows.length < 3) return [];
  const col = (re) => rows[0].findIndex((h) => re.test(h));
  const at = { id: col(/^(finding|id)\b/i), why: col(/^why|reason/i), limit: col(/^limit/i), scope: col(/applies/i), expires: col(/^expir/i), words: col(/owner/i) };
  return rows.slice(2).filter((r) => r.some((c) => c && c !== "…")).map((r) => {
    const get = (k) => (at[k] < 0 || r[at[k]] === "…" ? "" : r[at[k]] ?? "");
    const risk = { id: get("id") || r[0], why: get("why"), limit: get("limit"), scope: get("scope").replace(/^v(?=\d)/, ""), expires: get("expires"), words: get("words") };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(risk.expires) && new Date(`${risk.expires}T00:00:00Z`);
    const valid = day && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === risk.expires;
    const lacks = [!get("id") && "finding", !risk.why && "reason", !risk.limit && "limit", !(SHA.test(risk.scope) || /^\d+\.\d+\.\d+/.test(risk.scope)) && "commit or version", !valid && "expiry date", !risk.words && "owner's words"].filter(Boolean);
    return { ...risk, state: lacks.length ? "incomplete" : risk.expires < today() ? "expired" : "valid", lacks };
  });
}

// --- One run ----------------------------------------------------------------

function options(argv) {
  const opts = {}, args = [];
  const known = ["sha", "stage", "base", "version", "types", "visibility", "out", "risks-file", "risks-at", "gitleaks", "osv", "repo", "evidence", "severity", "at", "fix"];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { args.push(a); continue; }
    if (!known.includes(a.slice(2))) refuse(`unknown option ${a}`);
    if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) refuse(`${a} needs a value`);
    opts[a.slice(2)] = argv[++i];
  }
  return { opts, args };
}

function place() {
  const root = git(["rev-parse", "--show-toplevel"]).trim();
  process.chdir(root);
  const gitDir = resolve(root, git(["rev-parse", "--git-common-dir"]).trim());
  const work = join(gitDir, "pilot-security-gate"); // never committed, shared by the worktrees
  mkdirSync(work, { recursive: true });
  return { root, gitDir, work };
}
const commit = (sha, what) => {
  if (!SHA.test(sha ?? "")) refuse(`${what} must be a full 40-character commit SHA`);
  if (git(["cat-file", "-e", `${sha}^{commit}`], { ok: true }) === null) refuse(`${what} ${sha} is not in this clone: fetch it first`);
};

// The commit, and only it, is in front of us.
function context(opts) {
  const { sha, stage, base = null } = opts;
  if (!STAGES.includes(stage)) refuse(`--stage must be one of ${STAGES.join(", ")}`);
  commit(sha, "--sha");
  if (base) commit(base, "--base");
  if (stage === "pr" && !base) refuse("--stage pr needs --base, the commit the pull request is compared with");
  const where = place();
  const head = git(["rev-parse", "HEAD"]).trim();
  if (head !== sha) refuse(`this checkout is at ${head}, not at ${sha}. Use a separate one: git worktree add --detach <folder> ${sha}`);
  const dirty = zsplit(git(["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"])).map((l) => l.slice(3)).filter((f) => !isTracking(f));
  if (dirty.length) refuse(`the working copy has changes that are not in ${sha.slice(0, 7)}: ${list(dirty, 5)}. Commit them, or use a separate checkout.`);

  const extra = (opts.types ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = extra.find((t) => !TYPES.includes(t));
  if (unknown) refuse(`unknown type ${unknown}: ${TYPES.join(", ")}`);
  const info = describe(sha, extra);
  const sources = readVersion(sha, info.files);
  const version = (opts.version ?? sources[0]?.version ?? null)?.replace(/^v/, "") ?? null;
  if (version && !/^\d+\.\d+\.\d+[0-9A-Za-z.+-]*$/.test(version)) refuse("--version must look like 1.2.3");

  // The candidate that the pilot wrote down, wherever the version folder is.
  if (stage !== "pr" && version) for (const dir of new Set([where.root, dirname(where.gitDir)])) {
    const file = join(dir, "docs/versions", `v${version}`, "PILOT.md");
    const noted = existsSync(file) && readFileSync(file, "utf8").match(/^Candidate SHA:\s*`?([0-9a-f]{7,40})\b/m)?.[1];
    if (!noted || sha.startsWith(noted)) continue;
    const full = git(["rev-parse", "--verify", "-q", `${noted}^{commit}`], { ok: true })?.trim();
    if (!full || codeId(full) !== codeId(sha)) refuse(`the candidate of v${version} in PILOT.md is ${noted}, not ${sha.slice(0, 7)}`);
  }
  const delta = stage === "pr";
  // Three dots, like the pull request page: what the base gained meanwhile is not part of the change.
  // Every "was it there before" is asked at that same point, where the two histories split.
  const from = base ? git(["merge-base", base, sha]).trim() : null;
  const changed = base ? zsplit(git(["diff", "--name-only", "-z", "--no-renames", `${base}...${sha}`])) : [];
  const code = codeId(sha);
  // What was read in a pull request is one change; it does not stand for the whole product.
  const results = join(where.work, `results-${code.slice(0, 16)}-${delta ? base.slice(0, 12) : "whole"}.json`);
  return { ...where, opts, sha, stage, base, from, delta, info, sources, version, changed, code, results };
}
const load = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { checks: {}, withdrawn: [] });

function acceptedRisks(ctx) {
  // The change under review cannot carry its own exception, not even in an earlier commit.
  if (ctx.delta && ctx.opts["risks-at"]) refuse("on a pull request, exceptions are read at --base only: once one is merged there, pass the new commit of the base");
  const at = ctx.opts["risks-at"] ?? (ctx.delta ? ctx.base : ctx.sha);
  if (ctx.opts["risks-at"]) commit(at, "--risks-at");
  const applies = (r) => r.state === "valid" && (r.scope === ctx.sha || (ctx.version !== null && r.scope === ctx.version));
  return { at, rows: parseRisks(show(at, ctx.opts["risks-file"] ?? "docs/SECURITY.md")), applies };
}

const SCANS = ["secrets", "dependencies"];

function evaluate(ctx) {
  const auto = [checkSecrets, checkDependencies, checkLockfiles, checkNewPackages, checkGuards, checkEnvFiles, checkConfig, checkLegacyKeys, ...(ctx.delta ? [] : [checkGitHub])].map((f) => f(ctx));
  if (ctx.info.light) auto.push(headers(ctx));
  const { out, untouched } = reviews(ctx);
  const checks = [...auto.map((a) => a.check), ...out];
  const findings = auto.flatMap((a) => a.findings ?? []);
  const { checks: recorded, withdrawn } = load(ctx.results);
  for (const [id, r] of Object.entries(recorded)) {
    const by = r.sha === ctx.sha ? "" : ` (same code, read at ${r.sha.slice(0, 7)})`;
    // A recorded finding counts until it is fixed, withdrawn or accepted, even when this run no longer asks for the reading.
    findings.push(...r.findings.map((f) => ({ ...f, check: id })));
    const c = checks.find((x) => x.id === id);
    // These two are read against a base: a reading against another base did not show the same list.
    const otherBase = ["new-packages", "guardrails"].includes(id) && r.base && r.base !== ctx.base;
    // Something seen by hand does not replace a scan that did not run.
    const noScan = SCANS.includes(id) && r.findings.length > 0;
    const otherHistory = id === "secrets" && !nothingBetween(r.sha, ctx.sha);
    if (c?.status === "not_verified" && otherHistory && !r.findings.length) c.result += `; the scan at ${r.sha.slice(0, 7)} did not cover the commits since`;
    else if (c?.status === "not_verified" && otherBase && !r.findings.length) c.result = `read against ${r.base.slice(0, 7)}, not this base`;
    else if (c?.status === "not_verified" && !noScan) Object.assign(c, { status: "done", result: r.findings.length ? `${r.findings.length} found${by}` : `${r.status === "pass" ? "passed" : "not applicable"}: ${r.evidence}${by}` });
    else if (c && r.findings.length) c.result += `; ${r.findings.length} found by reading${by}`;
  }
  const risks = acceptedRisks(ctx);
  const accepted = [], left = [];
  for (const f of findings) {
    const risk = risks.rows.find((r) => r.id === f.id && risks.applies(r));
    if (risk) accepted.push({ ...f, risk }); else left.push(f);
  }
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, left.filter((f) => f.severity === s).length]));
  const missing = checks.filter((c) => c.status === "not_verified");
  counts.not_verified = missing.length;
  const verdict = counts.blocking || counts.high ? "blocked" : missing.some((c) => c.sensitive) ? "needs_review" : accepted.length ? "pass_with_accepted_risks" : "pass";
  left.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const unused = risks.rows.filter((r) => !accepted.some((a) => a.risk === r) && r.state !== "valid");
  return { checks, findings: left, accepted, withdrawn, untouched, counts, missing, verdict, unused, risksAt: risks.at };
}

const LABEL = { pass: "pass", pass_with_accepted_risks: "pass with accepted risks", needs_review: "needs review", blocked: "blocked" };
const cell = (s) => mask(s).replace(/\s*\n\s*/g, " ");
const COUNTS = (c) => `${SEVERITIES.map((s) => `${c[s]} ${s}`).join(" · ")} · ${c.not_verified} not verified`;

function reportText(ctx, r, date, full) {
  const what = ctx.delta ? `PR, compared with ${ctx.base.slice(0, 7)}` : ctx.version ? `v${ctx.version}` : "no version";
  const lines = [`# Security gate · ${ctx.stage} · ${what} · ${ctx.sha} · ${date.slice(0, 10)}`, "", `**Verdict**: ${LABEL[r.verdict]}`, "",
    `**Project type**: ${ctx.info.types.join(", ") || "unknown"}${ctx.info.light ? " (static, light check)" : ""}`, "", `**Count**: ${COUNTS(r.counts)}`, ""];
  if (!full) return [...lines, "This repository may be read by people outside the project: the details are not published here.", ""].join("\n");
  const section = (title, items) => { if (items.length) lines.push(`## ${title}`, "", ...items.map((i) => `- ${cell(i)}`), ""); };
  section("Checks", r.checks.map((c) => `${c.id} · ${c.status === "done" ? "done" : "not verified"} · ${c.result}`));
  section("Findings", r.findings.map((f) => `${f.id} · ${f.severity} · ${f.at} · ${f.evidence} · ${f.fix}`));
  section("Accepted risks", r.accepted.map((f) => `${f.id} · ${f.severity} · ${f.at} · "${f.risk.words}" · until ${f.risk.expires} · limit: ${f.risk.limit}`));
  section("Not checked", [...r.missing.map((c) => `${c.id} · ${c.ask ?? c.result}${c.ask && c.result !== "to read" ? ` (${c.result})` : ""}`),
    ...(r.untouched.length ? [`Outside this change, so not read: ${r.untouched.join(", ")}`] : [])]);
  section("Withdrawn findings", r.withdrawn.map((w) => `${w.id} · ${w.severity} · ${w.at} · ${w.why}`));
  section("Exceptions that do not count", r.unused.map((x) => `${x.id}: ${x.state}${x.lacks.length ? ` (no ${x.lacks.join(", no ")})` : ` since ${x.expires}`}`));
  if (r.accepted.length) lines.push(`Accepted risks read at commit ${r.risksAt}.`, "");
  return lines.join("\n");
}

function run(opts) {
  const visibility = opts.visibility ?? "public";
  if (!["private", "public"].includes(visibility)) refuse("--visibility must be private or public");
  const ctx = context(opts);
  let out = opts.out ?? (ctx.version && existsSync(join(ctx.root, "docs/versions")) ? `docs/versions/v${ctx.version}/security` : "docs/security/gates");
  out = relative(ctx.root, resolve(ctx.root, out)) || ".";
  if (out.startsWith("..") || isAbsolute(out)) refuse("--out must be a folder of this repository");
  const r = evaluate(ctx);
  const date = new Date().toISOString();
  const name = `SECURITY-GATE-${ctx.stage}-${ctx.sha.slice(0, 7)}`;
  const inRepo = !ctx.delta; // a pull request has no version folder: its summary goes in the PR
  const full = reportText(ctx, r, date, true);
  const isPublic = visibility === "public";
  const report = inRepo ? posix.join(out.split("\\").join("/"), `${name}.md`) : null;
  const marker = {
    schema: 1, kind: "pilot-security-gate", stage: ctx.stage, version: ctx.version, sha: ctx.sha, base_sha: ctx.base, project_types: ctx.info.types, verdict: r.verdict, counts: r.counts,
    accepted_risks: r.accepted.map((f) => (isPublic ? { expires: f.risk.expires } : { id: f.id, severity: f.severity, applies_to: f.risk.scope, expires: f.risk.expires })),
    report, checked_at: date,
  };
  const save = (dir, text) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, `${name}.md`), text); writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(marker, null, 2)}\n`); };
  save(ctx.work, full);
  if (inRepo) save(join(ctx.root, out), isPublic ? reportText(ctx, r, date, false) : full);

  const say = [`Security gate · ${ctx.stage} · ${ctx.sha.slice(0, 7)}: ${LABEL[r.verdict]}`, COUNTS(r.counts)];
  for (const f of r.findings) say.push(`✗ ${f.severity} · ${f.id} · ${f.at} · ${f.evidence}`);
  if (r.missing.length) say.push("", "Not verified. Read each one, then record what you saw:");
  for (const c of r.missing) say.push(`? ${c.id} · ${c.ask ?? c.result}${c.ask && c.result !== "to read" ? ` (${c.result})` : ""}`, ...(c.look?.length ? [`    look at: ${list(c.look)}`] : []));
  if (r.missing.length) say.push(`  node ${relative(ctx.root, process.argv[1])} record <check> pass --evidence "…" --sha ${ctx.sha} --stage ${ctx.stage}${ctx.base ? ` --base ${ctx.base}` : ""}, then run again`);
  const seen = new Set(ctx.sources.map((s) => s.version));
  if (seen.size > 1 && !opts.version && !ctx.delta) say.push("", `! versions disagree (${ctx.sources.map((s) => `${s.file} ${s.version}`).join(", ")}): used ${ctx.version}, --version corrects it`);
  say.push("", `Full report, not committed: ${join(ctx.work, `${name}.md`)}`);
  if (inRepo) say.push(`${isPublic ? "Verdict and figures only (--visibility private for the details)" : "Report"}: ${report}`);
  console.log(say.map((l) => mask(l)).join("\n"));
  return EXIT[r.verdict];
}

function record(opts, [id, status]) {
  const evidence = mask(opts.evidence ?? "").trim();
  if (!["pass", "not-applicable", "finding", "clear"].includes(status)) refuse("record <check> pass | not-applicable | finding | clear");
  if (!evidence) refuse("--evidence is needed: the command or the file read, and what it showed");
  const ctx = context(opts);
  // Only what the script leaves open can be filled by hand: a scanner's result cannot be rewritten.
  const known = [...SCANS, "new-packages", "guardrails", ...(ctx.delta ? ["change"] : ["github-settings"]), ...(ctx.info.types.length ? [] : ["project-type"]), ...(ctx.info.light ? ["web-headers"] : []), ...asked(ctx.info).map((c) => c.id)];
  if (SCANS.includes(id) && status === "not-applicable") refuse(`${id} is a scan: it always applies. Install the scanner, or record "pass" with the link to its run in CI`);
  const data = load(ctx.results), old = data.checks[id];
  // What was recorded can always be withdrawn, even if this run no longer asks for that reading.
  if (!known.includes(id) && !(status === "clear" && old)) refuse(`no open check "${id}" at this stage: ${known.join(", ")}`);
  if (SCANS.includes(id) && status === "pass" && !/https:\/\/\S+/.test(evidence)) refuse(`${id} is a scan: --evidence needs the link to its run on this commit, in CI for example`);
  if (status === "clear") {
    if (!old) refuse(`nothing recorded for ${id}`);
    data.withdrawn.push(...old.findings.map((f) => ({ id: f.id, severity: f.severity, at: f.at, why: evidence })));
    delete data.checks[id];
  } else if (status === "finding") {
    if (!SEVERITIES.includes(opts.severity)) refuse(`--severity must be one of ${SEVERITIES.join(", ")}`);
    if (!opts.at || !opts.fix) refuse("a finding needs --at <file:line or setting> and --fix \"<recommendation>\"");
    const f = { id: `${id}-${hash(`${opts.severity}:${opts.at}:${evidence}`).slice(0, 8)}`, severity: opts.severity, at: mask(opts.at), evidence, fix: mask(opts.fix) };
    data.checks[id] = { status, evidence, sha: ctx.sha, base: ctx.base, findings: [...(old?.findings ?? []).filter((x) => x.id !== f.id), f] };
    console.log(`recorded ${f.id}`);
  } else {
    if (old?.findings.length) refuse(`${id} has findings: fix them in a new commit, or withdraw them with "clear" and the reason`);
    data.checks[id] = { status, evidence, sha: ctx.sha, base: ctx.base, findings: [] };
  }
  writeFileSync(ctx.results, `${JSON.stringify(data, null, 2)}\n`);
  if (status !== "finding") console.log(`${id}: ${status}`);
  return 0;
}

function status(opts) {
  commit(opts.sha, "--sha");
  if (opts.stage && !STAGES.includes(opts.stage)) refuse(`--stage must be one of ${STAGES.join(", ")}`);
  const { root, work } = place();
  const stages = opts.stage ? [opts.stage] : STAGES.slice(1);
  const names = zsplit(git(["ls-files", "-z", "-co", "--exclude-standard"])).filter((f) => /(^|\/)SECURITY-GATE-[a-z-]+-[0-9a-f]{7}\.json$/.test(f)).map((f) => join(root, f));
  for (const s of stages) for (const f of zsplit(git(["ls-tree", "-r", "-z", "--full-tree", "--name-only", opts.sha])).filter(isTracking)) if (f.endsWith(".json") && f.includes(`SECURITY-GATE-${s}-`)) names.push({ text: show(opts.sha, f) });
  const local = readdirSync(work).filter((f) => /^SECURITY-GATE-.*\.json$/.test(f)).map((f) => join(work, f));
  const code = codeId(opts.sha);
  const markers = [...names, ...local].map((f) => parse(typeof f === "string" ? (existsSync(f) ? readFileSync(f, "utf8") : "") : f.text))
    .filter((m) => m?.kind === "pilot-security-gate" && m.schema === 1 && stages.includes(m.stage) && Object.hasOwn(EXIT, m.verdict) && SHA.test(m.sha ?? "") && (m.sha === opts.sha || (codeId(m.sha) === code && nothingBetween(m.sha, opts.sha))))
    .sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));
  const m = markers[0];
  if (!m) { console.log(`✗ ${opts.sha.slice(0, 7)}: no security gate on this code (${stages.join(", ")})`); return 1; }
  const over = (m.accepted_risks ?? []).filter((r) => !(r.expires >= today()));
  console.log(`${EXIT[m.verdict] || over.length ? "✗" : "✓"} ${opts.sha.slice(0, 7)}: ${LABEL[m.verdict]} · ${m.stage} · checked on ${String(m.checked_at).slice(0, 10)}${m.sha === opts.sha ? "" : ` at ${m.sha.slice(0, 7)}, same code`}${over.length ? ` · ${over.length} accepted risk(s) expired since: run the gate again` : ""}`);
  return over.length ? 1 : EXIT[m.verdict];
}

function risks(opts) {
  place();
  const at = opts.sha ?? git(["rev-parse", "HEAD"]).trim();
  commit(at, "--sha");
  const rows = parseRisks(show(at, opts["risks-file"] ?? "docs/SECURITY.md"));
  for (const r of rows) console.log(mask(`${r.state === "valid" ? "✓" : "✗"} ${r.id} · ${r.scope || "?"} · ${r.state}${r.lacks.length ? ` (no ${r.lacks.join(", no ")})` : ` · ${r.expires}`}`));
  if (!rows.length) console.log("✓ no accepted risk");
  return rows.some((r) => r.state !== "valid") ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { opts, args: [command, ...args] } = options(process.argv.slice(2));
    const commands = { run: () => run(opts), record: () => record(opts, args), status: () => status(opts), risks: () => risks(opts) };
    if (!Object.hasOwn(commands, command ?? "")) refuse("usage: security-gate.mjs run | record | status | risks (options at the top of this file)");
    process.exitCode = commands[command]();
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    console.error(e.message);
    process.exitCode = 2;
  }
}
