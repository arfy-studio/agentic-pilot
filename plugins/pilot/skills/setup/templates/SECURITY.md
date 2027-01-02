# Threat model

What this project protects, from whom, and what it accepts. Builders read it before touching an area it names; the reviewer uses it to set severity. One page: remove what does not apply. This file is in the repository, so it never holds a secret or the details of an unfixed flaw.

**Risk level**: 1 | 2 | 3 · chosen by the owner on YYYY-MM-DD
<!-- 1: showcase, no account and no sensitive data. 2: accounts or personal data. 3: payments we process, health, children, sensitive data, or an AI agent that acts on internal systems. In doubt, the higher one. What each level asks for: security.md in the plugin's reference. -->

## What we protect
| Asset | Where it lives | Worst case |
|---|---|---|
| … (user accounts, payments, API keys, private content) | … | … |

## Who we defend against
- … (a stranger with the public app, another signed-in user, a leaked client key, hostile content read by an agent)

## Rules that never bend
<!-- Each rule names what proves it. A rule without a proof is a ticket to open. -->
| Rule | Proof (test, check, setting) |
|---|---|
| … (a user never reads another user's data) | … (test: user B asks for user A's record and is refused) |
| … (no secret in the client; purchases are checked on the server) | … |

## The agents that build
<!-- One line per kind of session. An agent that has all three columns at once needs a person watching, or one of the three removed. -->
| Session | Reads text from outside (web, issues, email) | Reaches secrets or private data | Can send or change things outside |
|---|---|---|---|
| … | … | … | … |

- Isolation used on this machine: … (`hosts.md`, "Isolation", in the plugin's reference)
- Production credentials within reach of an agent: none | …

## Accepted risks
<!-- Known and accepted by the owner, never by an agent. Read by scripts/pilot/security-gate.mjs: a row that is expired, incomplete, or for another version or commit does not count.
Finding: the identifier in the report of the gate. Applies to: vX.Y.Z or a full commit SHA. Expires: YYYY-MM-DD. -->
| Finding | Why it is acceptable | Limit | Applies to | Expires | Owner's words (date) |
|---|---|---|---|---|---|

## Out of scope
- … (an attacker who already controls the user's unlocked device)
