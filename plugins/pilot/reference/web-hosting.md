# Web hosting: a site is rebuilt only when the site changes

Many hosts rebuild a site at every push to its repository, and bill the build. When an app, its docs and its site share a repository, most of those builds produce the page that is already online. Serving the site can cost a few dollars while the rebuilds cost a hundred. Read when a repository deploys a website from Git. Facts checked in the hosts' documentation in December 2026; read it again before you rely on a price or a setting.

## 1. Rules, whatever the host

- **Look at the bill first.** Usage by project and by line (builds, traffic, functions). Builds are the first line: §2. Something else: this page is not the answer.
- **A build needs a reason**: a file of the site, a package it imports, or the lockfile or configuration it is built with. List those paths from the code (imports, workspace dependencies, files read at build time: shared texts, tokens, images), not from memory. A forgotten path means a site that silently stays old, which is worse than a build too many. In doubt, build.
- **An option that is on proves nothing.** Look at the last twenty deployments of each project: how many come from a commit that touched none of the paths above?
- **Prove both directions** after the change: a commit outside the site builds nothing, a commit in the site is online. Then read the build cost again a week later.
- **Push once per batch.** Each push can be a build: group the commits and the fixes of one review, then push.
- **Who changes what**: a setting kept in the repository goes in a pull request, which the owner approves, since it decides what reaches production. A setting of the hosting account (budget, plan, machine, pause) is the owner's: give the exact place, never change it without their OK.

## 2. Vercel

In this order: the first does not even start a build.

### Skip unaffected projects
Vercel [skips a project the commit did not touch](https://vercel.com/docs/monorepos#skipping-unaffected-projects), without occupying a build slot. It is on by default but works only if **all** of this is true:
- the repository is on GitHub;
- it uses npm, yarn, pnpm or Bun workspaces, with the lockfile at the root, **and the site is one of them**;
- each package has a unique `name`, and lists the internal packages it uses in its `package.json`.

A change outside the workspaces counts as a change to every project. So a site in a plain folder, next to an app that is not a workspace, is rebuilt every time even though the option is on. Don't turn a repository into workspaces just for this: use the next one.

### Ignored build step
A command that decides before the build: exit code 0 cancels, 1 builds. Keep it in the `vercel.json` of the site's Root Directory, where it is reviewed and [replaces the dashboard's setting](https://vercel.com/docs/project-configuration/vercel-json#ignorecommand):

```json
{
  "ignoreCommand": "git diff --quiet \"${VERCEL_GIT_PREVIOUS_SHA:-$(git rev-list HEAD | tail -1)}\" HEAD -- . || exit 1"
}
```

- It runs in the Root Directory: `.` is the site. Add the other paths of §1 after it: `-- . ../../packages/ui ../../package-lock.json`.
- **Not `HEAD^`**, the example seen everywhere: it reads the last commit only. Push a change to the site, then one to the app, in one go, and the site is not updated. `VERCEL_GIT_PREVIOUS_SHA` is the [last successful deployment of the branch](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_git_previous_sha), so nothing is lost in between.
- That variable is empty at a branch's first deployment. The command then compares with the oldest commit Vercel downloaded (it keeps about ten): a new branch that only touches the app builds nothing. A branch whose first push has ten commits or more can miss its preview: check it.
- The last deployment is too old to be in those commits: git fails, and `|| exit 1` builds. That is wanted.
- Add it once the site is online, not before its first deployment.
- A canceled build still counts as a deployment and takes a build slot for a moment. Vercel does not say whether those seconds are billed.
- A new environment variable changes no file: redeploy by hand, with "Use project's Ignore Build Step" unchecked.

### Previews
Previews are builds too. If each branch does not need one:
- only pull requests are looked at: in the project's settings, Ignored Build Step → "Only build previews for pull requests". On GitHub and GitLab, the skipped ones [use no build minute](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step). An `ignoreCommand` replaces this choice: take one or the other;
- some branches never need one: `"git": { "deploymentEnabled": { "docs/**": false } }` in `vercel.json`.

Keep the previews that the method uses: a visible change is checked on one before the merge.

### Machine and budget
- Builds are billed [by the minute, rounded up, times the size of the machine](https://vercel.com/docs/pricing). Turbo costs more than seven times Standard per minute. A project forced on a large machine needs a measured reason.
- A [budget](https://vercel.com/docs/spend-management) **warns, it does not stop**. Stopping is a separate option that takes the sites offline (error 503) until someone turns them back on. Propose the budget with alerts; explain what the pause does before the owner chooses it.

## 3. Other hosts

Same rules, another name for the setting. Give it the paths of §1.

| Host | Setting | Good to know |
|---|---|---|
| [Netlify](https://docs.netlify.com/build/configure-builds/ignore-builds/) | `ignore` in `netlify.toml`, `[build]` | Set the base directory: Netlify then skips by itself what did not touch it. In a command: 0 stops, 1 builds, compare with `$CACHED_COMMIT_REF`. A build hook always builds. |
| Cloudflare [Pages](https://developers.cloudflare.com/pages/configuration/build-watch-paths) and [Workers](https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/) | Settings → Build → Build watch paths | Everything is included by default. A push of 20 commits or more always builds. |
| [Coolify](https://coolify.io/docs/applications/deployments/automatic-deployments) (your own server) | General → Build → Watch Paths | One pattern per line, the last match wins. No bill per build, but builds share the processor with the sites that are online. A deployment started by hand or by the deploy webhook ignores it. |

**Moving to another host**: carry these paths over. The filter does not follow the site.
