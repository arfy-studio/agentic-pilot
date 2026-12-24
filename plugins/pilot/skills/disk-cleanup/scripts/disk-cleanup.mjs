#!/usr/bin/env node
// Disk cleanup for a development Mac shared by several projects and agent sessions.
//
// It measures what fills the disk and sorts every candidate into three groups:
//   SAFE  regenerable and unused: removed by --apply-safe, never anything else;
//   ASK   probably useless but someone may still need it: listed with its command
//         for the pilot, who decides for the project's own resources and asks
//         the owner for anything else;
//   INFO  large but never removed by this script (histories, shared caches).
// Anything in use (booted simulator, running emulator, open files, a build in
// progress, an open pull request, uncommitted work) is skipped.
//
// Usage (from any worktree of the repository):
//   node <this skill's folder>/scripts/disk-cleanup.mjs                    report only, nothing deleted
//   node <this skill's folder>/scripts/disk-cleanup.mjs --apply-safe       remove SAFE items, then report
// Options:
//   --json                    machine-readable output
//   --sim-prefix "Acme "      prefix of this project's simulators and AVDs (repeatable)
//   --protect <path>          never touch this path (repeatable)
//   --min-idle-hours <n>      a worktree must be idle this long for SAFE (default 2)
//   --thresholds 60,30,15     free GB under which the level becomes watch,alert,critical
//
// Dependency-free: Node built-ins, git, gh, xcrun, du, df, lsof, ps.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const DAY = 24 * 3600 * 1000;

export function parseArgs(argv) {
  const opts = {
    apply: false,
    json: false,
    simPrefixes: [],
    protect: [],
    minIdleHours: 2,
    thresholds: { watch: 60, alert: 30, critical: 15 },
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply-safe') opts.apply = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--sim-prefix') opts.simPrefixes.push(argv[++i]);
    else if (a === '--protect') opts.protect.push(resolve(argv[++i]));
    else if (a === '--min-idle-hours') opts.minIdleHours = Number(argv[++i]);
    else if (a === '--thresholds') {
      const [watch, alert, critical] = argv[++i].split(',').map(Number);
      opts.thresholds = { watch, alert, critical };
    } else throw new Error(`unknown option ${a}`);
  }
  return opts;
}

export function levelFor(freeGB, t) {
  if (freeGB < t.critical) return 'critical';
  if (freeGB < t.alert) return 'alert';
  if (freeGB < t.watch) return 'watch';
  return 'ok';
}

export function parseWorktrees(porcelain) {
  const out = [];
  let cur = null;
  for (const line of porcelain.split('\n')) {
    if (line.startsWith('worktree ')) {
      cur = { path: line.slice(9), branch: null, detached: false };
      out.push(cur);
    } else if (cur && line.startsWith('branch '))
      cur.branch = line.slice(7).replace(/^refs\/heads\//, '');
    else if (cur && line === 'detached') cur.detached = true;
  }
  return out;
}

// Only these names, and only when git ignores them and tracks nothing inside.
const BUILD_DIR_RULES = [
  (rel) => /(^|\/)android\/(app\/)?build$/.test(rel),
  (rel) => /(^|\/)android\/\.gradle$/.test(rel),
  (rel) => /(^|\/)ios\/build$/.test(rel),
  (rel) => /(^|\/)ios\/Pods$/.test(rel),
  (rel) => /^apps\/[^/]+\/build$/.test(rel),
  (rel) => /(^|\/)\.next$/.test(rel),
  (rel) => /(^|\/)\.expo$/.test(rel),
  (rel) => /(^|\/)\.turbo$/.test(rel),
];
export const isBuildDir = (rel) => BUILD_DIR_RULES.some((r) => r(rel));

function run(cmd, args, { cwd, timeout = 120_000 } = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, status: r.status, out: r.stdout ?? '', err: r.stderr ?? '' };
}
const out = (cmd, args, o) => {
  const r = run(cmd, args, o);
  return r.ok ? r.out : null;
};

