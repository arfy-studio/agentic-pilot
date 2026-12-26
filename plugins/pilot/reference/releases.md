# Versions, tags and releases

Anyone who opens the repository must be able to answer three questions without asking: which version is out, what is in it, and which commit it is. Four things say so, and they always agree:

| Where | Says | Written |
|---|---|---|
| `CHANGELOG.md` | what each version contains, newest first | before the build, in the version PR |
| `README.md` | the current version, what is new in it, how the product works now | in the same PR |
| Tag `vX.Y.Z` | the exact commit that was built | after the owner's OK |
| GitHub Release `vX.Y.Z · Title` | the text of the changelog, with a link to all changes | with the tag |

`scripts/pilot/release.mjs` checks the first two and creates the last two. Several READMEs (one per language): all of them.

## 1. Choose the number

`MAJOR.MINOR.PATCH`, decided when the version starts (`/pilot:start`) and confirmed when the changelog is written: the content decides, not the plan.

| Change | Example | When |
|---|---|---|
| **Patch** | 1.6.0 → 1.6.1 | only fixes; nobody has to learn anything |
| **Minor** | 1.6.1 → 1.7.0 | something new, or something that works differently |
| **Major** | 1.7.0 → 2.0.0 | people must act or relearn: data to convert, a feature removed, a rebuilt product; for a library or an API, any change that breaks code using it |

- `0.x`: the product is not settled yet. A minor may then change anything; say it in the notes.
- A beta of a version is `1.7.0-beta.1`. Store build numbers are separate and go up at every upload.
- A website has versions too: one per batch of changes the owner would describe in a sentence, not one per deploy.
- A number is used once. A release that was wrong is followed by a new version; its tag never moves and its number never comes back.

## 2. Write what it contains

One line per change, collected while it is fresh: each PR carries a **Release note** line (PR template), a sentence for the person who uses the product, or "none". Workstreams never edit `CHANGELOG.md` themselves: parallel PRs would all conflict on it. The version PR gathers the lines, then checks them against every PR merged since the last tag, so that nothing is missing and nothing is invented.

```markdown
## v1.7.0 · Dark mode and faster search (2026-03-14)

One or two sentences on why this version exists.

### Added
- Dark mode, which follows the phone's setting.

### Changed
- Search answers while you type.

### Fixed
- The app no longer closes when a photo is refused.

### Not tested yet
- Tablets larger than 11 inches.
```

- The heading is exactly `## vX.Y.Z · Title (YYYY-MM-DD)`; the title says the version in a few words. The script reads it. A project may keep an `## Unreleased` section on top.
- Sections, only those that have something: **Added, Changed, Fixed, Removed, Security**, then **Not tested yet** when there is something to admit. Say what people must do, if anything, first.
- Say what changed for the reader, not how: "Search answers while you type", not "refactor SearchProvider". Internal work that nobody sees gets one line at most.
- **What stays out**, of a public repository above all: names of customers and private projects, internal addresses, figures that are not public, credentials. A security fix is described once the fixed version is available: who is affected and what to do, not how to exploit it.
- The language is the repository's. Store release notes are a shorter text, drawn from this one.

## 3. Update the README

At each version, read the README as someone who has just arrived, and correct what the version made false: current version, install steps, commands, features, screenshots, limits. Its "What's new" section gives the current version in three lines at most and links to the changelog. Older versions live in the changelog only.

`node scripts/pilot/release.mjs check X.Y.Z --in README.md --in <file with the version>` must pass before the build. It proves that the number is there, not that the text is right: read it.

## 4. Publish

1. The version PR is merged and **its commit is what gets built**. A fix after that means a new candidate, and a line in the changelog.
2. Show the owner the version, the commit and the text of the release, in the same message as the request to submit or deploy. One OK covers all three.
3. Once the version is really out (approved in the store, live in production):
   ```bash
   node scripts/pilot/release.mjs publish X.Y.Z <sha that was built> --owner-ok "<their words>"
   ```
   The date in the heading is the day it is out: if a store took longer, correct it by a small PR first.
4. `node scripts/pilot/release.mjs status` must end with a tick. The version is not finished before.

A repository where merging is releasing (website, package) can publish from CI instead: `.github/workflows/pilot-release.yml` (template in `setup`) creates the tag and the release when the version PR is merged. The owner's OK is then the one given on that PR, and it is asked for with the text of the release in front of them.

A release text that contains a mistake: correct `CHANGELOG.md` by a PR, then the release on GitHub. A secret or private name in it: remove it at once, treat the secret as leaked, tell the owner.

## 5. Versions already shipped

A project that has never done this gets its past back once, with `/pilot:release history`:

1. List what was shipped: existing tags and releases, version bumps in the git history (`git log -G'"version"' -- package.json` or the file that holds it), closed milestones, store history.
2. For each version, find **the commit that was built**, with its evidence. No commit can be proved: the version gets no tag, and its entry carries the line `_Not tagged: commit unknown._`, which the script respects. Never guess one.
3. Write each entry from the commits and PRs between two versions. Say in the introduction of the changelog that these were written afterwards, and when. A version without reliable information gets one line that says so.
4. Show the owner the table (version, date, commit, title) and the texts. One OK covers the list as shown.
5. Merge the changelog, then publish from the oldest to the newest.
   - **From the owner's computer**: `release.mjs publish` for each version.
   - **From CI**: write the commit under each heading as `<!-- commit: <40-character SHA> -->` (invisible, and kept out of the release). The workflow then writes the releases, but GitHub can refuse it a tag on an old commit ("Resource not accessible by integration"), and a cloud session may not be allowed to create tags at all. In both cases, push the past tags once from the owner's computer, then run the workflow again: it uses the tags it finds. New versions are not affected.
