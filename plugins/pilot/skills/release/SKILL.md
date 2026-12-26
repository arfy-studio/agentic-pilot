---
name: release
description: Number, describe and publish a version — write its CHANGELOG entry from the merged PRs, bring the README up to date, then create the tag on the built commit and the GitHub Release after the owner's OK. Also gives past versions their tags and releases. Use with "/pilot:release X.Y.Z", "/pilot:release history", when a version ships, or when the owner asks for release notes, a changelog, a tag or a version number.
argument-hint: "X.Y.Z | history"
---

# Release a version

> Not in Claude Code? Read `../../reference/hosts.md` first: it translates the commands, sessions, subagents and reviewer named here.

Read `../../reference/releases.md`: the numbers, the format and what stays out of a public text are there. Then `docs/pilot/PROJECT.md`, section "Versions and releases".

`scripts/pilot/release.mjs` or `CHANGELOG.md` missing from the project: add them as `../setup/SKILL.md` step 2 says, in the PR below. A project with its own changelog format or release tool keeps it: apply the same rules with that tool, and write it in `PROJECT.md`.

## `X.Y.Z`: prepare

In the version PR (the one that bumps the number, cut from the PR base), before the build:

1. List every PR merged since the last tag (`git log --first-parent v<last>..<base>`, then each PR's "Release note"). A PR without that line: read it and write the line.
2. **Check the number** against what the version really contains. It does not fit (a new feature in a patch): propose the right one to the owner before going on.
3. Write the entry in `CHANGELOG.md`, and update every README and every file that holds the version.
4. `node scripts/pilot/release.mjs check X.Y.Z --in <each of these files>`.
5. The PR goes through the usual review. Ask the reviewer to compare the entry with the merged PRs: a change that is missing, or claimed and absent, is a finding.

## `X.Y.Z`: publish

Only once the version is out, or in the same OK as its submission or deploy:

1. `node scripts/pilot/release.mjs status`: an older version without a tag or a release is dealt with first (`history`).
2. Show the owner, if it is not done: version, commit, text of the release. Wait for their explicit OK.
3. `node scripts/pilot/release.mjs publish X.Y.Z <sha> --owner-ok "<their words>"`. In a project that publishes from CI, check the workflow's run instead of running it.
4. Open the release and read it as a visitor would. `status` ends with a tick: give the owner the link.

## `history`

Follow `../../reference/releases.md` §5. Prepare everything first and ask once, with the whole list. Hand the reading of the git history to `scout`.
