# The security gate: one exact commit, before it goes out

[`security.md`](security.md) says what is protected and who decides. [`security-playbook.md`](security-playbook.md) explains why each point matters, with its sources. This page is the check itself: `scripts/pilot/security-gate.mjs` reads one commit, runs the scanners, lists what a person or an agent must still read, and gives a verdict that a script can use.

**It is defensive only.** It reads code, configuration, dependencies and settings. No intrusion test, no scan of a live service, no attempt to use a flaw. A secret is reported by its kind, file and line, never by its value. A pass means that these checks found nothing on this commit, not that the product is secure.

## 1. When it runs

It takes a commit, never a branch name: a version that leaves straight from `main` is checked like any other.

| Moment | Stage | Who runs it |
|---|---|---|
| A PR that touches a sensitive file (`sensitive-paths.sh` lists at least one), on its head SHA, before the owner is asked | `pr` | the workstream, `/pilot:fix-review` |
| The candidate of a release, at the freeze and during its tests | `candidate` | acceptance |
| Just before asking for the OK to submit an app | `pre-submit` | acceptance |
| Just before a production deploy | `production` | acceptance, or the session that deploys |

**Websites.** The gate is due when the change touches sign-in, payments, forms, API routes, server actions, middleware, the database, environment variables or dependencies. Merging to `main` deploys by itself: the gate runs on the PR, before the merge, even when no file of it is in the sensitive list. A change of text or style alone does not need it; the weekly `/pilot:maintain` covers the rest.

**Which version, which candidate.** The version is read from the file that the build reads: `app.json`, `app.config.*`, `package.json`, then `CHANGELOG.md`. The candidate is the `Candidate SHA:` line of `PILOT.md`: the script refuses another commit. A project that keeps either elsewhere says where in `PROJECT.md` ("Security gate") and passes `--version`.

## 2. How to run it

In a clean checkout of that commit (`git worktree add --detach <folder> <sha>` if yours has moved on), with the options of `PROJECT.md`:

```bash
node scripts/pilot/security-gate.mjs run --sha <sha> --stage pr --base <sha of the base>
node scripts/pilot/security-gate.mjs run --sha <sha> --stage candidate --base <sha of the last release>
```

It refuses (exit code 2) a modified copy or another commit. It writes nothing but its own files, uses the network only through the dependency scanner (and `go run`, which downloads the scanner you name) and, from the candidate on, through `gh api` to read GitHub's settings, and prints the checks still open, with where to look.

1. **Read each open check**, starting with the places listed. They are a start, not the whole list. The best reader did not write the code: another session, or the reviewer of the PR.
2. **Record what was seen**, one line per check:
   ```bash
   node scripts/pilot/security-gate.mjs record server-access pass --evidence "read app/api/*/route.ts: each calls requireUser(); npm test access: 14 refused" --sha <sha> --stage candidate
   node scripts/pilot/security-gate.mjs record server-access finding --severity high --at app/api/export/route.ts:12 --evidence "no session check before the query" --fix "call requireUser() first" --sha <sha> --stage candidate
   ```
   `not-applicable` needs its reason too, and is refused for the two scans. `clear` withdraws a mistaken finding and leaves a trace in the report.
3. **Run it again**: the verdict now counts what was recorded.

| Exit code | Verdict | What happens next |
|---|---|---|
| 0 | `pass`, `pass_with_accepted_risks` | go on |
| 1 | `blocked` | fix it in a new commit, or the owner accepts the risk (§6) |
| 3 | `needs_review` | nothing blocks, but a check on a sensitive area was not done: do it, or tell the owner what was not checked and wait for their OK |
| 2 | none | refused: nothing was checked |

What was recorded stays valid for the same code: the `pre-submit` run after a `candidate` only repeats the scans. New code or configuration, everything is read again. A commit that only touches the version's tracking files (report, marker, `PILOT.md`) changes nothing. A file added then removed in between does: the history keeps it, so the gate runs again. These notes live in this computer's Git folder; elsewhere, the committed marker still answers:

```bash
node scripts/pilot/security-gate.mjs status --sha <sha>
```

## 3. What is checked

