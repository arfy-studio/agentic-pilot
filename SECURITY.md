# Security policy

## Supported versions

Only the [latest release](https://github.com/arfy-studio/agentic-pilot/releases/latest) receives security fixes. To update, use your agent's line in [Get started](README.md#1-once-on-your-computer); a project already set up receives the new files at its next `/pilot:start`.

## Reporting a vulnerability

**Do not open a public issue, discussion or pull request.** [Report it privately on GitHub](https://github.com/arfy-studio/agentic-pilot/security/advisories/new). Only the maintainers can read it.

Please say:
- the version of pilot, and the file or command concerned;
- what someone could do with it, and what they need first;
- the steps to reproduce it, on a test repository.

Never include a real key, token or personal data, even one that has expired.

## What counts

- A script that can be made to do what it promises to refuse: `merge-pr.sh` merging a commit that was not reviewed, `disk-cleanup.mjs` deleting a protected path, `release.mjs` moving a published tag.
- A workflow or a template that gives more access than it needs, or that runs code from a pull request with that access.
- Text written by a stranger (issue, comment, pull request) that the skills make an agent obey.
- A secret or private data in this repository or its history.

A flaw in an agent itself, such as Claude Code or Codex, goes to its publisher.

## What happens next

The report is confirmed or refused in the same private page. A confirmed flaw is fixed in a new version, then described in its release. We publish no details before the fix is out. This is a small project: no response time is guaranteed.
