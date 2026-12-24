#!/usr/bin/env node
// Repository checks with no dependencies: manifests, skill frontmatter,
// script syntax and relative links in Markdown. Run: node scripts/check.mjs
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const fail = (file, msg) => errors.push(`${relative(root, file)}: ${msg}`);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === ".git" || name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = walk(root);

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(file, `invalid JSON (${e.message})`);
    return null;
  }
}

// 1. Manifests.
const marketplaceFile = join(root, ".claude-plugin/marketplace.json");
const marketplace = readJson(marketplaceFile);
for (const plugin of marketplace?.plugins ?? []) {
  const dir = join(root, plugin.source ?? "");
  const manifestFile = join(dir, ".claude-plugin/plugin.json");
  if (!existsSync(manifestFile)) {
    fail(marketplaceFile, `plugin "${plugin.name}" has no ${relative(root, manifestFile)}`);
    continue;
  }
  const manifest = readJson(manifestFile);
  if (manifest && manifest.name !== plugin.name)
    fail(manifestFile, `name "${manifest.name}" differs from the marketplace entry "${plugin.name}"`);
}

// 2. Skills: frontmatter with a name equal to the folder and a description.
for (const file of files.filter((f) => f.endsWith("/SKILL.md"))) {
  const text = readFileSync(file, "utf8");
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) {
    fail(file, "missing YAML frontmatter");
    continue;
  }
  // Plain or quoted YAML scalar on one line, without a trailing comment.
  const field = (key) => {
    const raw = fm[1].match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"))?.[1].trim();
    if (!raw) return undefined;
    const quoted = raw.match(/^(["'])(.*)\1(?:\s+#.*)?$/);
    if (quoted) return quoted[1] === '"' ? JSON.parse(`"${quoted[2]}"`) : quoted[2].replace(/''/g, "'");
    return raw.replace(/\s+#.*$/, "").trim() || undefined;
  };
  const folder = dirname(file).split("/").pop();
  if (field("name") !== folder) fail(file, `name "${field("name")}" should be "${folder}"`);
  if (!field("description")) fail(file, "missing description");
}

// 3. Other agents than Claude Code: every skill points to hosts.md, and the entry
// skill lists every command.
const skillsDir = join(root, "plugins/pilot/skills");
const entryFile = join(root, "plugins/pilot/portable/pilot/SKILL.md");
const entry = readFileSync(entryFile, "utf8");
for (const name of readdirSync(skillsDir)) {
  const file = join(skillsDir, name, "SKILL.md");
  if (!readFileSync(file, "utf8").includes("`../../reference/hosts.md`")) fail(file, "missing the line that points to ../../reference/hosts.md");
  if (!new RegExp(`^\\|.*\`${name}[ \`].*\\|$`, "m").test(entry)) fail(entryFile, `command "${name}" is not in the table`);
}

// 4. Script syntax.
for (const file of files) {
  try {
    if (file.endsWith(".mjs") || file.endsWith(".js")) execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    if (file.endsWith(".sh")) execFileSync("bash", ["-n", file], { stdio: "pipe" });
  } catch (e) {
    fail(file, `syntax error\n${e.stderr}`);
  }
}

// 5. Relative links in Markdown (inline code and fenced blocks are skipped).
for (const file of files.filter((f) => f.endsWith(".md"))) {
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = decodeURIComponent(target.split("#")[0]);
    if (!existsSync(join(dirname(file), path))) fail(file, `broken link "${target}"`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`✓ ${files.length} files checked`);
