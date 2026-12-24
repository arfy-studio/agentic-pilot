// The model of the dashboard: turns what GitHub and the version folder say into
// the stages, workstreams, tests and bugs the page draws. Pure functions, no I/O,
// so the live page, the shared page, the demo and the tests all use the same rules.

// ── Reading Markdown ────────────────────────────────────────────────────────

export function section(md, heading) {
  const re = new RegExp("^##\\s+(?:" + heading + ")\\b[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|$(?![\\s\\S]))", "mi");
  return (md || "").match(re)?.[1].trim() || "";
}

export function table(md) {
  const rows = (md || "").split("\n").filter((l) => l.trim().startsWith("|"));
  if (rows.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  const head = cells(rows[0]).map((h) => h.toLowerCase());
  return rows.slice(2).map(cells).filter((r) => r.some(Boolean)).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
}

// The first column whose header is, or starts with, one of the keys.
export function pick(row, ...keys) {
  for (const k of keys) if (k in row) return row[k];
  for (const k of keys) for (const h of Object.keys(row)) if (h.startsWith(k)) return row[h];
  return "";
}

const refs = (s) => [...String(s || "").matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
const plain = (s) => String(s || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "").trim();
const url = (s) => String(s || "").match(/https:\/\/[^\s)|>\]]+/)?.[0] || null;
const sha = (s) => String(s || "").match(/\b[0-9a-f]{7,40}\b/i)?.[0].toLowerCase() || "";
const sameSha = (a, b) => !!a && !!b && (a.startsWith(b) || b.startsWith(a));

// Text the owner has to read, without template placeholders and "nothing".
function meaningful(text) {
  const lines = text.split("\n").filter((l) => !/^\s*(<[^>]*>|\([^)]*\))\s*$/.test(l));
  const out = lines.join("\n").trim();
  return /^[-*\s]*(nothing|none|rien|aucun[e]?|n\/a|—|-|…)?[.\s]*$/i.test(out) ? "" : out;
}

