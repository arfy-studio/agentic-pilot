# Contributing

Thanks for helping. Contributions in English or French are welcome; the skills and reference docs are kept in English.

## What helps most

1. **A lesson from a real incident.** Something broke while you used the method: add it to [`plugins/pilot/reference/lessons.md`](plugins/pilot/reference/lessons.md) under the right heading, in two or three sentences: what happened, why, and the rule that prevents it. A lesson without an incident behind it is an opinion; open an issue instead.
2. **A gap in the adapter.** If you had to edit a skill for your project, the project-specific part probably belongs in `docs/pilot/PROJECT.md`. Propose the field in [`setup/templates/PROJECT.md`](plugins/pilot/skills/setup/templates/PROJECT.md) and make the skill read it.
3. **Another stack.** Notes for a stack the method has not been used on yet (Flutter, native Android, a framework for websites): commands, E2E tool, build and release steps.
4. **A profile or a learned rule.** A role the base profiles miss, or a rule your project learned with `/pilot:learn` that would help anyone in that role: add it to [`plugins/pilot/reference/agents/`](plugins/pilot/reference/agents/README.md), with the example that caused it and no project names.
5. **Bug fixes** in the scripts (`codex-review.sh`, `merge-pr.sh`, `security-gate.mjs`, `dashboard.mjs`, `disk-cleanup.mjs`, `release.mjs`), with a test in `tests/` that fails before the fix.

## Rules for changes

- **Every agent, not one.** What cannot work in all the agents pilot supports is not added, even if it is useful in some. A skill uses Claude Code's words; what another agent calls the same thing goes in [`hosts.md`](plugins/pilot/reference/hosts.md), not in each skill. A new skill keeps the line that points there and gets a row in [`portable/pilot/SKILL.md`](plugins/pilot/portable/pilot/SKILL.md) (`scripts/check.mjs` verifies both).
- **Keep skills generic.** No product, company, account, path or person names. Examples use neutral placeholders (`acme/app`, `vX.Y.Z`, `workstream A`).
- **No secrets, ever.** Not in examples, not in captures. Every PR is scanned with [gitleaks](https://github.com/gitleaks/gitleaks); run `gitleaks dir .` before you push.
- **Short and imperative.** A skill is read by a model at every use: every line costs context. Prefer one precise rule to three vague ones.
- **One topic per PR**, with a description that says why.
- **A change to the plugin is a new version.** Installed copies update when the number changes. In the same PR: the number in `plugin.json`, an entry in [`CHANGELOG.md`](CHANGELOG.md), and both READMEs brought up to date (current version, "What's new", and anything the change made false). How to choose the number and write the entry: [`releases.md`](plugins/pilot/reference/releases.md). Several PRs in one version: only the last one does it. When it is merged, [a workflow](.github/workflows/release.yml) creates the tag and the release from the changelog; nobody does it by hand.
- **Workflows**, ours and the templates: actions pinned to a full commit SHA with the version in a comment, permissions written down, `persist-credentials: false`, tools at a fixed version. Dependabot proposes updates for `.github/workflows/` only: carry them over to the templates in `setup` with the next version.
- **Scripts** stay dependency-free (bash, `gh`, `node` built-ins). Check them with `bash -n` and `node --check`, and describe how you tested them.
- Run the checks before opening the PR (the same ones run on every PR):
  ```bash
  node scripts/check.mjs
  claude plugin validate .
  node --test 'tests/*.test.mjs'
  ```
  `scripts/check.mjs` checks the manifests, each skill's frontmatter, script syntax, relative links, the workflows and the version (`--base origin/main` adds the check for a new number). CI also runs gitleaks and shellcheck.

## How a change is reviewed

The repository uses its own method: each PR gets a Codex review, findings are fixed until the review is favorable, then it is merged by the maintainer. Be ready for a round or two.

## Reporting a security issue

Do not open a public issue for a vulnerability in the scripts (for example a way to make `merge-pr.sh` merge an unreviewed commit). [Report it privately](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
