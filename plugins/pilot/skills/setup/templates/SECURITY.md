# Threat model

What this project protects, from whom, and what it accepts. Builders read it before touching an area it names; the Codex reviewer uses it to set severity. One page: remove what does not apply. This file is in the repository, so it never holds a secret or the details of an unfixed flaw.

## What we protect
| Asset | Where it lives | Worst case |
|---|---|---|
| … (user accounts, payments, API keys, private content) | … | … |

## Who we defend against
- … (a stranger with the public app, another signed-in user, a leaked client key, hostile content read by an agent)

## Rules that never bend
- … (every table has access control; no secret in the client; purchases are checked on the server)

## Accepted risks
<!-- Known and accepted by the owner: not a finding, unless the reason no longer holds. -->
| Risk | Why it is acceptable | Limit | Owner's OK (date) |
|---|---|---|---|

## Out of scope
- … (an attacker who already controls the user's unlocked device)
