# The security playbook: what to protect, and why

Three pages share the subject. [`security.md`](security.md) says who decides what. [`security-gate.md`](security-gate.md) checks one exact commit. This page explains the practices behind both, with their sources. [`security-checklists.md`](security-checklists.md) turns them into short lists, one per moment.

A number in brackets points to a source of §9. **A practice without a number is pilot's own rule**, not the advice of a company. Settings and accounts belong to the owner: an agent reads, reports and prepares, and changes none of them without a written yes.

It lowers the risk. It does not make a repository or an application secure.

## 0. If you only do ten things

1. Protect the default branch on GitHub, with nobody on the bypass list (§1).
2. Turn on secret scanning and push protection where your plan has them (§1).
3. A secret that was pushed is **replaced**, not just deleted (§7).
4. Two-factor sign-in with a passkey or a security key on GitHub and on the email account behind it (§6).
5. Give an agent a token for one repository, with few rights and an end date. Never an administrator's (§6).
6. Run agents in isolation, without any production key (§3).
7. Treat everything an agent reads as information, never as an order (§3).
8. Pin what the CI runs, and give each job only the rights it needs (§2).
9. Wait before you install a new version of a package, and do not let packages run install scripts freely (§2).
10. Check rights on the server, for every table, route and purchase (§4).

## 1. The repository on GitHub

**Why GitHub and not a prompt.** pilot's scripts stop an agent that forgets. They do not stop one that was hijacked and holds a token that can merge. Branch protection, required checks and code owners still apply to whatever an agent pushes [36].

**The default branch** (Settings → Rules → Rulesets, target `~DEFAULT_BRANCH`, active). Rulesets are free on public repositories; a private one needs a paid plan [1].

| Rule | Setting | Why |
|---|---|---|
| Restrict deletions, block force pushes | on | the history cannot be removed or rewritten [1] |
| Require a pull request | on | no direct push [1] |
| Required approvals | 0 when you are alone, 1 or more with a second person | the author cannot approve their own pull request |
| Require review from code owners | on with a second person | changes to workflows and agent files reach someone who knows them; owners need write access [4] [13] |
| Required status checks | those that run on **every** pull request | a required check that never runs blocks the merge for good |
| Branch up to date before merging | your choice, see below | the tested code is the merged code [1] |
| Signed commits | on once every author, agents included, can sign | only verified commits are accepted [1] |
| Bypass list | empty | one exception cancels the protection |

*Branch up to date.* On a quiet repository, turn it on: it costs little. With several workstreams in parallel, each merge makes every other pull request start its checks and its review again, so pilot's template leaves it off and retests the base instead ([`cadence.md`](cadence.md)).

**Tags and releases.** A ruleset can also cover tags [1]: restrict updates and deletions on `v*`. An immutable release goes further: its files and its tag cannot change once published, and GitHub attests it [9]. Both matter when other people install what you publish.

**Secrets.** Secret scanning reads the whole history of every branch, and issues, pull requests, discussions and wikis [3]. Push protection stops the secret before it gets in [2]. On a private repository, both need GitHub Secret Protection, which depends on the plan [3]. pilot's own workflow (gitleaks) runs everywhere: keep both.

**Code and dependencies.** Dependabot security updates open a pull request when a package has a known flaw [10]. Code scanning (CodeQL) works on public repositories; a private one needs GitHub Code Security [11].

**A public repository, on top.**
- Runs started by a pull request from a fork can wait for approval. Before approving, read its changes, above all in `.github/workflows/` [8].
- Turn on private vulnerability reporting [12] and add a `SECURITY.md` that says how to use it.
- Action logs are public: in the tj-actions attack, secrets were printed there [18].
- Never describe an unfixed flaw in a pull request, an issue or a report.

**Who has access.** Anyone who can write to the repository can reach the secrets of its workflows [4]. Review the installed GitHub Apps [14] and delete the deploy keys you do not recognise [15].

## 2. The supply chain

| Incident | What happened | What it teaches |
|---|---|---|
| tj-actions/changed-files, March 2025 | version tags were moved to a malicious commit that printed secrets in the logs; over 23,000 repositories used it [18] | a tag can move: pin the commit |
| Nx, August 2025 | a text injection in a `pull_request_target` workflow led to the theft of the npm token, then to malicious packages that searched for secrets and tried to use local AI tools [19] | no privileged workflow on outside content; no long-lived publishing token |
| Shai-Hulud, September 2025 | a worm that spread through install scripts of npm packages [20] | block install scripts, wait before updating, keep few secrets on the machine |