// Issue numbers a PR text closes: "Closes #12", "fixes #3, #4", "Résout #7".
export function closingRefs(text) {
  const out = new Set();
  for (const m of text.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|r[ée]sou[dt]|ferme|corrige)\b:?\s+((?:#\d+[\s,;et&and]*)+)/gi))
    for (const n of refs(m[1])) out.add(n);
  return out;
}

// ── States ──────────────────────────────────────────────────────────────────

// Any wording used in a table (English or French) → one of six states.
export function stateOf(text) {
  const s = plain(text).toLowerCase();
  if (!s || /^(—|-|…)$/.test(s) || /\b(not (started|done|run)|to ?do|to run|next|planned|pending|pas fait|à (faire|lancer|venir)|prévu)/.test(s)) return "todo";
  if (/fail|reject|\bko\b|\bred\b|échou|echec|échec|refus|rouge/.test(s)) return "failed";
  if (/block|bloqu/.test(s)) return "blocked";
  if (/skip|n\/a|not needed|ignor|sans objet/.test(s)) return "skipped";
  if (/running|in progress|processing|in review|waiting|submitted|sent|uploading|retest|en cours|attente|soumis|envoy/.test(s)) return "running";
  if (/pass|done|\bok\b|green|live|released|published|approved|merged|complete|réussi|terminé|fait|vert|en ligne|publié|validé|fusionné/.test(s)) return "done";
  return "todo";
}

// Phase of a workstream on its lane: 0 scope, 1 build, 2 review, 3 ready, 4 merged.
export function phaseOf(text) {
  const s = plain(text).toLowerCase();
  if (/to scope|à cadrer/.test(s)) return 0;
  if (/ready to merge|prêt.* fusionner/.test(s)) return 3;
  if (/merged|done|fusionné|terminé/.test(s)) return 4;
  if (/review|fixing|relecture|correction/.test(s)) return 2;
  if (/plan ready|progress|waiting|build|plan prêt|en cours|attente/.test(s)) return 1;
  return 0;
}

// ── Tests ───────────────────────────────────────────────────────────────────

const unxml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e) =>
  ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[e.toLowerCase()] ?? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`)); return m ? unxml(m[1] ?? m[2]) : ""; };

// JUnit XML, the format every E2E tool can write (e2e, Playwright, Maestro, Detox…).
export function parseJUnit(xml, file = "") {
  const out = [];
  const known = /(?:^|[^a-z])(ios|ipados|android|web|macos|watchos)(?:[^a-z]|$)/i;
  const reportSha = attr(xml.match(/<property\s[^>]*name=["'](?:sha|commit)["'][^>]*>/i)?.[0] || "", "value") || file.match(/(?:^|[-_.])([0-9a-f]{7,40})\.xml$/i)?.[1] || "";
  let suite = "";
  for (const m of xml.matchAll(/<testsuite\s[^>]*>|<testcase\s(?:[^>"']|"[^"]*"|'[^']*')*?(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
    if (m[0].startsWith("<testsuite")) { suite = attr(m[0], "name"); continue; }
    const tag = m[0].match(/^<testcase\s(?:[^>"']|"[^"]*"|'[^']*')*>/)[0], body = m[1] || "";
    const bad = body.match(/<(failure|error)\b(?:[^>"']|"[^"]*"|'[^']*')*?(?:\/>|>([\s\S]*?)<\/\1>)/);
    out.push({
      title: attr(tag, "name"), area: suite || attr(tag, "classname"),
      platform: `${file} ${suite}`.match(known)?.[1] || "",
      status: bad ? "failed" : /<skipped\b/.test(body) ? "skipped" : "passed",
      seconds: Number(attr(tag, "time")) || 0, sha: reportSha.toLowerCase(),
      message: bad ? (attr(bad[0], "message") || unxml(bad[2] || "")).trim().split("\n")[0].slice(0, 240) : "",
    });
  }
  return out;
}

const TEST_STATE = { done: "passed", failed: "failed", running: "running", blocked: "blocked", skipped: "skipped", todo: "todo" };
const WORST = ["failed", "blocked", "running", "todo", "stale", "passed", "skipped"];

// One list of tests from the acceptance cases, the TESTS.md table and the JUnit reports.
// For the same SHA a report wins over the table; a result on another SHA than the candidate is stale.
export function collectTests({ cases = "", results = "", reports = [], candidate = "" }) {
  const items = [];
  const find = (id, platform) => items.find((t) => t.id && t.id.toLowerCase() === id.toLowerCase() && (!platform || !t.platform || t.platform.toLowerCase() === platform.toLowerCase()));
  for (const [md, isResult] of [[cases, false], [results, true]]) {
    for (const r of table(md)) {
      const id = plain(pick(r, "id", "#")), title = plain(pick(r, "case", "test", "title", "cas", "titre")), platform = plain(pick(r, "platform", "plateforme"));
      if (!id && !title) continue;
      const row = {
        id, title: title || id, platform, area: plain(pick(r, "area", "journey", "zone", "parcours")), mode: plain(pick(r, "mode")),
        severity: plain(pick(r, "severity", "gravité", "sévérité")).toUpperCase(), status: TEST_STATE[stateOf(pick(r, "state", "status", "result", "état", "résultat"))],
        sha: sha(pick(r, "sha", "commit")), bug: refs(pick(r, "bug", "ticket", "issue"))[0] || null, message: plain(pick(r, "note", "message", "remarque")), seconds: 0,
      };
      const seen = isResult && id && find(id, platform);
      if (!seen) { items.push(row); continue; }
      for (const [k, v] of Object.entries(row)) if (v) seen[k] = k === "title" && !title ? seen.title : v;
    }
  }
  // Reports of the candidate last, so they win over older ones.
  const ranked = reports.map((r) => ({ file: r.file, list: parseJUnit(r.xml, r.file) }))
    .sort((a, b) => sameSha(a.list[0]?.sha, candidate) - sameSha(b.list[0]?.sha, candidate) || a.file.localeCompare(b.file, "en", { numeric: true }));
  const isStale = (t) => ["passed", "failed"].includes(t.status) && !!candidate && !!t.sha && !sameSha(t.sha, candidate);
  const rank = (t) => WORST.indexOf(isStale(t) ? "stale" : t.status);
  const evidence = new Map(); // test → platform → its last result
  for (const { file, list } of ranked) {
    for (const r of list) {
      let hit = items.find((t) => (!t.platform || !r.platform || t.platform.toLowerCase().includes(r.platform.toLowerCase()))
        && (t.id ? new RegExp(`(^|[^\\w-])${t.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w-])`, "i").test(r.title) : t.title === r.title && t.area === r.area));
      if (!hit) items.push(hit = { id: "", mode: "Auto", severity: "", bug: null, ...r });
      // A result on the candidate, or a run in progress, is not replaced by a report of another SHA.
      const older = candidate && !sameSha(r.sha, candidate);
      if (!evidence.has(hit) && older && ((hit.status !== "todo" && sameSha(hit.sha, candidate)) || (hit.status === "running" && r.sha))) continue;
      const seen = evidence.get(hit) || Object.assign(new Map(), { signedOff: hit.status === "passed" && !isStale(hit) }), key = r.platform.toLowerCase(), last = seen.get(key);
      evidence.set(hit, seen);
      // Several results of one report for the same case: the worst counts. A later report replaces an older one.
      if (last?.file === file && rank(last) <= rank(r)) continue;
      // A report that names no platform is replaced by one of another build.
      for (const [k, v] of seen) if (k !== key && !(k && key) && v.sha !== r.sha) seen.delete(k);
      seen.set(key, { ...r, file });
      // One platform's pass does not hide another one's failure.
      const worst = [...seen.values()].sort((x, y) => rank(x) - rank(y))[0];
      Object.assign(hit, { status: worst.status, seconds: worst.seconds, sha: worst.sha, message: worst.message && seen.size > 1 && worst.platform ? `${worst.platform}: ${worst.message}` : worst.message });
    }
  }
  // A case for several platforms is passed when each of them has a result, or when TESTS.md says so.
  for (const [t, seen] of evidence) {
    const left = seen.has("") || seen.signedOff ? [] : t.platform.split(/\s*(?:[,;/+&]|\band\b|\bet\b)\s*/i).filter((p) => p && ![...seen.keys()].some((k) => p.toLowerCase().includes(k)));
    if (left.length && ["passed", "skipped"].includes(t.status) && !isStale(t)) Object.assign(t, { status: "todo", platform: left.join(", ") });
  }
  for (const t of items) if (isStale(t)) t.status = "stale";
  return items;
}

// ── The model ───────────────────────────────────────────────────────────────

const STAGES = {
  scope: { icon: "list" }, design: { icon: "palette" }, build: { icon: "code" }, review: { icon: "review" },
  tests: { icon: "flask" }, beta: { icon: "upload", match: /build|beta|testflight|staging|preview|internal/i },
  release: { icon: "rocket", match: /submi|soumission|store|production|deploy|release|publi|mise en ligne/i },
};
const SECTIONS = ["workstreams", "tests", "bugs", "issues", "activity"];
const labelled = (i, re) => (i.labels || []).some((l) => re.test(l.name || l));

export function readConfig(json) {
  let c = {};
  try { c = JSON.parse(json || "{}") || {}; } catch { /* an invalid file falls back to the defaults */ }
  const known = (list, all) => (Array.isArray(list) ? list.filter((s) => all.includes(s)) : null);
  return {
    name: typeof c.name === "string" ? c.name : "",
    icon: typeof c.icon === "string" ? c.icon : "",
    accent: /^#[0-9a-f]{6}$/i.test(c.accent || "") ? c.accent : "",
    lang: ["en", "fr"].includes(c.lang) ? c.lang : "auto",
    theme: ["light", "dark"].includes(c.theme) ? c.theme : "auto",
    sections: known(c.sections, SECTIONS) || SECTIONS,
    stages: (Array.isArray(c.stages) ? c.stages : Object.keys(STAGES)).map((s) => (typeof s === "string" ? { id: s } : s)).filter((s) => s && /^[\w-]+$/.test(s.id || "")),
    shareHide: known(c.share?.hide, SECTIONS) || ["activity"],
  };
}

export function buildModel(raw) {
  const { version, repo, issues: rawIssues, prs, pilot = "", decisions = "", releaseBranch = "" } = raw;
  const config = raw.config || readConfig();
  const byNum = new Map(rawIssues.map((i) => [i.number, i]));
  const isDone = (i) => i.state === "CLOSED" || !!i.deliveredIn;
  const isReady = (p) => !p.isDraft && p.codex?.onHead && p.codex.verdict === "favorable" && !p.checks.failed && !p.checks.pending;
  const openPRs = prs.filter((p) => p.state === "OPEN"), mergedPRs = prs.filter((p) => p.state === "MERGED");
  const prOf = (n) => openPRs.find((p) => (p.closes || []).includes(n)) || mergedPRs.find((p) => (p.closes || []).includes(n)) || openPRs.find((p) => refs(p.title).includes(n));
  const rows = table(section(pilot, "Workstreams|Chantiers"));

  const kind = (i) => (labelled(i, /^(owner-)?bug\b/i) ? "bug" : labelled(i, /^design/i) ? "design" : "work");
  const doing = new Set();
  for (const p of openPRs) for (const n of [...(p.closes || []), ...refs(p.title)]) if (byNum.has(n) && !isDone(byNum.get(n))) doing.add(n);

  // Workstreams: the PILOT.md table, else the workstream:X labels. GitHub has the last word on the phase.
  const lanes = rows.length ? rows.map((r) => ({
    letter: plain(pick(r, "l")), title: plain(pick(r, "title", "titre")), state: plain(pick(r, "state", "état")), profile: plain(pick(r, "profile", "profil")),
    nums: refs(pick(r, "issues", "tickets")), prs: refs(pick(r, "pr")),
  })) : [...new Set(rawIssues.flatMap((i) => (i.labels || []).map((l) => (l.name || l).match(/^workstream:(\w+)$/i)?.[1]).filter(Boolean)))].sort()
    .map((letter) => ({ letter, title: `Workstream ${letter}`, state: "", profile: "", prs: [], nums: rawIssues.filter((i) => labelled(i, new RegExp(`^workstream:${letter}$`, "i"))).map((i) => i.number) }));
  const workstreams = lanes.map((w) => {
    const list = w.nums.filter((n) => byNum.has(n)).map((n) => byNum.get(n));
    const mine = openPRs.filter((p) => w.prs.includes(p.number) || (p.closes || []).some((n) => w.nums.includes(n)));
    const blocked = /block|bloqu/i.test(w.state), waiting = /waiting|attente/i.test(w.state);
    let phase = phaseOf(w.state);
    if (list.length && list.every(isDone)) phase = 4;
    else if (mine.length) phase = mine.every(isReady) ? 3 : mine.some((p) => p.codex) ? 2 : Math.max(1, Math.min(phase, 2));
    else if (phase === 4 && list.some((i) => !isDone(i))) phase = 1;
    if (blocked) phase = Math.max(phase, 1);
    if (/progress|en cours/i.test(w.state)) for (const i of list) if (!isDone(i) && !mine.length) { doing.add(i.number); break; }
    const pr = mine[0];
    return {
      letter: w.letter, title: w.title, state: w.state, profile: w.profile, phase, blocked, waiting,
      red: mine.some((p) => p.checks.failed), findings: mine.reduce((n, p) => n + (p.codex?.verdict === "changes" ? p.codex.findings : 0), 0),
      pr: pr ? { number: pr.number, url: pr.url } : null, issues: w.nums.filter((n) => byNum.has(n)),
    };
  });

  const issues = rawIssues.map((i) => {
    const pr = prOf(i.number) || (i.deliveredIn && prs.find((p) => p.number === i.deliveredIn.pr));
    return {
      number: i.number, title: i.title, url: i.url, kind: kind(i), state: isDone(i) ? "done" : doing.has(i.number) ? "doing" : "todo",
      at: i.closedAt || i.deliveredIn?.at || null, inBranch: i.state === "OPEN" && !!i.deliveredIn, pr: pr ? { number: pr.number, url: pr.url } : null,
      ws: workstreams.find((w) => w.issues.includes(i.number))?.letter || "",
    };
  });

  // Tests and bugs, and the tickets that are still to be created.
  const candidate = sha(pilot.match(/candidate(?:\s+SHA)?\**\s*:.*$/im)?.[0].split(":").slice(1).join(":"));
  const tests = collectTests({ ...raw.tests, candidate });
  const bugs = issues.filter((i) => i.kind === "bug").map((i) => {
    const src = byNum.get(i.number);
    const test = tests.find((t) => t.bug === i.number) || tests.find((t) => t.id && new RegExp(`(^|[^\\w-])${t.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w-])`, "i").test(i.title));
    if (test && !test.bug) test.bug = i.number;
    const severity = (src.labels || []).map((l) => (l.name || l).match(/\bP[0-3]\b/i)?.[0]).find(Boolean) || i.title.match(/\bP[0-3]\b/)?.[0] || test?.severity.match(/P[0-3]/)?.[0] || "";
    return { ...i, severity: severity.toUpperCase(), owner: labelled(src, /^owner-bug/i), test: test?.id || "" };
  });
  const newIssue = (t) => `${repo.url}/issues/new?${new URLSearchParams({
    title: `${t.id ? `${t.id}: ` : ""}${t.title}`, labels: "bug", milestone: `v${version}`,
    body: [`Test: ${t.id ? `${t.id} · ` : ""}${t.title}`, t.platform && `Platform: ${t.platform}`, t.severity && `Severity: ${t.severity}`, t.sha && `SHA: ${t.sha}`, t.message && `Result: ${t.message}`].filter(Boolean).join("\n"),
  })}`;
  for (const t of tests) if (t.status === "failed" && !t.bug) t.create = newIssue(t);
  const count = (s) => tests.filter((t) => t.status === s).length;
  const T = Object.fromEntries(["passed", "failed", "running", "blocked", "todo", "skipped", "stale"].map((s) => [s, count(s)]));
  const toCreate = tests.filter((t) => t.create).length;

  // A PR that only fixes bugs found by the tests belongs to the tests stage: it does not
  // send a version that is being tested back to "review".
  const testing = T.passed + T.failed + T.running + T.blocked > 0;
  // A version of bug fixes only, or of mockups only, is built from those tickets.
  const design = issues.filter((i) => i.kind === "design");
  const work = [issues.filter((i) => i.kind === "work"), bugs, design].find((l) => l.length) || [];
  const isFix = (p) => testing && work !== bugs && p.closes?.length > 0 && p.closes.every((n) => byNum.has(n) && kind(byNum.get(n)) === "bug");
  const openFixes = openPRs.filter(isFix);

  // ── Stages ──
  // `of` names the sections a step takes a title from, so that a shared page can leave it out.
  const step = (i, k, p, more) => ({ i, k, p: p || {}, ...more });
  const doneOf = (l) => l.filter((i) => i.state === "done").length;
  const releaseRows = table(section(pilot, "Release|Sortie|Livraison")).map((r) => {
    const evidence = pick(r, "evidence", "preuve", "link", "lien");
    return { name: plain(pick(r, "step", "étape")), state: stateOf(pick(r, "state", "état", "status")), note: plain(pick(r, "state", "état", "status")), date: plain(pick(r, "date", "when", "quand")), url: url(evidence) };
  }).filter((r) => r.name);
  const published = raw.release && !raw.release.draft ? raw.release : null;
  const prStep = (p) => {
    const c = p.codex, note = p.checks.failed ? ["ciRed", { n: p.checks.failed }, "bad"] : !c ? [p.isDraft ? "draft" : "noReview", {}, ""]
      : !c.onHead ? ["staleReview", {}, "warn"] : c.verdict === "changes" ? ["findings", { n: c.findings }, "warn"] : p.checks.pending ? ["ciRunning", {}, "run"] : ["readyToMerge", {}, "ok"];
    return step("branch", "raw", { text: `#${p.number} ${p.title}` }, { url: p.url, note, tone: note[2] === "bad" ? "bad" : "", of: (p.closes || []).some((n) => byNum.has(n) && kind(byNum.get(n)) === "bug") ? ["issues", "bugs"] : ["issues"] });
  };
  const issueStep = (i, icon) => step(icon, "raw", { text: `#${i.number} ${i.title}` }, { url: i.url, tone: "run", of: i.kind === "bug" ? ["issues", "bugs"] : ["issues"] });

  const make = {
    scope() {
      const free = work.filter((i) => !i.ws && i.state !== "done");
      const planned = work.length - free.length, started = prs.length > 0;
      const done = rawIssues.length > 0 && (started || (workstreams.length > 0 && !free.length));
      return {
        state: done ? "done" : rawIssues.length ? "running" : "todo", done: done ? work.length : planned, total: work.length, unit: "issues",
        steps: [step("list", "issuesIn", { n: rawIssues.length }), workstreams.length ? step("tree", "wsPlanned", { n: workstreams.length }) : null,
          free.length && workstreams.length ? step("warn", "unassigned", { n: free.length }, { tone: "warn" }) : null, done ? step("check", "scopeDone", {}, { tone: "ok" }) : null],
      };
    },
    design() {
      const wait = workstreams.filter((w) => /mockup|maquette/i.test(w.state));
      if (!design.length && !wait.length) return null;
      const n = doneOf(design), left = design.filter((i) => i.state !== "done");
      return {
        state: left.length || wait.length ? "running" : "done", done: n, total: design.length || 1, unit: "mockups",
        steps: [design.length ? step("palette", "mockupsDone", { done: n, total: design.length }) : null, ...left.slice(0, 3).map((i) => issueStep(i, "eye")),
          ...wait.map((w) => step("clock", "wsWaitsMockup", { ws: w.letter }, { tone: "warn", of: ["workstreams"] })), !left.length && !wait.length ? step("check", "designDone", {}, { tone: "ok" }) : null],
      };
    },
    build() {
      const n = doneOf(work), now = work.filter((i) => i.state === "doing"), stuck = workstreams.filter((w) => w.blocked);
      const started = n > 0 || now.length > 0 || workstreams.some((w) => w.phase > 0);
      const done = work.length > 0 && n === work.length;
      return {
        state: done ? "done" : started ? "running" : "todo", done: n, total: work.length, unit: "issues",
        steps: [step("code", "delivered", { done: n, total: work.length }), ...stuck.map((w) => step("block", "wsBlocked", { ws: `${w.letter} · ${w.title}` }, { tone: "bad", of: ["workstreams"] })),
          ...now.slice(0, 3).map((i) => issueStep(i, "branch")), now.length > 3 ? step("list", "more", { n: now.length - 3 }) : null,
          done ? step("check", "buildDone", {}, { tone: "ok" }) : work.length - n - now.length > 0 ? step("clock", "notStarted", { n: work.length - n - now.length }) : null],
      };
    },
    review() {
      // The PR of the release branch itself stays open until the release: it is shown, not waited for.
      const all = prs.filter((p) => !isFix(p) && p.state !== "CLOSED"), open = all.filter((p) => p.state === "OPEN");
      const list = all.filter((p) => !releaseBranch || p.headRefName !== releaseBranch), ok = list.filter((p) => p.state === "MERGED" || isReady(p)).length;
      const built = work.length > 0 && doneOf(work) === work.length;
      const done = built && list.length > 0 && ok === list.length;
      return {
        state: done ? "done" : all.length ? "running" : "todo", done: ok, total: list.length, unit: "prs",
        steps: [step("review", "prsMerged", { n: all.filter((p) => p.state === "MERGED").length }), ...open.slice(0, 5).map(prStep), open.length > 5 ? step("list", "more", { n: open.length - 5 }) : null,
          done ? step("check", "reviewDone", {}, { tone: "ok" }) : null],
      };
    },
    tests() {
      const total = tests.length - T.skipped, all = total > 0 && T.passed === total, done = all && !openFixes.length;
      return {
        state: T.failed ? "failed" : done ? "done" : testing ? "running" : "todo", done: T.passed, total, unit: "tests",
        steps: [candidate ? step("box", "candidate", { build: candidate.slice(0, 7) }) : null, tests.length ? null : step("clock", "noTests"),
          T.passed ? step("flask", "passed", { n: T.passed }) : null, T.stale ? step("history", "stale", { n: T.stale }, { tone: "warn" }) : null,
          T.failed ? step("cross", "failed", { n: T.failed }, { tone: "bad" }) : null, toCreate ? step("add", "ticketsToCreate", { n: toCreate }, { tone: "bad" }) : null,
          ...openFixes.slice(0, 2).map(prStep),
          ...tests.filter((t) => t.status === "running").slice(0, 2).map((t) => step("play", "raw", { text: `${t.id ? `${t.id} ` : ""}${t.title}` }, { tone: "run", of: ["tests"] })),
          T.todo ? step("clock", "testsLeft", { n: T.todo }) : null, done ? step("check", "testsDone", {}, { tone: "ok" }) : null],
      };
    },
  };
  // Beta, release and any custom stage read the "## Release" table of PILOT.md.
  const fromRows = (def, others) => {
    const own = releaseRows.filter((r) => { const n = r.name.toLowerCase(); return n === def.id || n === (def.label || "").toLowerCase() || (!others.some((o) => o !== def && [o.id, (o.label || "").toLowerCase()].includes(n)) && STAGES[def.id]?.match?.test(r.name)); })
      // "Release build" is a build: beta reads it, release does not.
      .filter((r) => def.id !== "release" || !STAGES.beta.match.test(r.name) || !others.some((o) => o.id === "beta"));
    const n = own.filter((r) => r.state === "done").length, live = def.id === "release" && published;
    const state = live ? "done" : own.some((r) => r.state === "failed") ? "failed" : own.length && n === own.length ? "done" : own.some((r) => r.state !== "todo") ? "running" : "todo";
    const icons = { done: ["check", "ok"], failed: ["cross", "bad"], running: ["play", "run"], blocked: ["block", "warn"], todo: ["clock", ""], skipped: ["arrow", ""] };
    const steps = own.map((r) => step(icons[r.state][0], "raw", { text: r.name }, { url: r.url, tone: icons[r.state][1], note: ["raw", { text: [r.note, r.date].filter(Boolean).join(" · ") }, ""] }));
    if (live) steps.push(step("check", "published", { v: version }, { tone: "ok", url: published.url }));
    return { state, done: live ? Math.max(own.length, 1) : n, total: Math.max(own.length, 1), unit: "steps", steps: steps.length ? steps : [step("clock", "notReached")] };
  };
  // Only the release itself counts: "Release build" or "Release notes" being done announces nothing.
  const isRelease = (name) => !STAGES.beta.match.test(name)
    && /^(production )?(release|production|deploy(ment)?|sortie|mise en ligne|mise en production)( deploy(ment)?)?(\s+(to|on|in|en|sur|dans|à|au|v?\d).*)?$/i.test(name);
  const released = !!published || releaseRows.some((r) => r.state === "done" && isRelease(r.name));
  const stages = config.stages.map((def, _, all) => {
    const s = make[def.id] ? make[def.id]() : fromRows(def, all);
    return s && { id: def.id, label: def.label || "", icon: def.icon || STAGES[def.id]?.icon || "flag", ...s, steps: s.steps.filter(Boolean) };
  }).filter(Boolean);

  const currentIndex = released ? stages.length - 1 : Math.max(0, stages.findIndex((s) => s.state !== "done") === -1 ? stages.length - 1 : stages.findIndex((s) => s.state !== "done"));
  const current = stages[currentIndex];

  // ── What needs attention, the most serious first ──
  const waiting = meaningful(section(decisions, "Current|En cours")) || meaningful(section(pilot, "Waiting for the owner|En attente"));
  const queue = table(section(decisions, "Queue|File")).map((r) => ({ topic: plain(pick(r, "topic", "sujet")), blocks: plain(pick(r, "blocks", "bloque")) })).filter((q) => q.topic);
  const alerts = [];
  const alert = (tone, i, k, p, more) => alerts.push({ tone, i, k, p: p || {}, ...more });
  if (!released) {
    if (T.failed) alert("bad", "flask", "failed", { n: T.failed }, { to: "tests" });
    if (toCreate) alert("bad", "add", "ticketsToCreate", { n: toCreate }, { to: "bugs" });
    const serious = bugs.filter((b) => b.state !== "done" && /P[01]/.test(b.severity));
    if (serious.length) alert("bad", "bug", "seriousBugs", { n: serious.length }, { to: "bugs" });
    for (const s of stages) if (s.state === "failed" && s.id !== "tests") alert("bad", s.icon, "stageFailed", { stage: s.id, label: s.label });
    const red = openPRs.filter((p) => p.checks.failed);
    if (red.length) alert("bad", "branch", "prsRed", { n: red.length }, { url: red.length === 1 ? red[0].url : null });
    for (const w of workstreams) if (w.blocked) alert("bad", "block", "wsBlocked", { ws: `${w.letter} · ${w.title}` }, { to: "workstreams" });
    const fix = openPRs.filter((p) => p.codex?.verdict === "changes");
    if (fix.length) alert("warn", "review", "prsToFix", { n: fix.length }, { url: fix.length === 1 ? fix[0].url : null });
    if (T.stale) alert("warn", "history", "stale", { n: T.stale }, { to: "tests" });
  }
  const health = released ? "done" : alerts.some((a) => a.tone === "bad") ? "bad" : waiting ? "warn" : stages.every((s) => s.state === "todo") ? "idle" : "ok";

  const next = meaningful(section(pilot, "Next action|Prochaine action")).split("\n")[0] || "";
  const log = section(pilot, "Log|Journal").split("\n").filter((l) => /^\s*[-*]\s/.test(l)).slice(-12).reverse().map((l) => {
    const m = plain(l.replace(/^\s*[-*]\s*/, "")).match(/^(\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}[:h]\d{2})?)\s*[:·—-]?\s*(.*)$/);
    return m ? { date: m[1], text: m[2] } : { date: "", text: plain(l.replace(/^\s*[-*]\s*/, "")) };
  });

  return {
    version, repo, releaseBranch, generatedAt: raw.generatedAt, config,
    theme: plain((pilot.match(/^#\s+.*?·\s*(.+)$/m) || [])[1]),
    released, health, current: currentIndex, headline: released ? "released" : current ? current.id : "scope",
    // Overall progress: the mean of the stages, each counted by its own progress.
    percent: released ? 100 : Math.round((stages.reduce((n, s) => n + (s.state === "done" ? 1 : s.total ? Math.min(s.done / s.total, 0.99) : 0), 0) / Math.max(stages.length, 1)) * 100),
    stages, alerts, waiting, queue, next, log, workstreams, issues, bugs, tests: { candidate: candidate.slice(0, 7), counts: T, toCreate, items: tests },
  };
}

// What a person outside the team receives: progress, tests and bugs, without decisions,
// the pilot's log, links to the repository, agent names or error messages.
// Self-contained on purpose: the page embeds the source of this function.
export function toShared(data) {
  const d = JSON.parse(JSON.stringify(data));
  const hide = d.config.shareHide || [];
  d.shared = true;
  d.config.sections = d.config.sections.filter((s) => !hide.includes(s));
  d.repo = { nameWithOwner: d.config.name || d.repo.nameWithOwner.split("/").pop(), url: "" };
  Object.assign(d, { waiting: "", queue: [], next: "", log: [], versions: [d.version], base: null, live: 0, serve: false, releaseBranch: "" });
  if (hide.includes("tests")) { d.tests.items = []; }
  if (hide.includes("bugs")) { d.bugs = []; d.issues = d.issues.filter((i) => i.kind !== "bug"); }
  if (hide.includes("workstreams")) d.workstreams = [];
  if (hide.includes("issues")) d.issues = d.issues.map((i) => ({ ...i, title: "" }));
  d.alerts = d.alerts.filter((a) => !["ticketsToCreate", "prsRed", "prsToFix"].includes(a.k) && !hide.includes(a.to));
  const bare = (o) => { for (const k of Object.keys(o)) { if (["url", "create", "message", "profile", "sha"].includes(k)) o[k] = null; else if (o[k] && typeof o[k] === "object") bare(o[k]); } };
  bare({ s: d.stages, a: d.alerts, w: d.workstreams, i: d.issues, b: d.bugs, t: d.tests.items });
  for (const s of d.stages) s.steps = s.steps.filter((x) => !["ticketsToCreate"].includes(x.k) && !(x.of || []).some((o) => hide.includes(o)));
  return d;
}
