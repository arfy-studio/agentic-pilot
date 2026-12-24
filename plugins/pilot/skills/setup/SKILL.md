---
name: setup
description: Install the pilot method in a repository (mobile app or website) — creates docs/pilot/PROJECT.md with the product compass, docs/pilot/RULES.md, AGENTS.md for the Codex reviewer, the CLAUDE.md section, the PR template, GitHub labels and the review and merge scripts. Use once per project, before the first /pilot:start, or when a project is missing these files.
argument-hint: "[path to the repository, default: current]"
---

# Set up the pilot method in a project

Files to copy live next to this skill: `templates/` and `scripts/`. Read `../../reference/method.md` first.

1. **Look before asking.** Read the repository: README, package manifests, CI, existing `CLAUDE.md` / `AGENTS.md`, test and build scripts, design folder, `gh repo view`. Fill everything you can deduce. Note the mechanical guardrails already in place: compiler strict mode, linter and its ignored-debt files, import boundary rules, checks that block in CI.
2. **Create**, without overwriting anything that exists (merge by hand instead, and show the diff):
   - `docs/pilot/PROJECT.md` from `templates/PROJECT.md`, filled with what you found;
   - `docs/pilot/RULES.md` from `templates/RULES.md` (empty list);
   - `docs/pilot/DEVIATIONS.md` from `templates/DEVIATIONS.md` (header only), **only if the project targets more than one platform** (iOS, Android, web);
   - `docs/SECURITY.md` from `templates/SECURITY.md`: draft the threat model from the code (authentication, data, payments, keys, what an agent reads from outside). Leave "Accepted risks" empty: only the owner fills it, through step 4. A repository that already has a security policy at that path keeps it; add the threat model as a section;
   - `.claude/skills/verify/SKILL.md` from `templates/verify-skill.md`, **if the repository has none**: start the product from a clean checkout, drive one journey, and write down only what worked. If it cannot be started here, don't write a guess: list it as missing in the report;
   - `docs/pilot/agents/` from `../../reference/agents/` (the five profiles and the README). In each profile's "Load at start", replace each kind of skill with the exact name of the installed skill that fits (check the skills and connectors available in this session), or write `missing: <what to install>`. List the missing ones in the report;
   - in `PROJECT.md`, the "Models" section: keep the Claude Code aliases, and fill the Codex IDs from `codex debug models` (the strongest for reviews). If a model is not available on the owner's plan, take the closest one and note it;
   - `AGENTS.md` from `templates/AGENTS.md` (append a section if one exists);
   - the section `templates/CLAUDE-section.md` at the end of `CLAUDE.md`;
   - `.github/pull_request_template.md` from `templates/github/`;
   - `scripts/pilot/codex-review.sh` and `scripts/pilot/merge-pr.sh` from `scripts/` (executable).
   - `docs/pilot/dashboard.json`: the project's name, its icon if the repository has one, and its accent colour (fields in `../dashboard/SKILL.md`);
   - if the owner wants the web dashboard (ask in step 4): `scripts/pilot/dashboard/` from `../dashboard/scripts/` (the whole folder, `assets/` included) and `.github/workflows/pilot-dashboard.yml` from `templates/github/workflows/` (replace `main` with the default branch). Then enable GitHub Pages with the source "GitHub Actions" (`gh api -X POST repos/{owner}/{repo}/pages -f build_type=workflow`, or Settings → Pages). For a private repository, warn that a Pages site is usually public and leave the `PILOT_DASHBOARD_PUBLIC` variable to the owner.
3. **GitHub** (`gh`): labels `design`, `design-sync`, `bug`, `docs`, and `workstream:A`…`workstream:H` when missing. Branch protection on the default branch if the owner allows it: PR required, CI required.
4. **Ask the owner only what cannot be deduced**, in one short message: the product compass (3–6 lines), the platforms and languages, where the live mockups are, the security risks they accept, and whether they want the web dashboard on GitHub Pages. Offer a draft compass written from the README for them to correct.
5. Check the tooling and report what is missing: `gh auth status`, `codex --version` and `codex debug models` (the reviewer and its models), the E2E tool, simulators. If the project has no E2E tool yet, propose the default, e2e (`npx e2e init`, web and mobile; `../../reference/method.md`, Tests), and fill the E2E rows of `PROJECT.md`. Compare the guardrails of step 1 with `../../reference/method.md` (Enforcement) and list what is missing, strictest first; don't change the project's compiler or lint settings in this PR, propose one ticket per gap.
   **Unattended sessions**: workstreams run for hours only if permission prompts don't stop them. If the owner uses auto mode, suggest `/auto-mode-setup` once in a terminal: it drafts the trusted hosts and services into their own settings, which they review. Never edit their settings or widen permissions yourself.
6. Open a PR `chore: set up the pilot method` with these files. It follows the normal review loop.

Report: files created, what you filled, the skills missing per profile, the guardrails present and missing, what still needs the owner, then "Next: `/pilot:start X.Y.Z`".
