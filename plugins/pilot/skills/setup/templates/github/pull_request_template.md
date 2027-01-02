Closes #

## Summary

## Release note
<!-- One sentence for the person who uses the product. Goes into CHANGELOG.md with the version. Nothing visible: write "none". -->

## Acceptance criteria
- [ ] … (evidence)

## Screens vs mockups
| Screen | Mockup | Build |
|---|---|---|

## Experience checklist
- [ ] Matches the product compass and the experience charter
- [ ] Every state designed and built: empty, loading, error, offline, long text
- [ ] Motion gives feedback, with a reduced-motion variant
- [ ] Copy is precise and native; nothing reads as AI-made
- [ ] Touch targets ≥ 44 pt, screen-reader labels, contrast

## Tests
- Unit / typecheck / lint: …
- E2E (SHA …): …

## Security
<!-- Files listed by `bash scripts/pilot/sensitive-paths.sh <base> <sha>`. None: write "nothing sensitive". -->
- Sensitive areas touched: …
- Refusal tests (the forbidden thing, tried and refused): …
- Security gate, if a sensitive area is touched: `pr` · SHA … · verdict · figures · what was not verified (public repository: no detail of a flaw)
- Files or data deleted: none | … (why)
- AI feature: none | … (cases, runs, share that passes every time, model and version)
- New packages, skills, MCP servers or hooks: none | … (why, publisher, version)

## Skills used
<!-- Profile and skills the workstream loaded (as listed in its launch message). -->
Profile: … · Skills: …

## Design deviations
| Screen | Deviation | Why | Owner's OK | design-sync issue |
|---|---|---|---|---|

## Choices made alone
<!-- What people will see or feel and that neither the request, the mockup, the charter nor TASTE.md settles. Five at most, the most visible first. Not technical ones. None: write "none". -->
| # | Where | Chosen | Instead of | Why |
|---|---|---|---|---|

## For the owner
<questions, deviations to accept, on-device tests> | nothing