function sizeBytes(path) {
  const r = out('du', ['-sk', path], { timeout: 600_000 });
  return r ? Number(r.split(/\s/)[0]) * 1024 : 0;
}
const gb = (b) => Math.round((b / 1024 ** 3) * 10) / 10;

function freeGB() {
  for (const mount of ['/System/Volumes/Data', '/']) {
    const r = out('df', ['-k', mount]);
    if (r) return gb(Number(r.trim().split('\n').pop().split(/\s+/)[3]) * 1024);
  }
  return NaN;
}

// lsof exits 1 when nothing is open. A timeout or an unknown answer counts as busy.
function openBy(dir) {
  const r = run('lsof', ['-t', '+D', dir], { timeout: 300_000 });
  if (r.status === 1 && r.out.trim() === '') return [];
  if (r.status === 0) return [...new Set(r.out.trim().split('\n'))];
  return ['unknown'];
}

function processes() {
  return out('ps', ['-axo', 'command']) ?? '';
}

function mtime(p) {
  try {
    return statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}

function prState(dir, branch) {
  if (!branch) return 'none';
  const r = out(
    'gh',
    [
      'pr',
      'list',
      '--head',
      branch,
      '--state',
      'all',
      '--json',
      'state',
      '--limit',
      '1',
      '-q',
      '.[0].state',
    ],
    { cwd: dir },
  );
  return r?.trim() || 'none';
}

// A path is protected when it is a protected path, sits inside one, or contains one.
export function overlapsProtected(p, protect) {
  return protect.some((x) => p === x || p.startsWith(x + '/') || x.startsWith(p + '/'));
}
const isProtected = (p, opts) => overlapsProtected(p, opts.protect);

// Last guard before anything is listed: a SAFE or ASK item whose path overlaps a
// protected path is moved to skipped, whichever collector found it.
export function dropProtected(report, protect) {
  for (const group of ['safe', 'ask']) {
    report[group] = report[group].filter((item) => {
      if (!item.path || !overlapsProtected(item.path, protect)) return true;
      report.skipped.push({ what: item.label, why: 'protected path' });
      return false;
    });
  }
}

function collectWorktrees(opts, report) {
  const top = out('git', ['rev-parse', '--show-toplevel']);
  if (!top) return;
  const list = parseWorktrees(out('git', ['worktree', 'list', '--porcelain']) ?? '');
  const here = top.trim();
  list.forEach((wt, index) => {
    // The first entry is the main checkout; the current one is ours.
    if (index === 0 || wt.path === here || isProtected(wt.path, opts) || !existsSync(wt.path))
      return;
    const gitDir = out('git', ['-C', wt.path, 'rev-parse', '--absolute-git-dir'])?.trim();
    // Idle time is read before any git command that could refresh the index.
    const last = Math.max(
      mtime(wt.path),
      gitDir ? mtime(join(gitDir, 'index')) : 0,
      gitDir ? mtime(join(gitDir, 'HEAD')) : 0,
      gitDir ? mtime(join(gitDir, 'logs/HEAD')) : 0,
    );
    const idleHours = (Date.now() - last) / 3600_000;
    const dirty = (out('git', ['-C', wt.path, 'status', '--porcelain']) ?? 'x').trim() !== '';
    const pr = prState(wt.path, wt.branch);
    const finished = pr === 'MERGED' || pr === 'CLOSED';
    const name = basename(wt.path);
    const why = [];
    if (!finished) why.push(wt.branch ? `PR ${pr.toLowerCase()}` : 'detached HEAD');
    if (idleHours < opts.minIdleHours) why.push(`active ${idleHours.toFixed(1)} h ago`);
    let busy = [];
    if (finished && idleHours >= opts.minIdleHours) {
      busy = openBy(wt.path);
      if (busy.length) why.push(`open by ${busy.join(',')}`);
    }
    if (why.length) {
      report.skipped.push({ what: `worktree ${name}`, why: why.join(', ') });
      return;
    }
    const found =
      out(
        'find',
        [
          wt.path,
          '-maxdepth',
          '6',
          '-type',
          'd',
          '(',
          '-name',
          'node_modules',
          '-prune',
          ')',
          '-o',
          '-type',
          'd',
          '(',
          '-name',
          'build',
          '-o',
          '-name',
          '.gradle',
          '-o',
          '-name',
          '.next',
          '-o',
          '-name',
          '.expo',
          '-o',
          '-name',
          '.turbo',
          '-o',
          '-name',
          'Pods',
          ')',
          '-print',
          '-prune',
        ],
        { timeout: 300_000 },
      ) ?? '';
    for (const abs of found.split('\n').filter(Boolean)) {
      const rel = abs.slice(wt.path.length + 1);
      if (!isBuildDir(rel)) continue;
      const ignored = run('git', ['-C', wt.path, 'check-ignore', '-q', rel + '/']).ok;
      const tracked = (out('git', ['-C', wt.path, 'ls-files', '--', rel]) ?? 'x').trim() !== '';
      if (!ignored || tracked) continue;
      report.safe.push({
        kind: 'build-output',
        label: `${name}/${rel}`,
        path: abs,
        bytes: sizeBytes(abs),
      });
    }
    const nm = join(wt.path, 'node_modules');
    if (existsSync(nm)) {
      // Same test as build outputs: ignored by git and nothing tracked inside.
      const nmIgnored = run('git', ['-C', wt.path, 'check-ignore', '-q', 'node_modules/']).ok;
      const nmTracked =
        (out('git', ['-C', wt.path, 'ls-files', '--', 'node_modules']) ?? 'x').trim() !== '';
      if (!nmIgnored || nmTracked)
        report.skipped.push({
          what: `${name}/node_modules`,
          why: nmTracked ? 'tracked files inside' : 'not ignored by git',
        });
      else if (!dirty && idleHours >= 24)
        report.safe.push({
          kind: 'node_modules',
          label: `${name}/node_modules`,
          path: nm,
          bytes: sizeBytes(nm),
        });
      else
        report.skipped.push({
          what: `${name}/node_modules`,
          why: dirty ? 'uncommitted changes' : 'idle under 24 h',
        });
    }
    if (!dirty && idleHours >= 24)
      report.ask.push({
        kind: 'worktree',
        label: `worktree ${name} (${wt.branch}, PR merged)`,
        path: wt.path,
        bytes: sizeBytes(wt.path),
        command: `git worktree remove ${JSON.stringify(wt.path)}`,
      });
  });
}

function collectSimulators(opts, report) {
  const devJson = out('xcrun', ['simctl', 'list', 'devices', '-j']);
  if (!devJson) return;
  const devices = JSON.parse(devJson).devices;
  const base = join(HOME, 'Library/Developer/CoreSimulator/Devices');
  const usedRuntimes = new Set();
  let unavailable = 0;
  for (const [runtime, list] of Object.entries(devices)) {
    for (const d of list) {
      usedRuntimes.add(runtime);
      if (d.isAvailable === false) unavailable++;
      const own = opts.simPrefixes.some((p) => d.name.startsWith(p));
      if (d.state !== 'Shutdown') {
        if (own) report.skipped.push({ what: `simulator ${d.name}`, why: d.state.toLowerCase() });
        continue;
      }
      // lastBootedAt is often missing: the data folder's date is the fallback.
      const lastBoot = d.lastBootedAt
        ? Date.parse(d.lastBootedAt)
        : mtime(join(base, d.udid, 'data'));
      if (Date.now() - lastBoot < 3 * DAY) continue;
      const bytes = sizeBytes(join(base, d.udid));
      if (bytes < 256 * 1024 ** 2) continue;
      report.ask.push({
        kind: own ? 'simulator' : 'simulator-other-project',
        label: `simulator ${d.name} (${runtime.split('.').pop()}, last used ${new Date(lastBoot).toISOString().slice(0, 10)})`,
        bytes,
        command: `xcrun simctl delete ${d.udid}`,
      });
    }
  }
  // Unavailable can mean "runtime unmounted for now": never removed without a look.
  if (unavailable)
    report.ask.push({
      kind: 'simulator-unavailable',
      label: `${unavailable} unavailable simulators (check first that their runtime is gone for good)`,
      bytes: 0,
      command: 'xcrun simctl delete unavailable',
    });
  const rtJson = out('xcrun', ['simctl', 'runtime', 'list', '-j']);
  if (!rtJson) return;
  for (const [id, rt] of Object.entries(JSON.parse(rtJson))) {
    const label = `runtime ${rt.platformIdentifier?.split('.').pop()} ${rt.version} (${rt.build})`;
    const unusable = rt.state && rt.state.startsWith('Unusable') && rt.deletable;
    // Several copies of one runtime can share a volume: deleting an "unusable"
    // copy can unmount the one the simulators use. Safe only when no simulator
    // uses that runtime at all.
    if (unusable && rt.runtimeIdentifier && usedRuntimes.has(rt.runtimeIdentifier))
      report.ask.push({
        kind: 'runtime-unusable-in-use',
        label: `${label}, unusable copy of a runtime that simulators use`,
        bytes: rt.sizeBytes ?? 0,
        command: `xcrun simctl runtime delete ${id}`,
      });
    else if (unusable)
      report.safe.push({
        kind: 'runtime-unusable',
        label: `${label}, unusable`,
        bytes: rt.sizeBytes ?? 0,
        command: ['xcrun', 'simctl', 'runtime', 'delete', id],
      });
    else if (rt.runtimeIdentifier && !usedRuntimes.has(rt.runtimeIdentifier))
      report.ask.push({
        kind: 'runtime-unused',
        label: `${label}, no simulator uses it`,
        bytes: rt.sizeBytes ?? 0,
        command: `xcrun simctl runtime delete ${id}`,
      });
  }
}

function collectAndroid(opts, report, ps) {
  const dir = join(HOME, '.android/avd');
  if (!existsSync(dir)) return;
  const running = new Set([...ps.matchAll(/-avd\s+(\S+)/g)].map((m) => m[1]));
  const prefixes = opts.simPrefixes.map((p) => p.trim().replace(/\s+/g, '_'));
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.avd'))) {
    const name = f.slice(0, -4);
    if (running.has(name)) {
      report.skipped.push({ what: `AVD ${name}`, why: 'running' });
      continue;
    }
    if (Date.now() - mtime(join(dir, f)) < 3 * DAY) continue;
    const bytes = sizeBytes(join(dir, f));
    if (bytes < 256 * 1024 ** 2) continue;
    const own = prefixes.some((p) => name.startsWith(p));
    report.ask.push({
      kind: own ? 'avd' : 'avd-other-project',
      label: `AVD ${name}`,
      bytes,
      command: `avdmanager delete avd -n ${name}`,
    });
  }
}