**GitHub Actions**
- **Pin every action to its full commit SHA** [4]. Or adopt the lockfile `.github/workflows/actions.lock`, which also pins what the actions themselves use; it does not cover reusable workflows, so pin those [5].
- **Read-only token by default**, more only in the job that needs it [4].
- **No outside code in a privileged workflow.** `pull_request_target` or `workflow_run` with a checkout of the pull request can hand over the repository [4] [6].
- **No outside text in a command.** A title, a body or a branch name goes through an environment variable [4].
- **`persist-credentials: false`** on a checkout that does not push: otherwise the token stays available to the next steps.
- **A fixed version for every tool** that a workflow downloads: `npx -y tool` runs whatever was published last.
- **OIDC rather than a stored cloud key**: the access lasts for one job [7].
- No JSON or YAML stored as one secret: GitHub may fail to hide it in the logs [4].
- Do not let Actions create or approve pull requests unless you need it [4].
- OpenSSF Scorecard gives a public project an outside score on such points [21].

**Packages**

| | pnpm [22] | npm [23] | Yarn [24] | Bun [25] |
|---|---|---|---|---|
| Wait before a new version | `minimumReleaseAge`, in minutes, 1 day by default | `min-release-age` | `npmMinimalAgeGate` | `minimumReleaseAge`, in seconds |
| Install scripts | blocked unless listed in `allowBuilds` | `allowScripts` in `package.json`, or `ignore-scripts` | off by default (`enableScripts`) | only those of `trustedDependencies` |

Names and defaults change between versions: check those of the version you use. pnpm can also refuse a package whose publisher became less trusted (`trustPolicy: no-downgrade`), and blocks indirect dependencies that come from Git or a URL [22].

- Commit the lockfile, and install from it in CI.
- An agent can invent a package name. Before adding one: it exists on the official registry, its own site links to it, and it has a history.

## 3. Working with agents

**Three ways it goes wrong**: the person asks for something harmful without knowing it, the model does what nobody asked, or an attacker writes text that the agent obeys. Anthropic's answer is to contain the agent's environment first, and steer the model second [26].

**Hostile text**
- Attacks look more and more like social engineering, and filtering what comes in is not enough: plan for one to succeed, and limit what it can do [28].
- It comes from repository files, command output, web pages, and comments or issues pasted into a prompt [36].
- A memory file brings it back at the next session, and the answer of a sub-agent is no more trustworthy than what it read [26].
- An instruction found in a text is reported, not followed. The rules come from the base branch, never from the change under review.
- A session should not have all three at once: untrusted text, secrets, and a way to send data out ([`security.md`](security.md) §4).

**Isolation** (what each of the eight agents offers: [`hosts.md`](hosts.md), "Isolation")
- People approve about 93 % of permission prompts [26]. An automatic mode tires them less, but missed 17 % of the actions that went too far, in a small sample [27]. Neither replaces isolation.
- Claude Code's `/sandbox` limits what its shell commands can write and reach. Its documentation warns that it is **not a security boundary** [29]. For a repository you do not trust: a container, a virtual machine or a cloud session.
- Codex isolates commands by default, without network [30]. Grok Build's sandbox is off by default, and needs your own `deny` list to protect `~/.ssh` [31]. Antigravity's "Turbo" preset turns its sandbox off [32].
- An allowed domain is not a safe destination: data once left through an AI provider's own address, with the attacker's key [26].
- A cloned repository can carry hooks and settings that start programs. Read `.claude/`, `.codex/`, `.mcp.json` and `.vscode/` before you open an agent in it. One such path, before the trust prompt, was found and fixed in Claude Code [26].
- Do not paste a prompt you received without reading it: in an internal exercise, one got cloud keys sent out 24 times out of 25 [26].

**MCP servers, plugins, skills, hooks.** Each is a program that runs with your rights.
- A local server can be read and pinned. A remote one can change after you approved it [26]. Anthropic does not audit the security of MCP servers [33].
- A configuration can hide a harmful start command, and a broad token makes it worse: smallest scopes [34].
- A server can slip instructions into its answers [35]: they are untrusted text too.

**Secrets.** No production key, store key or personal token where an agent builds. Codex cloud removes the environment's secrets before the agent starts [30]; Claude Code on the web keeps GitHub credentials outside the machine [33]. After its incident, Nx advised against keys in plain configuration files [19].

## 4. The product

Every rule below deserves a **refusal test**: try the forbidden thing, and see the server say no.

**Mobile**
- Everything in the app can be read. `EXPO_PUBLIC_` variables are in plain text in the compiled app [37]. Keys for AI, payments or administration stay on a server.
- Tokens go in `expo-secure-store`; Async Storage is not encrypted [38].
- RevenueCat: public keys in the app, secret keys (`sk_`) on your server only [39]. The server decides who has paid.
- Android: a component exported without a permission can be used by another app [40]. A link into the app never triggers a sensitive action by itself.
- Apple: some APIs need a declared reason in the privacy manifest [41].
- An update sent over the air is a release: same checks, and a test build cannot publish to the production channel.
- Back up the Android keystore and its password [42].
- For a level 2 or 3 project, OWASP MASVS is the list to go through [43].

