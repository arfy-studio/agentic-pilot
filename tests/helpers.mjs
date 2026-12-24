// Shared helpers for the tests: a temporary folder and a fake `gh` on PATH.
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
