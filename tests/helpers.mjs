// Shared helpers for the tests: a temporary folder, a fake `gh` on PATH and a
// repository with a pull request.
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "pilot-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Puts an executable `gh` in <dir>/bin. It runs `source`, CommonJS Node code that sees
// `args` (the gh arguments) and `env`, and returns an env whose PATH finds it first.
export function fakeGh(dir, source) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  const file = join(bin, "gh");
  writeFileSync(file, `#!/usr/bin/env node\nconst args = process.argv.slice(2);\nconst env = process.env;\n${source}\n`);
  chmodSync(file, 0o755);
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}

// A real repository with an origin: `main` holds `base`, and the PR changes `change`
// (a null content deletes the file). Files are given as { path: content }.
export function prRepo(change, base = {}) {
  const root = mkdtempSync(join(tmpdir(), "pilot-repo-"));
  const dir = join(root, "repo");
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" }).trim();
  const commit = (files) => {
    for (const [path, content] of Object.entries(files)) {
      if (content === null) { rmSync(join(dir, path)); continue; }
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    git("add", "-A");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  };
  mkdirSync(dir);
  git("init", "-q", "-b", "main");
  commit({ "README.md": "base", ...base });
  execFileSync("git", ["clone", "-q", "--bare", dir, join(root, "origin.git")]);
  git("remote", "add", "origin", join(root, "origin.git"));
  git("checkout", "-qb", "feature");
  const head = commit(change);
  git("push", "-q", "origin", "feature");
  return { dir, head, git, remove: () => rmSync(root, { recursive: true, force: true }) };
}
