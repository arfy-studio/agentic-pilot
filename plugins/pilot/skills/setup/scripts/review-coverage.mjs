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

// The same line comes back bare, with a diff mark or with its number.
function forms(line) {
  const out = new Set();
  for (const l of [line, line.replace(/^\s*\d+\s*[\t:|-]\s?/, "")]) {
    out.add(l.trim());
    if (/^[+-]/.test(l)) out.add(l.slice(1).trim());
  }
  return out;
}

const hasText = (line) => /[\p{L}\p{N}]/u.test(line);

// Files of a patch, each with its lines in order: { mark: "+" | "-" | " ", text }. Counted
// by hunk: an added line can itself start with "++ ". Deleted files are left out.
function changed(patch) {
  const files = new Map();
  let current = null, removed = 0, added = 0;
  for (const line of readFileSync(patch, "utf8").split("\n")) {
    if (removed > 0 || added > 0) {
      const mark = line[0] ?? " ";
      if (mark === "\\") continue;
      if (mark !== "+") removed--;
      if (mark !== "-") added--;
      current?.push({ mark, text: line.slice(1).trim() });
    } else if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/\t$/, "");
      current = path === "/dev/null" ? null : [];
      if (current) files.set(path.replace(/^b\//, ""), current);
    } else {
      const hunk = line.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
      if (hunk) {
        [removed, added] = [Number(hunk[1] ?? 1), Number(hunk[2] ?? 1)];
        current?.push({ mark: "@", text: null });
      }
    }
  }
  return files;
}

// Gives each passage of the tools' answers to the file it comes from, so that a line read
// in one file proves nothing about the same line in another. The file is named by a diff
// header, by the path in front of the line, or by the call. Otherwise (a piece of a diff),
// it is the only file whose lines make up most of the passage; none: the passage is not used.
function passages(all, files) {
  const paths = [...files.keys()];
  const lines = new Map(paths.map((p) => [p, new Set(files.get(p).map((l) => l.text).filter((t) => t && hasText(t)))]));
  const byFile = new Map(paths.map((p) => [p, []]));
  const close = (owners, passage) => {
    const useful = passage.filter((l) => hasText(l) && !l.startsWith("@@"));
    if (!useful.length) return;
    if (!owners) {
      const votes = paths.map((p) => [p, useful.filter((l) => [...forms(l)].some((x) => lines.get(p).has(x))).length]);
      const best = Math.max(...votes.map(([, n]) => n));
      owners = best * 2 > useful.length ? votes.filter(([, n]) => n === best).map(([p]) => p) : [];
      if (owners.length > 1) owners = [];
    }
    for (const p of owners) byFile.get(p)?.push(passage.map(forms));
  };
  const read = (input, text) => {
    const named = paths.filter((p) => names(input, p));
    let owners = named.length ? named : null, passage = [];
    for (const raw of text.split("\n")) {
      const line = raw.replace(/^\s*\d+[\t:|]\s?(?=(diff --git|---|\+\+\+) )/, "");
      const header = line.match(/^diff --git .* b\/(.+)$/) ?? line.match(/^\+\+\+ b\/(.+?)\t?$/);
      if (header && (files.has(header[1]) || line.startsWith("diff "))) {
        close(owners, passage);
        [owners, passage] = [[header[1]], []];
        continue;
      }
      const at = raw.match(/^(.+?)([:-])\d+\2/);
      const path = at && paths.find((p) => at[1] === p || at[1] === `./${p}` || at[1].endsWith(`/tree/${p}`));
      if (path) byFile.get(path).push([forms(raw.slice(at[0].length))]);
      else passage.push(line);
    }
    close(owners, passage);
  };
  for (const { input, text } of all) {
    read(input, text);
    // A JSON answer that was cut no longer parses: its line breaks are still escaped.
    if (text.includes("\\n")) read(input, text.replace(/"\w+":\s*"/g, "$&\\n").replace(/\\(["\\nt])/g, (_, c) => ({ n: "\n", t: "\t" })[c] ?? c));
  }
  return byFile;
}

// How many changed lines of a file its passages show. A text that comes back several times
// in the file also needs one of its neighbours, in the diff or in the file, next to it.
function count(lines, found) {
  const where = new Map();
  found.forEach((passage, p) => passage.forEach((set, i) => set.forEach((text) => {
    if (!where.has(text)) where.set(text, []);
    where.get(text).push([p, i]);
  })));
  const times = new Map();
  for (const l of lines) times.set(l.text, (times.get(l.text) ?? 0) + 1);
  const neighbour = (i, step, mark) => {
    for (let j = i + step; lines[j] && lines[j].mark !== "@"; j += step)
      if (!mark || lines[j].mark === mark || lines[j].mark === " ") return lines[j].text;
    return null;
  };
  let shownLines = 0, total = 0;
  lines.forEach(({ mark, text }, i) => {
    if (!/^[+-]$/.test(mark) || !hasText(text)) return;
    total++;
    const places = where.get(text) ?? [];
    if (times.get(text) === 1 ? places.length : places.some(([p, k]) => [-1, 1].some((step) =>
      [null, mark].some((side) => {
        const next = neighbour(i, step, side);
        return next !== null && found[p][k + step]?.has(next);
      })))) shownLines++;
  });
  return [shownLines, total];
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
  const found = passages(all, files);
  for (const [path, lines] of files) {
    const [seen, total] = count(lines, found.get(path));
    if (total) console.log(`${seen}\t${total}\t${path}`);
  }
} else {
  console.error("usage: review-coverage.mjs answer <reviewer> <log> | files <reviewer> <patch> <log>...");
  process.exit(2);
}
