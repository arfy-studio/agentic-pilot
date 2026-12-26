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

// The texts that the reviewer's tools returned to it; null when the log has none.
function shown(reviewer, log) {
  let found = [];
  if (reviewer === "codex") {
    const file = codexSession(log);
    if (!file) return null;
    found = events(file).filter((e) => e.type === "response_item" && /_call_output$/.test(e.payload?.type)).map((e) => e.payload.output);
  } else if (reviewer === "claude") {
    found = events(log).filter((e) => e.type === "user" && Array.isArray(e.message?.content))
      .flatMap((e) => e.message.content).filter((c) => c.type === "tool_result").map((c) => c.content);
  } else {
    found = events(log).filter((e) => e.type === "tool_use").map((e) => e.part?.state?.output);
  }
  found = found.filter(Boolean);
  return found.length ? texts(found) : null;
}

// The same line comes back bare, with a diff mark, with its number, or after a path.
function linesOf(all) {
  const set = new Set();
  const add = (line) => {
    for (const l of [line, line.replace(/^\s*\d+\s*[\t:|]\s?/, ""), line.replace(/^.*?[:-]\d+[:-]/, "")]) {
      set.add(l.trim());
      if (/^[+-]/.test(l)) set.add(l.slice(1).trim());
    }
  };
  for (const text of all) {
    text.split("\n").forEach(add);
    // A JSON answer that was cut no longer parses: its line breaks are still escaped.
    if (text.includes("\\n")) text.replace(/"\w+":\s*"/g, "$&\\n").replace(/\\(["\\nt])/g, (_, c) => ({ n: "\n", t: "\t" })[c] ?? c).split("\n").forEach(add);
  }
  return set;
}

// Changed lines per file. Counted by hunk: an added line can itself start with "++ ".
// Deleted files and lines with almost no text ("}") are left out.
function changed(patch) {
  const files = new Map();
  let current = null, left = 0;
  for (const line of readFileSync(patch, "utf8").split("\n")) {
    if (left > 0 && /^[+-]/.test(line)) {
      left--;
      const text = line.slice(1).trim();
      if (current && (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3) current.push(text);
    } else if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/\t$/, "");
      current = path === "/dev/null" ? null : [];
      if (current) files.set(path.replace(/^b\//, ""), current);
    } else {
      const hunk = line.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
      if (hunk) left = Number(hunk[1] ?? 1) + Number(hunk[2] ?? 1);
    }
  }
  return files;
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
  const seen = linesOf(all);
  for (const [path, lines] of changed(patch))
    if (lines.length) console.log(`${lines.filter((l) => seen.has(l)).length}\t${lines.length}\t${path}`);
} else {
  console.error("usage: review-coverage.mjs answer <reviewer> <log> | files <reviewer> <patch> <log>...");
  process.exit(2);
}