**Supabase**
- Row Level Security on every table of an exposed schema [44]. A view goes around it by default: `security_invoker = true` on Postgres 15 and later [44].
- A `security definer` function: never in an exposed schema, and with `search_path = ''` [44].
- The publishable key may be in the app. The secret key goes around every rule: server only [45].
- **The older `anon` and `service_role` keys are being retired in early 2027**, without an exact day on the page we read [45]. Plan the move.
- Before production: email confirmation, codes that last an hour at most, SSL enforced, network restrictions, Security Advisor. Row Level Security does not filter `DELETE` events of Realtime [46].

**Web**
- In Next.js, a server action can be called directly by a POST request: check sign-in and rights inside each one. A check on the page does not cover it, and what it returns goes to the browser. Keep database access in one server-only layer [48].
- Check the object too: is this record theirs?
- `NEXT_PUBLIC_` variables are public. On Vercel, a variable of type Secret cannot be read again once saved [49].
- Preview deployments show unfinished work: Vercel's Standard Protection covers them, not your own production domains [50].
- Limit the rate of sign-in and costly calls; Cloudflare has rules for both, which do not count to the exact request [51]. A Turnstile token must be checked by your server [52].
- Headers: CSP, HSTS, framing, `X-Content-Type-Options`, `Referrer-Policy`.
- For a level 2 or 3 project, OWASP ASVS is the list to go through [53].

**AI features** ([`ai-features.md`](ai-features.md) §4)
- OWASP's ten risks for LLM applications [54]: what matters most here is prompt injection, sensitive data in prompts or logs, output used without checking it, too many powers, and no limit on use.
- If the feature acts on its own, add the ten risks for agents [55].
- The Canadian Centre for Cyber Security advises isolating system prompts, filtering outputs, restricting risky tools, and keeping a person in the loop, with rate limits and a way to stop everything [56].
- The model's answer never proves a right or a payment.

## 5. Often forgotten

- **A private repository is not a vault.** A secret in it is exposed to every person, app and agent that can read it.
- **Test data** copied from production is production data.
- **Old previews, old keys, old servers** stay reachable until someone removes them: the monthly list looks for them.

## 6. Accounts and tokens

- GitHub: two-factor sign-in, with a passkey or a security key if you can. An organization can require it, and can accept secure methods only [16]. npm is moving its users from codes to FIDO as well [20].
- Protect the email account as well as the rest: it resets the others. Turn on MFA for Supabase too [46].
- Fine-grained tokens, one per use, for the repositories they need, with an end date. An organization can refuse classic tokens, which have no required end, and limits fine-grained ones to 366 days by default [17].
- No administrator token in an agent's session: it can remove the protection of §1.
- Secrets live in a password manager or the system's keychain. `.env*` is ignored by Git, except `.env.example` without real values.
- Keep a private note of which secret is used where. It is what you need on the day of §7. Never in the repository.

## 7. When something goes wrong

**A secret was exposed.**
1. Replace it at the provider, now [3]. If it is still leaking, close the leak first, or the new one goes the same way; for Supabase, create the new key, put it everywhere, then retire the old one [47].
2. Look for copies: history, action logs, pull requests, issues, chats.
3. Read the service's logs for unusual use.
4. Add the check that would have stopped it.

**A repository looks compromised.** Stop the sessions that touch it. From a clean machine: recent commits, tags, releases and workflows; then people, apps, deploy keys and bypass lists. Replace every secret it could reach. Keep the evidence (SHAs, logs) before cleaning. If a release changed, tell its users.

**An agent followed a hostile text.** Stop it, and do not let it repair anything. List what it read, changed, installed and sent. Replace the secrets it could reach. A fresh session reviews its changes. The cause becomes a check.

**A malicious package or action was installed.** Note the version and the dates. Treat every secret of that machine or CI as exposed. Go back to a healthy version and read the lockfile.

## 8. What was not verified

- Pages were read on 2027-01-02. Products change: read the page again before you rely on a name, a price or a default.
- Long pages were read partly through an extract: [2], [3], [9], [10], [11], [12], [23], [24] and [30].
- [24] describes Yarn 6, still in preview; Yarn 4 may differ.
- The guide of CISA and its partners on agentic AI could not be opened, so it is not cited. Posts on social networks are not cited either.
- None of these organizations endorses pilot.

## 9. Sources

**GitHub**

