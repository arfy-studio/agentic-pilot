---
name: setup
description: Install the pilot method in a repository (mobile app or website) — creates docs/pilot/PROJECT.md with the product compass, docs/pilot/RULES.md, AGENTS.md for the reviewer, the section for the builder, the PR template, GitHub labels and the review and merge scripts. Use once per project, before the first /pilot:start, or when a project is missing these files.
argument-hint: "[path to the repository, default: current]"
---

# Set up the pilot method in a project

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Files to copy live next to this skill: `templates/` and `scripts/`. Read `../../reference/method.md` first.

0. **Something to install into.** `gh pr create` needs a GitHub repository with at least one commit on its default branch.
   - No git repository, or no GitHub remote: propose a repository name and, on the owner's OK, create it **private** (`git init -b main` if needed, a first commit, `gh repo create <name> --private --source . --push`). Read `git status` before a first commit: no secret, no build output.
   - Empty GitHub repository: push a first commit with a README of a few lines.
   - No product yet (nothing to read in step 1): find out what it is and for whom with Mode 3 of `../product-call/SKILL.md` (its page gives the draft compass), and ask in step 4 on which platforms. The stack is a technical choice: propose it in the setup PR.
1. **Look before asking.** Read the repository: README, package manifests, CI, existing `CLAUDE.md` / `AGENTS.md`, test and build scripts, design folder, `gh repo view`. Fill everything you can deduce. Note the mechanical guardrails already in place: compiler strict mode, linter and its ignored-debt files, import boundary rules, checks that block in CI.
2. **Create**, without overwriting anything that exists (merge by hand instead, and show the diff):
   - `docs/pilot/PROJECT.md` from `templates/PROJECT.md`, filled with what you found;
   - `docs/pilot/RULES.md` from `templates/RULES.md` (empty list);
   - `docs/pilot/DEVIATIONS.md` from `templates/DEVIATIONS.md` (header only), **only if the project targets more than one platform** (iOS, Android, web);
   - `docs/SECURITY.md` from `templates/SECURITY.md`: draft the threat model from the code (authentication, data, payments, keys, what an agent reads from outside). Leave "Accepted risks" empty: only the owner fills it, through step 4. A repository that already has a security policy at that path keeps it; add the threat model as a section;
   - `.claude/skills/verify/SKILL.md` from `templates/verify-skill.md`, **if the repository has none**: start the product from a clean checkout, drive one journey, and write down only what worked. If it cannot be started here, don't write a guess: list it as missing in the report;
   - `docs/pilot/agents/` from `../../reference/agents/` (the five profiles and the README). In each profile's "Load at start", replace each kind of skill with the exact name of the installed skill that fits (check the skills and connectors available in this session), or write `missing: <what to install>`. List the missing ones in the report;
   - in `PROJECT.md`, the "Models" section: keep the Claude Code aliases, and fill the Codex IDs from `codex debug models` (the strongest for reviews). If a model is not available on the owner's plan, take the closest one and note it. Building with OpenCode, Hermes or OpenClaw: add the column "Your agent" with one model per tier, from the ones it has;
   - in `PROJECT.md`, "Agents": the agent that builds (the one you are running in) and the reviewer (`../../reference/hosts.md`, "Who reviews"), among those installed and signed in here;
   - `AGENTS.md` from `templates/AGENTS.md` (append a section if one exists);
   - the section `templates/CLAUDE-section.md`, at the end of `CLAUDE.md` when Claude Code builds, at the end of `AGENTS.md` when another agent does. Both build here: put it in `AGENTS.md`, and in `CLAUDE.md` one line that says to read it;
   - `.github/pull_request_template.md` from `templates/github/`;
   - `scripts/pilot/codex-review.sh` and `scripts/pilot/merge-pr.sh` from `scripts/` (executable).
   - `.github/workflows/checks.yml`, **only if no check runs on pull requests**: `merge-pr.sh` refuses a PR without one. Run the project's typecheck, lint and tests; in a repository without code, `bash -n` on `scripts/pilot/*.sh`, until the first ticket adds the real checks;
   - `docs/pilot/dashboard.json`: the project's name, its icon if the repository has one, and its accent colour (fields in `../dashboard/SKILL.md`);
   - if the owner wants the web dashboard (ask in step 4): `scripts/pilot/dashboard/` from `../dashboard/scripts/` (the whole folder, `assets/` included) and `.github/workflows/pilot-dashboard.yml` from `templates/github/workflows/` (replace `main` with the default branch). Then enable GitHub Pages with the source "GitHub Actions" (`gh api -X POST repos/{owner}/{repo}/pages -f build_type=workflow`, or Settings → Pages). For a private repository, warn that a Pages site is usually public and leave the `PILOT_DASHBOARD_PUBLIC` variable to the owner.
3. **GitHub** (`gh`): labels `design`, `design-sync`, `bug`, `docs`, and `workstream:A`…`workstream:H` when missing. Branch protection on the default branch if the owner allows it: PR required, CI required.
4. **Ask the owner only what cannot be deduced**, in one short message: the product compass (3–6 lines), the platforms and languages, where the live mockups are, the security risks they accept, and whether they want the web dashboard on GitHub Pages. Offer a draft compass written from the README for them to correct.
5. Check the tooling and report what is missing: `gh auth status`, the reviewer named in `PROJECT.md` (`codex --version` and `codex debug models`, `claude --version` or `opencode --version`), the E2E tool, simulators. If the project has no E2E tool yet, propose the default, e2e (`npx e2e init`, web and mobile; `../../reference/method.md`, Tests), and fill the E2E rows of `PROJECT.md`. Compare the guardrails of step 1 with `../../reference/method.md` (Enforcement) and list what is missing, strictest first; don't change the project's compiler or lint settings in this PR, propose one ticket per gap.
   **Website**: tell the owner that impeccable's detector exists as an optional extra (`../../reference/design-quality.md` §5), what it adds and that it downloads a program. Install nothing yourself; without it, the method works the same.
   **Unattended sessions**: workstreams run for hours only if permission prompts don't stop them. If the owner uses Claude Code's auto mode, suggest `/auto-mode-setup` once in a terminal: it drafts the trusted hosts and services into their own settings, which they review. Never edit their settings or widen permissions yourself.
6. Open a PR `chore: set up the pilot method` with these files. There is no pilot yet, so this session takes it to the end: Codex review and fixes (`../fix-review/SKILL.md`), the owner's OK on the compass and the accepted risks, then the merge with `scripts/pilot/merge-pr.sh` and an up-to-date local default branch. **Setup is finished when this PR is merged**, not when it is opened: `/pilot:start` reads these files from the default branch.

Report: files created, what you filled, the skills missing per profile, the guardrails present and missing, what still needs the owner, then the exact next command with its number: "Next: `/pilot:start 1.6.1`" (the version after the last one released, `0.1.0` for a new product).