The project's type comes from its files, and a monorepo can have several. A type that was not found is added with `--types`. Not every stack can be recognised: no known type is an open check, not a pass.

**By the script, always**

| Check | On a PR | On a candidate and after |
|---|---|---|
| `secrets` (gitleaks) | every commit of the PR, merges included | the whole history |
| `dependencies` (OSV) | known flaws that the PR adds or makes worse | the whole repository |
| `lockfiles`, `env-files` | the files it touches | all of them: no real value tracked, `.env*` ignored except `.env.example` |
| `new-packages`, `guardrails` | listed for reading: added packages, and those that start to run a script when installed; workflows, pilot's scripts, Git hooks, editor tasks, agent settings and instructions | the same, since `--base` |
| `configuration` | the files it touches, without what they already had | all of them |
| `older-keys` | the files it touches: Supabase's `anon` and `service_role` keys, for information | all of them |
| `github-settings` | not read | the repository's settings, with `gh`, read only |

**What `configuration` reports**

| Found | Severity |
|---|---|
| the code of a pull request checked out in `pull_request_target` or `workflow_run` | high |
| a title, body, branch name or message placed in a command: high when the workflow has the repository's rights, medium otherwise | high or medium |
| a character that hides text or reverses its direction; low in a translation file | high |
| an action without its full commit SHA (or `.github/workflows/actions.lock`); low for GitHub's own | medium |
| a job without written permissions | medium |
| a tool or an MCP server downloaded without a version, or a script piped to a shell | medium |
| the waiting period for new packages set to zero, or install scripts allowed for all | medium |
| a checkout that leaves its Git token behind | low |

**What `github-settings` reads**: the default branch (pull request, checks, force push, deletion), the bypass list, secret scanning, push protection, private reporting, `SECURITY.md`, Dependabot security updates, and, once there is a release, whether it and its tag can change. It never changes one. A setting that this access cannot read is named "not readable" and keeps the check open, never passed: the owner looks at it, and what they saw is recorded. On a private repository, secret scanning and push protection are not reported as missing, because they depend on the plan. `--repo owner/name` when `origin` is not the GitHub address.

On a PR, scanner exceptions and accepted risks come from the base: a change cannot excuse itself.

**By a reader, according to the type** (the script prints the full question)

| Type | Checks |
|---|---|
| every PR | `change`: the whole diff, read as an attacker would |
| mobile | `mobile-keys`, `mobile-storage`, `mobile-links`, `mobile-permissions`, `mobile-purchases`, `mobile-logs`, `mobile-updates` |
| web | `web-headers`, `web-forms`, `web-public-variables`, `server-access` |
| backend | `server-access`, `database-access`, `migrations-applied`, `scheduled-jobs`; on Supabase, also `database-functions`, `database-views`, `edge-functions`, `storage-buckets` |
| AI | `ai-key`, `ai-untrusted-text`, `ai-actions`, `ai-limits`, `ai-privacy`, `ai-hostile-test` ([`ai-features.md`](ai-features.md) §4) |

- **On a PR, only what it concerns.** A check whose files the PR does not touch is listed as "outside this change", so the reader sees what was left out.
- **A static site** (no account, no form, no server code) gets the light check: secrets, dependencies, environment files, guardrails, headers.
- **Headers are read in the configuration.** Nothing is sent to the live site, unless the owner allows reading its public headers in `PROJECT.md`.
- **Migrations against what is applied**: only with read-only access. Without it, the check stays open.

**A scanner that is missing or stops halfway leaves its check "not verified"**, never passed. Give its command with `--gitleaks` or `--osv` (the two of `PROJECT.md`), or record the link to its green run on this commit in CI. A result the scanner did give cannot be changed by hand: a false alarm is handled in its own exceptions file, by a PR that the owner approves.

## 4. Severity

| Severity | Examples | Effect |
|---|---|---|
| **Blocking** | a real secret exposed; another user's data within reach; a paid right without paying; an exposed table without access rules; a public function that accepts an unchecked call; a malicious package | nothing goes out: merge, build, submission, deploy |
| **High** | a flawed package in the shipped product (score of 7 or more, or unknown); a critical header missing on a site with accounts; sensitive data stored in plain text | the same: on a PR, fixed or accepted by the owner before the merge |
| **Medium** | a missing second line of defence; no rate limit, without a proven abuse; a flawed development tool | written down, ticket proposed |
| **Low** | hygiene, documentation | written down |