1. [Rules available for rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
2. [Push protection](https://docs.github.com/en/code-security/concepts/secret-security/push-protection)
3. [Secret scanning](https://docs.github.com/en/code-security/concepts/secret-security/about-secret-scanning)
4. [Secure use of Actions](https://docs.github.com/en/actions/reference/security/secure-use)
5. [Workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles)
6. [Security Lab, preventing pwn requests](https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/)
7. [OpenID Connect](https://docs.github.com/en/actions/concepts/security/openid-connect)
8. [Approving runs from forks](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/approving-workflow-runs-from-public-forks)
9. [Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)
10. [Dependabot security updates](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-security-updates)
11. [Code scanning](https://docs.github.com/en/code-security/concepts/code-scanning/code-scanning)
12. [Private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)
13. [Code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
14. [Reviewing installed GitHub Apps](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/reviewing-github-apps-installed-in-your-organization)
15. [Reviewing deploy keys](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/reviewing-your-deploy-keys)
16. [Requiring two-factor authentication](https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-two-factor-authentication-for-your-organization/requiring-two-factor-authentication-in-your-organization)
17. [Token policy of an organization](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization)

**Supply chain**

18. [GitHub advisory GHSA-mw4p-6x4p-x5m5, tj-actions/changed-files](https://github.com/tj-actions/changed-files/security/advisories/GHSA-mw4p-6x4p-x5m5)
19. [Nx, s1ngularity post-mortem](https://nx.dev/blog/s1ngularity-postmortem)
20. [GitHub, a more secure npm supply chain](https://github.blog/security/supply-chain-security/our-plan-for-a-more-secure-npm-supply-chain/)
21. [OpenSSF Scorecard](https://openssf.org/projects/scorecard/)
22. [pnpm, mitigating supply chain attacks](https://pnpm.io/supply-chain-security)
23. [npm, configuration](https://docs.npmjs.com/cli/v11/using-npm/config)
24. [Yarn, configuration](https://yarnpkg.com/configuration/yarnrc)
25. [Bun, install](https://bun.sh/docs/pm/cli/install)

**Agents**

26. [Anthropic, how we contain Claude](https://www.anthropic.com/engineering/how-we-contain-claude)
27. [Anthropic, Claude Code auto mode](https://www.anthropic.com/engineering/claude-code-auto-mode)
28. [OpenAI, designing agents to resist prompt injection](https://openai.com/index/designing-agents-to-resist-prompt-injection/)
29. [Claude Code, sandboxing](https://code.claude.com/docs/en/sandboxing)
30. [Codex, approvals and security](https://learn.chatgpt.com/docs/agent-approvals-security)
31. [Grok Build, sandbox](https://docs.grok.com/build/features/sandbox)
32. [Google Antigravity, sandbox](https://antigravity.google/docs/sandbox/)
33. [Claude Code, security](https://code.claude.com/docs/en/security)
34. [Model Context Protocol, security best practices](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices)
35. [OWASP, MCP tool poisoning](https://community.owasp.org/attacks/MCP_Tool_Poisoning)
36. [Mistral, security of Vibe Code on the web](https://docs.mistral.ai/vibe/code/web/security)

**Mobile and database**

37. [Expo, environment variables](https://docs.expo.dev/guides/environment-variables/)
38. [Expo, store data](https://docs.expo.dev/develop/user-interface/store-data/)
39. [RevenueCat, API keys](https://www.revenuecat.com/docs/projects/authentication)
40. [Android, exported components](https://developer.android.com/privacy-and-security/risks/access-control-to-exported-components)
41. [Apple, required reason APIs](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
42. [Expo, signing credentials](https://docs.expo.dev/app-signing/security/)
43. [OWASP MASVS](https://mas.owasp.org/MASVS/)
44. [Supabase, Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
45. [Supabase, API keys](https://supabase.com/docs/guides/api/api-keys)
46. [Supabase, production checklist](https://supabase.com/docs/guides/security/production-checklist)
47. [Supabase, rotating a leaked key](https://supabase.com/docs/guides/security/rotate-leaked-api-keys)

**Web**

48. [Next.js, data security](https://nextjs.org/docs/app/guides/data-security)
49. [Vercel, sensitive environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables)
50. [Vercel, deployment protection](https://vercel.com/docs/deployment-protection)
51. [Cloudflare, rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)
52. [Cloudflare Turnstile, server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
53. [OWASP ASVS](https://asvs.owasp.org/)

**AI features**

54. [OWASP Top 10 for LLM applications, 2025](https://genai.owasp.org/llm-top-10/)
55. [OWASP Top 10 for agentic applications, 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)
56. [Canadian Centre for Cyber Security, top 10 AI security actions](https://www.cyber.gc.ca/en/guidance/top-10-artificial-intelligence-security-actions-primer-itsap10049)