function collectXcode(report, ps) {
  const dd = join(HOME, 'Library/Developer/Xcode/DerivedData');
  const building = /xcodebuild|XCBBuildService/.test(ps);
  if (existsSync(dd)) {
    for (const f of readdirSync(dd)) {
      const p = join(dd, f);
      // Project folders end with a hash; shared module caches are left alone.
      if (!/-[a-z]{28}$/.test(f)) continue;
      if (building) {
        report.skipped.push({ what: `DerivedData ${f}`, why: 'an Xcode build is running' });
        continue;
      }
      if (Date.now() - mtime(p) > 7 * DAY)
        report.safe.push({
          kind: 'derived-data',
          label: `DerivedData ${f}`,
          path: p,
          bytes: sizeBytes(p),
        });
    }
  }
  const archives = join(HOME, 'Library/Developer/Xcode/Archives');
  if (existsSync(archives))
    for (const day of readdirSync(archives)) {
      const p = join(archives, day);
      if (Date.now() - mtime(p) > 90 * DAY)
        report.ask.push({
          kind: 'xcode-archive',
          label: `Xcode archives ${day}`,
          bytes: sizeBytes(p),
          command: `rm -rf ${JSON.stringify(p)}`,
        });
    }
}

function collectCaches(report, ps) {
  if (run('docker', ['info'], { timeout: 20_000 }).ok)
    report.safe.push({
      kind: 'docker-dangling',
      label: 'Docker dangling images',
      bytes: 0,
      command: ['docker', 'image', 'prune', '-f'],
    });
  if (existsSync(join(HOME, '.npm/_cacache'))) {
    if (/\bnpm (ci|install|i)\b/.test(ps))
      report.skipped.push({ what: 'npm cache', why: 'an npm install is running' });
    else
      report.safe.push({
        kind: 'npm-cache-verify',
        label: 'npm cache (garbage collection only)',
        bytes: 0,
        command: ['npm', 'cache', 'verify'],
      });
  }
  const info = [
    ['.gradle', 'Gradle caches (shared by every Android build)'],
    ['.npm', 'npm cache'],
    ['Library/Caches/CocoaPods', 'CocoaPods cache'],
    ['.colima', 'Docker VM (colima)'],
    ['.codex/sessions', 'Codex session history'],
    ['.claude/projects', 'Claude Code session history'],
    ['Library/Application Support/Claude/vm_bundles', 'Claude desktop VM bundles'],
  ];
  for (const [rel, label] of info) {
    const p = join(HOME, rel);
    if (existsSync(p)) report.info.push({ label, path: p, bytes: sizeBytes(p) });
  }
}

