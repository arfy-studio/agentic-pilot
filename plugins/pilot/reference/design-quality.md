# Design quality

<!-- Adapted from impeccable by Paul Bakaus (Apache License 2.0): modified, rewritten and shortened for this method. See ../NOTICE.md. -->

What makes a screen look generated, and the floor under every screen. Read it before drawing a mockup, and again on the captures. It applies to apps and websites.

**These are reflexes, not bans.** The product compass, the charter and a clear request from the owner win over this page. The question is always "was this chosen for this product, or did it arrive by default?" A finding points at something visible in a capture; "feels generic" alone is not a finding.

**Improve or replace, never half of each.** An improvement keeps the product's identity, copy and behaviour. A redesign replaces the look and keeps the facts, features and constraints. If the ticket does not say which, it is an improvement.

## 1. How bold should it be?

Ask what the person came to do on this screen, not what the product is:

| They came to | Examples | Ambition shows as |
|---|---|---|
| decide | landing page, pricing, paywall, store page | a clear point of view, real images, one action that cannot be missed |
| do a task | app screens, dashboards, settings, forms | precision: familiar controls, quick to scan, one signature detail at most |
| understand | docs, articles, help | comfortable reading, structure, easy to find your way |
| explore | portfolio, gallery, showcase | the work leads, the interface steps back |

The most common mistake is a landing-page look on a working screen, or the reverse.

## 2. Reflexes that read as AI-made

- **Structure**: the same icon + title + text card repeated as the whole page; cards inside cards; a small uppercase label above every heading; sections numbered 01, 02, 03 without a real order; one big figure with three small ones under it; everything centred; a pop-up for something that could sit in the page.
- **Surface**: purple-to-blue gradients, neon on dark, or a cream background nobody chose; gradient text; glass and blur as decoration; coloured glows; a coloured bar down one side of a rounded card; a thin border plus a wide soft shadow on every card; grids or stripes as background decoration.
- **Type and icons**: a default typeface nobody chose (on iOS and Android, the system font is a good choice); sizes too close to show what matters; monospace to look technical; emoji or text symbols as icons; icons from several families.
- **Motion**: the same fade on every section; bounce everywhere; a pulsing dot on something that is not live; text or logos that scroll by themselves.
- **Words**: filler ("about 4 minutes", "Let's get started!", "Unlock your potential"); empty verbs ("streamline", "empower", "supercharge"); vague labels ("Explore", "Discover") where a precise verb exists; a neat aphorism at the end of every section; the same status written three times in one card.
- **Content**: invented figures, reviews or logos; charts and progress rings with nothing to measure; an illustration assembled from basic shapes where a real image is needed.

## 3. The floor

Checked on the real render, at the tier-1 sizes, with real content:

- **Contrast**: 4.5:1 for text and placeholders, 3:1 for large text. On a coloured background, secondary text takes a shade of that colour, not grey.
- **Reading**: no body text under 14 px on the web; lines of about 65 to 75 characters; on iOS and Android, text styles that follow the system's text size.
- **Spacing**: related things close, unrelated things apart, more space above a heading than below it.
- **States**: pressed, focused, disabled, loading, empty, error. Changing state never moves the neighbours.
- **Errors** say what happened and what to do next, near the place it happened, and keep what the person typed.
- **Nothing cut, covered or hidden**: long text, the longest language, content waiting for an animation that never plays.
- **Motion**: one deliberate moment rather than many small effects, and everything readable without it.

## 4. Too much at once

At each decision point, count what the person must weigh. Up to four choices is comfortable; beyond that, group them, recommend one, or show the rest later. One main action per screen. Nothing to remember from the previous screen.

## 5. Mechanical check (websites, optional)

impeccable also ships a detector that finds many of these without a model. It reads HTML and CSS, so it does not cover native screens. **Only if the project already uses it** (the owner agreed and it is noted in `PROJECT.md`, "Commands"): run `npx impeccable detect <local or preview URL>` during `/pilot:verify`. Exit code 0 is clean, 2 means findings, 1 means the scan itself failed and proves nothing. Each finding is a question to answer against the charter, not an order. Record a deliberate choice with its reason instead of asking again at every ticket.