## 5. Evidence

A finding has its identifier, severity, file and line (or setting), the commit, what was run or read, what was seen, and a fix, without the way to exploit it. A pass says what was read. "Looks fine" is not evidence: leave the check open. A doubt that could not be confirmed is an open check too, not a finding.

## 6. Exceptions

Only the owner accepts a risk, in writing. **An agent never creates one, extends one or rewrites its words.** They are rows of "Accepted risks" in `docs/SECURITY.md` (another file: `--risks-file`), merged like any sensitive change:

| Finding | Why it is acceptable | Limit | Applies to | Expires | Owner's words (date) |
|---|---|---|---|---|---|
| `GHSA-xxxx-xxxx-xxxx-1a2b3c` | the flawed function is never called | until the update in vX.Y.Z | vX.Y.Z, or a full commit SHA | YYYY-MM-DD | "yes, for this version" (YYYY-MM-DD) |

- A row that is expired, incomplete, or written for another version or commit does not count, and the report says so.
- **The candidate stays the same commit.** The exception is merged on the base afterwards: `--risks-at <sha of that merge>` reads it there. Not on a PR: there, exceptions are read at `--base` only, so pass the new commit of the base.
- `node scripts/pilot/security-gate.mjs risks` lists those that are expired or incomplete.

## 7. What it leaves

**The report**, for people, and next to it **the marker**, for tools: `docs/versions/vX.Y.Z/security/SECURITY-GATE-<stage>-<short sha>.md` and `.json`, or `docs/security/gates/` in a project without `docs/versions/`. A CI that refuses files there: `--out <folder>`. Commit them with the version's tracking files, after the candidate. **On a PR, nothing is written in the repository**: its summary goes in the PR (§8).

**Who can read the repository matters.** By default the committed files hold the verdict and the figures only, and the full report stays in the Git folder, which is never pushed. `--visibility private` commits the whole report: only for a repository that is private. The details of an unfixed flaw never go in a public PR, issue or commit, and a real secret is told to the owner privately, at once.

```json
{
  "schema": 1,
  "kind": "pilot-security-gate",
  "stage": "candidate",
  "version": "1.2.3",
  "sha": "<40 characters>",
  "base_sha": "<40 characters, or null>",
  "project_types": ["mobile", "backend"],
  "verdict": "pass",
  "counts": { "blocking": 0, "high": 0, "medium": 0, "low": 0, "not_verified": 0 },
  "accepted_risks": [],
  "report": "docs/versions/v1.2.3/security/SECURITY-GATE-candidate-<short sha>.md",
  "checked_at": "<ISO 8601>"
}
```

`verdict` is `pass`, `pass_with_accepted_risks`, `needs_review` or `blocked`. `counts` leaves out accepted risks, which are listed apart. Another tool can read the marker to know that a commit was checked, at which stage and with what result. It is a record, not a lock: anyone who can commit can write one, and it does not replace an outside audit.

## 8. In a pull request

One line in the "Security" part of the PR, and in the message that asks for the owner's OK:

> Security gate · pr · `<short sha>`: needs review · 0 blocking · 0 high · 1 medium · 1 not verified (`migrations-applied`: no read-only access)

In a public repository, stop after the figures. The rule of `merge-pr.sh` does not change: a sensitive PR still needs `--owner-ok`, whatever the verdict, and a blocked one is not proposed to the owner as ready.

## 9. Limits

- The places to look come from file names and words in the code. An unusual layout escapes them: hence the `change` check on every PR, and `--types`.
- The lists of SQL objects to look at come from the migration files, not from the database.
- Workflows are read line by line, not run: an unusual way of writing one can escape. The same goes for commands built from variables.
- `github-settings` sees neither the people, the apps, the deploy keys nor the tokens: those are in the monthly list ([`security-checklists.md`](security-checklists.md) §4).
- The scanners know only published flaws and known kinds of keys.
- It stops an agent that forgets, not one that was hijacked (`security.md` §2).
