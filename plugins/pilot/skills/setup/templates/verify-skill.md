---
name: verify
description: Start <project> and check a change in the running product, the way a user would. Use before every commit that changes behaviour or appearance, and before showing anything to the owner.
---

# Verify a change in <project>

<!-- Every command below was run from a clean checkout. Fix this file when a step steers you wrong. -->

## Start it
1. … (install, environment file and where its values come from, never the values)
2. … (start command, address, how to know it is ready)

## Get to the right state
- Test account or fixture: …
- Reset between runs: …

## Find a feature
<!-- What users see, in their words. Only rows someone has actually driven: start with the main journeys, add one when a ticket adds or moves a screen. -->
| Feature (as a user would name it) | How to get there | Stable handle (label, test ID, route) | Proof that it works |
|---|---|---|---|

## Look at it
- Drive it with: … (browser, simulator, `curl`)
- Always check: … (the two or three journeys that must never break)
- Sizes, languages, themes: …

## It passes when
- … (what must be visible or returned, the console and logs free of new errors)

## Known traps
- … (cache to bust, slow first start, a device another session uses)