function applySafe(report) {
  const logDir = join(HOME, '.cache/disk-cleanup');
  mkdirSync(logDir, { recursive: true });
  for (const item of report.safe) {
    let ok = false;
    if (item.path) {
      // Re-check right before removing: still there, still not open.
      if (existsSync(item.path) && openBy(item.path).length === 0) {
        rmSync(item.path, { recursive: true, force: true });
        ok = true;
      }
    } else if (item.command)
      ok = run(item.command[0], item.command.slice(1), { timeout: 600_000 }).ok;
    item.done = ok;
    appendFileSync(
      join(logDir, 'log.jsonl'),
      JSON.stringify({
        at: new Date().toISOString(),
        kind: item.kind,
        label: item.label,
        bytes: item.bytes,
        done: ok,
      }) + '\n',
    );
  }
}

function printText(report) {
  const line = (i) =>
    `  ${String(gb(i.bytes)).padStart(6)} GB  ${i.label}${i.done === false ? '  (not removed)' : ''}`;
  const total = (xs) => gb(xs.reduce((s, x) => s + (x.bytes || 0), 0));
  console.log(
    `Free: ${report.freeBefore} GB → level ${(report.levelBefore ?? report.level).toUpperCase()}`,
  );
  if (report.applied)
    console.log(
      `After --apply-safe: ${report.freeAfter} GB free → level ${report.level.toUpperCase()} (APFS can take a few minutes to show all of it)`,
    );
  console.log(
    `\nSAFE (${total(report.safe)} GB)${report.applied ? ', removed' : ', run --apply-safe to remove'}:`,
  );
  report.safe.forEach((i) => console.log(line(i)));
  console.log(`\nASK the owner first (${total(report.ask)} GB):`);
  report.ask
    .sort((a, b) => b.bytes - a.bytes)
    .forEach((i) => console.log(`${line(i)}\n           ${i.command}`));
  console.log(`\nINFO, never removed by this script:`);
  report.info.forEach((i) => console.log(line(i)));
  console.log(`\nSkipped because in use:`);
  report.skipped.forEach((s) => console.log(`  ${s.what}: ${s.why}`));
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const ps = processes();
  const report = {
    freeBefore: freeGB(),
    safe: [],
    ask: [],
    info: [],
    skipped: [],
    applied: opts.apply,
  };
  report.level = levelFor(report.freeBefore, opts.thresholds);
  collectWorktrees(opts, report);
  collectSimulators(opts, report);
  collectAndroid(opts, report, ps);
  collectXcode(report, ps);
  collectCaches(report, ps);
  dropProtected(report, opts.protect);
  if (opts.apply) {
    applySafe(report);
    report.freeAfter = freeGB();
    // The level the skill acts on is the one after the safe pass.
    report.levelBefore = report.level;
    report.level = levelFor(report.freeAfter, opts.thresholds);
  }
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else printText(report);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url)))
  main();
