#!/usr/bin/env node
// What a reviewer was really shown, from its own session log ("pilot" method,
// reference/codex-review.md). An agent can say it read a file it never opened, so
// codex-review.sh compares the changed lines with what the tools returned to the model.
//
//   node review-coverage.mjs answer <claude|opencode> <log>       print the review
//   node review-coverage.mjs files <reviewer> <patch> <log>...    one line per changed
//        file: <lines shown> TAB <lines changed> TAB <path>. Exit 3: cannot be measured.
//
// It proves that a line was put in front of the model, not that the model weighed it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const events = (file) => readFileSync(file, "utf8").split("\n").flatMap((line) => {
  try { return [JSON.parse(line)]; } catch { return []; }
});

// Every text inside a value, including a tool answer that is itself JSON.
function texts(value, out = []) {
  if (typeof value === "string") {
    out.push(value);
    if (/^\s*[[{"]/.test(value)) try { texts(JSON.parse(value), out); } catch {}
  } else if (value && typeof value === "object") Object.values(value).forEach((v) => texts(v, out));
  return out;
}

// Codex prints the whole output of a command in its events, but gives the model a cut
// version. The session file it saves holds what the model received.
function codexSession(log) {
  const id = events(log).find((e) => e.type === "thread.started")?.thread_id;
  const root = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "sessions");
  if (!id || !existsSync(root)) return null;
  const name = readdirSync(root, { recursive: true }).find((f) => f.endsWith(`${id}.jsonl`));
  return name ? join(root, name) : null;
}

// What each tool call asked for and what the model got back, as { input, text };
// null when the log has none.
function shown(reviewer, log) {
  let calls = [];
  const inputs = new Map();
  if (reviewer === "codex") {
    const file = codexSession(log);
    if (!file) return null;
    for (const { type, payload: p } of events(file)) {
      if (type !== "response_item" || !p?.call_id) continue;
      if (/_call_output$/.test(p.type)) calls.push([inputs.get(p.call_id), p.output]);
      else inputs.set(p.call_id, p.input ?? p.arguments ?? p.action);
    }
  } else if (reviewer === "claude") {
    for (const c of events(log).flatMap((e) => (Array.isArray(e.message?.content) ? e.message.content : []))) {
      if (c.type === "tool_use") inputs.set(c.id, c.input);
      else if (c.type === "tool_result") calls.push([inputs.get(c.tool_use_id), c.content]);
    }
  } else {
    calls = events(log).filter((e) => e.type === "tool_use").map((e) => [e.part?.state?.input, e.part?.state?.output]);
  }
  const all = calls.filter(([, output]) => output)
    .flatMap(([input, output]) => texts(output).map((text) => ({ input: texts(input).join("\n"), text })));
  return all.length ? all : null;
}

// Does a text name this file? Not as the end of a longer path, except in the review folder.
const names = (text, path) => {
  for (let i = text.indexOf(path); i >= 0; i = text.indexOf(path, i + 1)) {
    const before = text.slice(0, i);
    if (!/[\w./-]/.test(text[i + path.length] ?? " ") && (/(^|[^\w./-])(\.\/|[ab]\/)?$/.test(before) || /\/tree\/$/.test(before))) return true;
  }
  return false;
};
// The same, when the call first goes to a folder: "cd src && cat a.js" names src/a.js.
const asksFor = (input, path) => names(input, path) || [...path.matchAll(/\//g)].some(({ index: i }) =>
  names(input, path.slice(i + 1)) && [path.slice(0, i), path.slice(0, i + 1)].some((dir) => names(input, dir)));

// The same line comes back bare, with a diff mark or with its number: every reading of it,
// as { mark, text }. mark null: the line carries no diff mark, or it may be its own text.
function forms(line) {
  const out = [];
  for (const l of new Set([line, line.replace(/^\s*\d+\s*[\t→:|-]\s?/, "")])) {
    out.push({ mark: null, text: l.trim() });
    if (/^[+-]/.test(l)) out.push({ mark: l[0], text: l.slice(1).trim() });
  }
  return out;
}

const hasText = (line) => /[\p{L}\p{N}]/u.test(line);

// Files of a patch, each with its lines in order: { mark: "+" | "-" | " ", text, now, old },
// the last two being line numbers. Counted by hunk: an added line can itself start with
// "++ ". Deleted files are left out.
function changed(patch) {
  const files = new Map();
  let current = null, removed = 0, added = 0, old = 0, now = 0;
  for (const line of readFileSync(patch, "utf8").split("\n")) {
    if (removed > 0 || added > 0) {
      const mark = line[0] ?? " ";
      if (mark === "\\") continue;
      current?.push({ mark, text: line.slice(1).trim(), old: mark === "+" ? null : old, now: mark === "-" ? null : now });
      if (mark !== "+") { removed--; old++; }
      if (mark !== "-") { added--; now++; }
    } else if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/\t$/, "");
      current = path === "/dev/null" ? null : [];
      if (current) files.set(path.replace(/^b\//, ""), current);
    } else {
      const hunk = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (hunk) {
        [old, removed, now, added] = [Number(hunk[1]), Number(hunk[2] ?? 1), Number(hunk[3]), Number(hunk[4] ?? 1)];
        current?.push({ mark: "@", text: null });
      }
    }
  }
  return files;
}

// Finds where a passage comes from in these lines, and adds the lines it shows to `seen`.
// A line of the passage stands for one line of the file only, so a block that is repeated
// in the file and was read once counts once. The place comes from the line numbers when the
// passage has them, from the header of a diff hunk, else from the longest run of lines that
// follow each other; between equal runs, the first. In a piece of a diff, a changed line
// always has its mark.
function place(passage, lines, seen, { numbered = null, diff = false } = {}) {
  const entries = passage.map((raw) => ({ raw, forms: forms(raw), n: Number(raw.match(/^\s*(\d+)\s*[\t→:|-]/)?.[1]) }));
  const same = (entry, line) => line && entry.forms.some((f) => f.text === line.text && (f.mark === null ? !diff || line.mark === " " : f.mark === line.mark));

  const byNumber = new Map(lines.filter((l) => l.now).map((l) => [l.now, l]));
  const placed = entries.filter((e) => same(e, byNumber.get(e.n)));
  if (numbered === true || (numbered === null && placed.filter((e) => hasText(e.raw)).length * 2 > entries.filter((e) => hasText(e.raw)).length)) {
    placed.forEach((e) => seen.add(byNumber.get(e.n)));
    return;
  }

  // Places of each text, removed lines last. after[mark][i]: next line without that mark.
  const where = new Map(), after = { "-": [], "+": [] };
  for (const removed of [false, true]) lines.forEach((l, i) => {
    if (l.text === null || !hasText(l.text) || (l.mark === "-") !== removed) return;
    if (!where.has(l.text)) where.set(l.text, []);
    where.get(l.text).push(i);
  });
  for (let i = lines.length - 1; i >= 0; i--)
    for (const mark of ["-", "+"]) after[mark][i] = lines[i + 1]?.mark === mark ? after[mark][i + 1] : i + 1;
  const used = new Set();
  // The line that follows, seen from the new file, from the diff or from the old file.
  const next = (i, entry) => [after["-"][i], i + 1, after["+"][i]].find((j) => !used.has(j) && same(entry, lines[j]));
  // Past 200 places for one line, the lines around it tell more: they get their own turn.
  const starts = (entry) => {
    const out = new Set();
    for (const { text } of entry.forms) {
      const list = where.get(text) ?? [];
      while (used.has(list[0])) list.shift();
      for (const i of list) {
        if (out.size === 200) break;
        if (!used.has(i) && same(entry, lines[i])) out.add(i);
      }
    }
    return out;
  };
  const run = (k, start) => {
    const out = [start];
    for (let i = start; k + out.length < entries.length; out.push(i)) {
      i = next(i, entries[k + out.length]);
      if (i === undefined) break;
    }
    return out;
  };
  for (let k = 0; k < entries.length;) {
    const entry = entries[k];
    const hunk = entry.raw.match(/^(?:\s*\d+\s*[\t→:|-]\s?)?@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    let best = [];
    if (hunk && entries[k + 1]) {
      const start = lines.findIndex((l, i) => (l.mark === "-" ? l.old === Number(hunk[1]) : l.now === Number(hunk[2])) && !used.has(i) && same(entries[k + 1], l));
      if (start >= 0) best = run(++k, start);
    } else if (hasText(entry.raw)) {
      for (const start of starts(entry)) {
        const found = run(k, start);
        if (found.length > best.length) best = found;
        if (k + best.length === entries.length) break;
      }
    }
    for (const i of best) { used.add(i); seen.add(lines[i]); }
    k += best.length || 1;
  }
}

// The changed lines that the tools' answers show, as a set. Each passage goes to the file it
// comes from, so that a line read in one file proves nothing about the same line in another.
// The file is named by a diff header, by the path in front of the line, or by the call.
// A piece of a diff without its header goes to the only file whose lines make up most of it.
// Anything else, such as a file the PR does not change, is not used.
function shownLines(all, files) {
  const paths = [...files.keys()];
  const texts = new Map(paths.map((p) => [p, new Set(files.get(p).map((l) => l.text).filter((t) => t && hasText(t)))]));
  const seen = new Set();
  const close = (owners, passage, input) => {
    const useful = passage.filter((l) => hasText(l) && !l.startsWith("@@"));
    if (!useful.length) return;
    const diff = !owners;
    if (diff) {
      if (input && !/diff|patch|\bgit\b|tool-output/.test(input)) return;
      const votes = paths.map((p) => [p, useful.filter((l) => forms(l).some((f) => texts.get(p).has(f.text))).length]);
      const best = Math.max(...votes.map(([, n]) => n));
      owners = best * 2 > useful.length ? votes.filter(([, n]) => n === best).map(([p]) => p) : [];
      if (owners.length > 1) owners = [];
    }
    owners = owners.filter((p) => files.has(p));
    // Several files in one call: each run of lines goes to one of them.
    if (owners.length) place(passage, owners.flatMap((p) => [{ mark: "@", text: null }, ...files.get(p)]), seen, { diff, numbered: diff || owners.length > 1 ? false : null });
  };
  const read = (input, text) => {
    const named = paths.filter((p) => asksFor(input, p));
    const found = new Map();
    let owners = named.length ? named : null, passage = [];
    for (const raw of text.split("\n")) {
      const line = raw.replace(/^\s*\d+[\t→:|]\s?(?=(diff --git|---|\+\+\+) )/, "");
      const header = line.match(/^diff --git .* b\/(.+)$/) ?? line.match(/^\+\+\+ b\/(.+?)\t?$/);
      if (header && (files.has(header[1]) || line.startsWith("diff "))) {
        close(owners, passage, input);
        [owners, passage] = [[header[1]], []];
        continue;
      }
      const at = raw.match(/^(.+?)([:-])\d+\2/);
      const path = at && paths.find((p) => at[1] === p || at[1] === `./${p}` || at[1].endsWith(`/tree/${p}`));
      if (!path) passage.push(line);
      else if (found.has(path)) found.get(path).push(raw.slice(at[1].length + 1));
      else found.set(path, [raw.slice(at[1].length + 1)]);
    }
    close(owners, passage, input);
    for (const [path, lines] of found) place(lines, files.get(path), seen, { numbered: true });
  };
  for (const { input, text } of all) {
    read(input, text);
    // A JSON answer that was cut no longer parses: its line breaks are still escaped.
    if (text.includes("\\n")) read(input, text.replace(/"\w+":\s*"/g, "$&\\n").replace(/\\(["\\nt])/g, (_, c) => ({ n: "\n", t: "\t" })[c] ?? c));
  }
  return seen;
}

const [mode, reviewer, ...rest] = process.argv.slice(2);
if (mode === "answer") {
  const log = events(rest[0]);
  if (reviewer === "claude") process.stdout.write(log.findLast((e) => e.type === "result")?.result ?? "");
  else {
    const last = log.findLastIndex((e) => e.type === "tool_use");
    process.stdout.write(log.slice(last + 1).filter((e) => e.type === "text").map((e) => e.part?.text ?? "").join("\n\n"));
  }
} else if (mode === "files" && rest.length >= 2) {
  const [patch, ...logs] = rest;
  const all = logs.map((log) => shown(reviewer, log)).filter(Boolean).flat();
  if (!all.length) process.exit(3);
  const files = changed(patch);
  const seen = shownLines(all, files);
  for (const [path, lines] of files) {
    const counted = lines.filter((l) => /^[+-]$/.test(l.mark) && hasText(l.text));
    if (counted.length) console.log(`${counted.filter((l) => seen.has(l)).length}\t${counted.length}\t${path}`);
  }
} else {
  console.error("usage: review-coverage.mjs answer <reviewer> <log> | files <reviewer> <patch> <log>...");
  process.exit(2);
}
