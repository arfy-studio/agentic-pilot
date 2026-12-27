# The UX method

Correct code is not enough: the product has to feel native, obvious and crafted. This method keeps design ahead of code and makes the owner's design calls fast.

## 1. A product compass

`docs/pilot/PROJECT.md` holds a short **product compass**: three to six lines that every change is checked against (for example: "a first-time user knows what to do in five seconds, anyone understands at once what they can access, nothing looks AI-made"). The pilot and every workstream read it; the review checks it.

## 2. Mockups are the truth

- The live mockups live in a design tool (Claude Design canvases, Figma…). A frozen export lives in the repo (`design/`), updated only by a `design` PR. Code reads the export.
- **Design gate**: before coding a visible ticket, list the screens, states and components it touches, on every platform concerned. Each must exist in `design/` and match the ticket. Otherwise: stop on that part, request the mockup, keep going on the invisible part.
- **Missing mockup**: write the request ready to paste into the design tool (screen, what is missing, starting mockups, languages, platforms, states, reduced motion). Never invent it; never hide the element by default.
- **When code improves on the design**: allowed if the deviation is listed in the PR with before/after captures, the owner accepts it, and a `design-sync` issue is opened in the same milestone. A version cannot freeze while a `design-sync` issue is open.
- Every state is designed: nominal, empty, loading, error, offline, long text (the longest language), reduced motion.

## 3. Journey audit (at the start of a version with UX work)

The mockups workstream audits the **five key journeys** (e.g. first launch, the core loop, paying, finding content, coming back after a week):
1. Walk each journey in the current build or prototype; capture every screen.
2. Compare with two or three strong references from Mobbin or comparable best-in-class apps.
3. List frictions by severity: confusion, dead ends, too many taps, unclear hierarchy, missing feedback, generic look.
4. Output: one page per journey, frictions ranked, proposed fixes, and which tickets they become.

## 4. An experience charter

From the audit, a **one-page charter** the owner validates once: the feeling, the voice, motion principles, what "native" means here, and the anti-patterns to avoid. It becomes part of the review: every PR that changes something visible fills a short experience checklist against it.

### Things that read as AI-made (treat as defects)
The list, the quality floor and how bold each kind of screen should be are in `design-quality.md`. The charter names the ones that matter most here **and the ones this product chose on purpose**: Codex reads the charter in the repository, not the plugin's files.

## 5. Validation on animated previews only

- The owner validates UX/UI on a **visual, animated preview** (published page, prototype, short recording), never on prose. They accept or reject, and say why in one sentence; they may send reference images or videos to start from.
- Previews show the real states and the transitions, at the real sizes.
- **Second opinion**: before a direction reaches the owner, ask Codex (a model good at visuals) to judge the preview against the charter and the owner's taste, without redrawing it. Fix or argue, then present.
- **Taste is learned from choices**: a screen with no pattern to follow yet is shown in two or three directions. The one the owner picks, and their sentence on why the others lose, are worth more than a list of adjectives. The lasting ones go to `docs/pilot/TASTE.md` at the end of the version (`/pilot:learn`).
- **What the designer decided alone is said**: the preview comes with the choices the owner did not make, five at most, each with the options set aside (`method.md`, "Choices made without the owner"). Validating the preview settles them; they are not listed again in the PR.

## 6. Skills worth loading

Design and motion skills (Apple-style interaction design, design review / AI-slop detection, accessibility review), Mobbin for references, and the platform's own HIG: the `ux-ui-designer` profile (`agents/ux-ui-designer.md`) lists them and the session proves it loaded them in its first message. Translate any external style into the app's design system, never the reverse.

## 7. Close the loop after release

After each release, store reviews, support messages and analytics feed the **top three frictions** of the next version. Before acceptance, two or three real beginners from the target audience try the build.
