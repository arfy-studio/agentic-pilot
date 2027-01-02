# Changelog

Every version of pilot, newest first. Each one has a git tag and a [GitHub Release](https://github.com/arfy-studio/agentic-pilot/releases) with the same text.

pilot is still before 1.0: a new minor version (`0.18.0`) adds something or changes how the method works, a patch (`0.18.1`) only fixes. What each number means, and how a version is published: [`releases.md`](plugins/pilot/reference/releases.md).

v0.8.0 is the first public version. The ones before it were never published, so they have no tag here. The releases of v0.8.0 to v0.17.0 were written afterwards, on 2026-12-26, from the commits and pull requests of each version.

## v0.25.1 · Pictures no longer stop the security gate (2027-01-02)

### Fixed
- The bytes of a picture can form an invisible character by chance. The security gate reported it as a high finding and blocked. Pictures, fonts, sounds, videos and archives are now left out of that search. Text files, SVG included, are still read.

## v0.25.0 · A security gate, a playbook and checklists (2027-01-02)

A version can leave straight from `main`, without a release branch, and a check tied to a branch name misses it. pilot now has a security gate that takes a commit, not a branch: before a sensitive pull request is merged, on each release candidate, and before each submission or production deploy. It only reads: no attack, no scan of a live service. With it come the reasons and the sources, and a short list for each moment. It is two scripts and text, the same for every agent.

### Added
- `security-gate.mjs`, installed in your project: it runs the secret and dependency scanners, finds what kind of project it is (mobile, web, backend, AI, or several), and lists what a reader must still check, with where to look. A static site gets a light version.
- It also reads what can turn a repository against its owner: workflows (actions that can change, outside code or text with the repository's rights, missing permissions, tools without a version), package managers whose protections are off, packages that start to run a script when installed, MCP servers without a version, characters nobody sees, and Supabase's older keys.
- From the candidate on, it reads GitHub's settings with `gh`: protected branch, bypass list, secret scanning, Dependabot, tags and releases. It never changes one, and a setting it cannot read is "not verified".
- A clear verdict: pass, pass with accepted risks, needs review, or blocked. A tool that is missing, or a check nobody did, is written "not verified", never "pass".
- A report for people and a small JSON file for tools, for each release. By default they hold only the verdict and the figures, because a public repository must not describe an open flaw.
- [`security-playbook.md`](plugins/pilot/reference/security-playbook.md): what to protect and why, for the repository, the packages, the agents, mobile, web, AI features, accounts, and the day something goes wrong. 56 numbered sources, read again for this version.
- [`security-checklists.md`](plugins/pilot/reference/security-checklists.md): a new repository, every pull request, every release, every month. What only you can do is marked.
- [`security-gate.md`](plugins/pilot/reference/security-gate.md): what is checked, what blocks, what counts as evidence.

### Changed
- `/pilot:acceptance` runs it on the candidate and again just before asking for your OK. `/pilot:fix-review` runs it on a sensitive pull request before you are asked. Your OK is still needed, whatever the verdict.
- Git hooks, editor tasks and development containers can start a program by themselves: changing one now needs your OK before the merge.
- A risk you accept now says what it applies to and when it expires. Once expired, or for another version, it no longer counts, and `/pilot:maintain` tells you.

### What to do
- A project already set up receives the scripts at its next `/pilot:start`, in a small pull request that you approve. Risks you accepted earlier have no expiry date: you will be asked for one, and they do not count for this check until then.

### Security
- Two alerts of GitHub's code scanning in the dashboard and the release script. Reading the code, we found no way to use them; the lines are now stricter.

### Checked
- 50 tests on temporary projects, run at every pull request. The secret scan was also tried with the real gitleaks: it finds a key typed while resolving a merge conflict, which gitleaks alone misses by default.

### Not tested yet
- The dependency scan with the real OSV service: its answers are simulated in the tests, in the format of its source code.
- The reading of GitHub's settings was tried on this repository only.
- A full version shipped with the gate, and its reading steps with each agent.

## v0.24.1 · Workflows with fixed versions and fewer rights (2027-01-02)

A workflow runs programs written by others, with access to your repository. This version fixes what each one runs and what it may do, here and in the projects that use pilot. It is configuration and text: it works with every agent.

### Added
- `SECURITY.md`: how to report a flaw in pilot in private. `/pilot:setup` offers the same page to a public repository.
- `.github/dependabot.yml`, here and as a template: one pull request a month when the actions have new versions.
- `CODEOWNERS` on what protects this repository.
- `scripts/check.mjs` refuses a workflow with an action on a tag, without written permissions, with a Git token left behind by checkout, or with a tool that has no fixed version.

### Changed
- The release and dashboard workflows pin their actions to an exact commit, and each job receives only the rights it needs.
- A project already set up receives the updated workflows at its next `/pilot:start`, in a small pull request that you approve. Its required checks keep their names.
- A change to `.github/dependabot.yml` now needs the owner's OK before the merge, like a change to a workflow.

### Security
- The search for secrets sees a key typed while resolving a merge conflict. gitleaks skips those commits by default.
- The security workflow installed in projects stops when Git cannot read the commits to scan, instead of finding nothing.
- In this repository, a pull request can no longer add its own exception to the search for secrets.

### Not tested yet
- The dashboard workflow with its reduced rights, on a real repository.

## v0.24.0 · A site is rebuilt only when it changes (2026-12-30)

Many hosts rebuild a website at every push, even when only the app next to it changed, and bill each build. pilot now checks this in every project that deploys a site, and has the setting ready. It is text and one line of configuration: it works with every agent.

### Added
- [`web-hosting.md`](plugins/pilot/reference/web-hosting.md): how to find out what the bill comes from, and how to build only when the site changes, on Vercel first, then Netlify, Cloudflare and Coolify.
- For Vercel, a ready-made command that does not lose a change to the site when several commits are pushed together, and builds when it is not sure.
- "Web hosting" in `PROJECT.md`: for each site, the paths that rebuild it.
- `/pilot:maintain hosting`: looks for deployments that had no reason to happen.

### Changed
- `/pilot:setup` checks this for a website, and `/pilot:start` does it once for a project already set up. Nothing changes on your hosting account without your OK.

### Checked
- The Vercel command, on real Git repositories downloaded the way Vercel does it (last ten commits): eight cases, run at every pull request.

### Not tested yet
- The command on Vercel itself, and the settings of the other hosts, which come from their documentation.

## v0.23.0 · The choices you didn't make (2026-12-27)

A request never says everything. When an agent settles a visible detail by itself, you now hear about it with the result, instead of finding it later. Everything here is text: nothing depends on which agent you use.

### Added
- With each preview and each merged change, a short list of the choices of taste the agent made alone: what it chose, the options it set aside, and why. Five at most, the most visible first, never technical ones.
- "Choices made alone" in the pull request template and in each workstream's file. They are noted when they are made, not rebuilt at the end.

### Changed
- A choice you change counts as something you turned down: it is fixed, and a reason that holds elsewhere goes to your taste page. Saying nothing blocks nothing, and is never recorded as your taste.
- A choice that changes what the product does, or that is hard to undo, is still asked before, not listed after.
- A project already set up receives this at its next `/pilot:start`, in a small pull request that you approve.

### Checked
- In the eight agents, with the real tools and a simulated model: the new instruction reaches the model, and it can read the updated method and skills.

### Not tested yet
- The list with a real model, on a real version: whether agents notice their own choices, and pick the five that matter.

## v0.22.0 · Your taste, proven lessons (2026-12-27)

Your taste is now written down from your own choices, and a lesson has to work before it becomes a rule. The protection of your main branch moves to GitHub, which applies it whatever the agent. Everything here is text and GitHub settings: nothing new runs on your computer, and nothing depends on which agent you use.

### Added
- `docs/pilot/TASTE.md`: what you chose, what you turned down and why, in your words. Read before a screen is drawn or judged.
- For a kind of screen that is new to the product, two or three directions to choose from instead of one.
- A ready-made GitHub rule for the main branch: no forced push, no deletion, nothing without a pull request whose required checks are green. `/pilot:setup` shows it and turns it on with your OK; `/pilot:start` proposes it once to projects already set up.

### Changed
- When you turn something down without saying why, you are asked once, in one sentence. The work does not wait for the answer.
- The second opinion on a mockup judges it against your charter and your taste, quotes the line it goes against, and does not redraw.
- `/pilot:learn` replays the few rules that matter most on the case that caused them, with and without the rule. One that changes nothing is reworded, turned into a check or dropped.
- When a request leaves out what it is for, its context, the result, what to avoid or how to check it, the agent names what is missing. Still two questions at most, and only if the answer changes the work.
- A project already set up receives all this at its next `/pilot:start`, in a small pull request that you approve.

### Security
- The GitHub rule covers what is on GitHub. It does not protect the files on your computer, does not know whether the reviewer approved a pull request, and can be removed by an agent that holds an administrator's access.
- GitHub offers it for public repositories on every plan, and for private ones on the paid plans.

### Checked
- In the eight agents, with the real tools and a simulated model: the project's new instructions reach the model, and it can read the taste page and the updated skills.

### Not tested yet
- The taste page, the replay of lessons and the new questions with a real model, on a real version.
- Turning the rule on through `/pilot:setup`. The repository of pilot itself runs on the same rule.

## v0.21.0 · Less taken on trust (2026-12-26)

Agents sometimes say that they read what they never opened, tidy up files that are not theirs, or write code that satisfies the test and nothing else. This version checks the first one with a script and gives rules for the other two. It also covers a gap: how to test a product that contains an AI. It started from Stanford's CS 329Z course and the studies it led to.

### Added
- Each review ends with what the reviewer was really shown, measured from its own session log: every changed line, or the files that are missing. Works with Codex, Claude Code and OpenCode.
- When files are missing, the script sends the reviewer back once to read them, before anything is posted. This costs a second pass, only in that case.
- `reference/ai-features.md`: for a feature that calls an AI model, how to write its cases, run them several times, judge the answers, and limit what the model can reach when a text tries to give it orders. Planning, checking, review and acceptance now ask for it.

### Changed
- An agent deletes only what it created or what its ticket names. Anything else is left in place and reported. Each brief says what may be deleted.
- Code that recognises the test instead of doing the job, and a deletion that nothing explains, now block a pull request.
- The trial of a new model replays each ticket three times instead of once.
- The review script needs `review-coverage.mjs` next to it. A project already set up receives both at its next `/pilot:start`, in a small pull request that you approve.

### Fixed
- Codex cuts the long output of a command before its model reads it, so part of a large diff could go unread without a word. The reviewer is now told to read in pieces, and the measure shows what was cut.

### Not tested yet
- A full review with a real model. The three reviewers were run for real, in their December 2026 versions, but against a simulated model: that is how the format of their logs, and the cut in Codex, were checked.
- The new rules on a real ticket, and the AI features page on a real product.

## v0.20.0 · A website that gets found (2026-12-26)

pilot shipped websites but said nothing about how people find them. It now has a command for it, built on official documentation and on your own search data rather than on tricks.

### Added
- `/pilot:seo`, for websites. `audit` says where the site stands and gives five actions at most. `page <search>` prepares one page for one search, checked by a second look before it goes live. `weekly` reports what moved and what to do about it.
- `/pilot:seo connect`: links your agent to Google Search Console, read-only and free, through Google's own server. It includes the figures for Google's AI answers.
- `/pilot:seo source <link>`: examines an SEO article, video or thread, checks its claims, and keeps only what you approve.
- `reference/seo.md`: what is confirmed, what is common practice, what was not kept, and why.
- `docs/pilot/SEO.md` in your project, created at the first use: the site's facts, the plan, the pages followed.

### Not tested yet
- The commands on a real site with a real model.
- Signing in to Google's Search Console server: it answers and lists its two tools, but no account was connected. Google has not documented it yet.

## v0.19.0 · pilot says how it understood you (2026-12-26)

A request is rarely complete, above all when it is long or dictated. Until now, an agent filed it as it was and guessed the rest. Now it says what it understood before it builds, and asks only what would change the work.

### Added
- When you ask for a change, the agent answers in three short lines: the result you want, how far to go (the minimum or the full version), and what it is missing that only you have. One sentence when the request is small and clear.
- Two questions at most, each with a recommended answer. If nothing needs asking, it starts right away: it is not one more approval.

### Changed
- Each issue written from your request opens with your exact words, quoted, without personal details or secrets. They win over the agent's reading.
- When you don't say how far to go, the agent takes the minimum and names what it leaves out. The issue review, the briefs and the plans keep to that extent.
- A project already set up gets the new rule at its next `/pilot:start`, in a small pull request that you approve.

### Not tested yet
- The new rule with a real model, on a real request.

## v0.18.1 · Tags of past versions, corrected (2026-12-26)

### Fixed
- `releases.md` said that the release workflow can tag the versions already shipped. GitHub can refuse it on old commits, as it did for this repository: the page now says to push those tags once from your computer. New versions are not affected.

## v0.18.0 · Every version gets a tag, a release and a changelog (2026-12-26)

Nothing said what a version contained, and the method left tags and releases to each project's own habits. Now every version is numbered, described and published the same way, in this repository and in the projects that use pilot.

### Added
- `/pilot:release X.Y.Z`: writes what the version contains, updates the README, then creates the tag and the GitHub Release after your OK. `/pilot:release history` does the same for the versions already shipped.
- `reference/releases.md`: how to choose the number, what a release says, what stays out of it, and what to do when a release was wrong.
- `release.mjs`: checks that the changelog is valid and that the README names the version, lists what misses a tag or a release, and publishes. It never moves a tag and never rewrites a release.
- A "Release note" line in the pull request template: one sentence written while the change is fresh, gathered at the end of the version.
- For websites and packages, an optional GitHub workflow that publishes the release when the version is merged.
- This changelog, and the releases of the past versions.
- The README says whose public work pilot is based on, and how to update it in Claude Code and Codex.

### Changed
- `/pilot:start` checks that the previous version was tagged and released before it opens the next one.
- `/pilot:acceptance` prepares the changelog and the README with the version number, so that the commit you build already contains them.
- `/pilot:setup` installs the changelog, the script and the line in `PROJECT.md`. A project already set up gets them at its next `/pilot:start`.
- SpaceXSI is now called by its current name in the README and in `reference/security.md`.

### Not tested yet
- A full version of an app released with these steps, and the optional workflow in another repository.

## v0.17.0 · Chained journeys, and a pilot that opens by itself (2026-12-26)
<!-- commit: 281acbbee01079e766db9806a7da4d4b1d4cf93b -->

### Added
- Chained journeys: one install from first launch to the main screen, with different answers and ways to pay, where nothing already answered is asked again. They catch what no single screen shows, such as a permission asked twice.
- `docs/pilot/JOURNEYS.md`, which lists what the product asks its users and every place that asks it. Scope, verify, the review and acceptance use it.
- `/pilot:start` takes over a version already half built without a pilot: it keeps the branches and pull requests, and gets a review for what was merged without one.

### Changed
- In a project set up with pilot, asking for a change opens or resumes the pilot of the version. You no longer have to type the command. It is an instruction to the agent, not a lock.
- An exploratory pass on the simulator is due before the build when onboarding, sign-in, payment, a permission or a reminder changes.

### Not tested yet
- The automatic opening with a real model.

## v0.16.0 · Everyday questions on a cheaper model (2026-12-25)
<!-- commit: c625727094e40be5fd79095e53875b0b4e253fc5 -->

### Added
- `/pilot:ask`, the questions desk: a small session on the standard model that answers in plain words, checks the official documentation, and calls the strong model only when a mistake would be expensive.
- Gemini models for each tier in Antigravity CLI, and which Google plans can build.

### Changed
- A long session never changes model for one question: each model has its own cache, so the whole conversation would be paid again.
- Claude model names brought up to date (Opus 5.6, Sonnet 5.6).

### Not tested yet
- A real Gemini model, and the desk in agents other than Claude.

## v0.15.0 · Try a new model before relying on it (2026-12-25)
<!-- commit: 99802aaf2ebd8b04df6225bcca3e9849797d538c -->

### Added
- `/pilot:maintain models`: when a model changes, it replays three to five closed tickets on it without showing the answer, compares, then looks for rules the new model no longer needs. Security limits and your own rules are never candidates.
- Effort as a second dial: skipped work calls for more effort, a wrong answer with everything in hand calls for a stronger model.

### Changed
- A resumed workstream checks git and GitHub before trusting its own notes, looks before repeating a command that was cut off, and keeps what it ruled out.
- The acceptance criteria are read again at each step of the build.

### Not tested yet
- A full model trial on a real project.

## v0.14.0 · Grok Build, Copilot CLI and Antigravity CLI (2026-12-25)
<!-- commit: 00d56f8d170ae2b62796b693e51cb67eeaf25a15 -->

### Added
- pilot runs in Grok Build, GitHub Copilot CLI and Google's Antigravity CLI, with the same plugin and the same `/pilot:<command>` as in Claude Code.
- The settings and instruction files of these agents count as sensitive changes, which wait for your OK.

### Not tested yet
- A real model in these three agents: installation, commands and access to the files were checked with a simulated one. They can build a version, not review pull requests.

## v0.13.0 · Security held by checks (2026-12-25)
<!-- commit: 3c2c065b9680592aa3d6fd220d4f6b524a9897a6 -->

### Added
- `merge-pr.sh` refuses a pull request that touches sign-in, data, payments, keys, CI or the agents' settings without the owner's OK, and writes that OK on the pull request.
- `pilot-security.yml`: new secrets and new packages with known flaws block a pull request.
- `reference/security.md`: three project levels, who decides what, tests that try the forbidden thing, limits for the agents, and a security sheet before a release.

### Security
- A pull request can no longer soften its own review: the review rules, profiles and skills are read from the base branch.
- Text written by people outside the team is kept apart from the team's decisions, and a pull request from outside is reviewed on request only. Before this version, a stranger's comment on a public repository reached the reviewer mixed with the rest. If you installed pilot earlier, update `scripts/pilot/` in your project.

### Not tested yet
- `pilot-security.yml` running on GitHub, and a full version shipped with these rules.

## v0.12.0 · Codex, OpenCode, Hermes and OpenClaw (2026-12-24)
<!-- commit: 59f44ec166918e5bb6177a81441e3bcb0379ef33 -->

### Added
- pilot runs in Codex as a plugin, and in OpenCode, Hermes and OpenClaw through one entry skill, `portable/pilot`.
- `reference/hosts.md` translates sessions, subagents, models and permissions for each agent.
- The reviewer can be Codex, Claude Code or OpenCode, always read-only.

### Changed
- Setup records who builds and who reviews. Nothing changes for Claude Code users.

### Not tested yet
- A full version shipped with any agent other than Claude Code, and a review by OpenCode with a real model.

## v0.11.0 · Test big ideas, and catch generated-looking design (2026-12-24)
<!-- commit: 3a2a0115a86b0b7fa3b15188c82c6fa5fa1282e7 -->

### Added
- `/pilot:product-call` tests a big idea with four questions at most, then recommends to build it, to test it first or to drop it.
- `reference/design-quality.md`: how bold each kind of screen should be, the reflexes that look AI-made, the quality floor, and the limit on choices.
- Credits and licences for gstack (MIT) and impeccable (Apache 2.0), whose ideas are adapted here.

### Changed
- Product decisions rank what people did above what they said, and each version takes one posture: expand, hold or cut.

## v0.10.0 · A map of the app, and bugs reproduced first (2026-12-24)
<!-- commit: b4174975570f37605975138f6add8086368ecf6f -->

### Added
- The verify recipe lists each feature, how to reach it and what proves that it works.

### Changed
- A bug is reproduced before it is fixed. One that no longer happens gets its missing test, not a new fix.
- After two failed fixes at the same check, the assumption they share is tested before a third.
- The code that was replaced is deleted in the same change, and shared code needs a proof by running it.
- In a review, a blocking finding needs a scenario that fails. Doubts about security, privacy or data loss are always reported.

## v0.9.0 · A simple start, and an end for every ticket (2026-12-24)
<!-- commit: 54dfe916dbe283c69705a5f92e487a3967a4acc9 -->

### Added
- Setup handles a brand-new project, an empty repository and a repository without CI.
- Every ticket has an end: a proof for each criterion, a time budget, and a clean stop when it is stuck.
- After an absence, the owner gets one summary, decisions first.

### Changed
- Two commands to know: `/pilot:setup` once per project, `/pilot:start` for each version. Start fills the gaps itself when the project, the version or its milestone is missing.
- A test deleted, skipped or weakened so that a change passes is a blocking finding.
- Scope reads the fix history of the files it is about to change, and upkeep also trims instruction files.
- This repository scans for secrets with the gitleaks command line.

## v0.8.0 · First public version (2026-12-24)
<!-- commit: 2bc5f93e9bdd383d2ccea4d992a1d2c11c491961 -->

A method for AI coding agents that ships a version of a mobile app or a website the way a small product team would, packaged as a Claude Code plugin with 19 skills.

### Added
- One pilot session per version plans and merges; up to three workstreams build in parallel, each in its own git worktree; a decisions desk puts one product question at a time in front of you.
- Agent profiles by role (design, video and 3D, CI, app development, QA), and `/pilot:learn`, which turns every refusal into a rule.
- A design gate, a Codex review of every pull request, and `merge-pr.sh`, which merges only the commit that was reviewed, with green checks.
- Acceptance: end-to-end tests, a sheet with every screen, a pass in real conditions, then build, beta and release.
- A live dashboard of the version, which can be shared or exported.
- Each task on the cheapest model that does it well, scheduled upkeep, disk cleanup, a written threat model, and a cloud mode.
