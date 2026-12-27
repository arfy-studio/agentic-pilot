# Agent profiles

A workstream is not a generic agent: it starts as a **specialist**, with the skills of its role loaded and the rules its role has learned on earlier versions. A profile says which skills to load at start, what the role produces, what it never does, and the rules learned from past refusals.

## Where profiles live

- **Base profiles** ship with the plugin, in this folder.
- **The project's profiles** live in `docs/pilot/agents/<profile>.md`. `/pilot:setup` copies the base profiles there and names the skills actually installed. They are the ones every session reads, and the ones that learn: `/pilot:learn` adds rules to them at the end of each version, by PR.
- A project can add its own profiles (`copywriter.md`, `data.md`) with the same sections. If a project profile exists, it wins over the base one.

## Choosing a profile

The pilot picks one profile per workstream when it splits the version (`/pilot:start`), from the tickets' labels and nature, and writes it in the launch prompt and in `PILOT.md`.

| Profile | Pick it for |
|---|---|
| [`ux-ui-designer`](ux-ui-designer.md) | the mockups and UX session, journey audits, `design` PRs (mockup exports). Never a code workstream: building visible screens is `app-developer` with the design skills |
| [`video-3d`](video-3d.md) | motion design, video rendering, 3D scenes, generated media, animated previews built in code |
| [`ci-infra`](ci-infra.md) | CI, build and release pipelines, infrastructure, dependencies, scripts, security configuration |
| [`app-developer`](app-developer.md) | features and bug fixes in the app or site code, visible screens included (the default) |
| [`qa`](qa.md) | the acceptance session, E2E suites, test infrastructure, bug reproduction |

A workstream that mixes kinds takes the profile of most of its tickets and loads the extra skill a ticket needs (for example, `app-developer` loads the design and accessibility skills for a visible ticket). No profile fits: use `app-developer` and note it in `PILOT.md`; two such workstreams make the case for a new profile.

## Profile format

```markdown
# Profile · <role>

Pick it for: …

## Model
<tier and Claude Code alias, what it delegates and to whom>

## Load at start
| Skill | Why | If missing |
|---|---|---|

## Produces
## Never does
## Review focus

## Learned rules
<!-- Added by /pilot:learn, newest first. -->
```

Each profile names its **model tier** (strong, standard or light, see `../model-routing.md`): the pilot launches the session on that model, and the project can change it in `PROJECT.md`.

A profile is copied into projects, so it stays self-contained: no relative links to the plugin's files, and each fallback says what to do in full. In a base profile, "Load at start" names **kinds** of skills with examples; in the project's copy, `/pilot:setup` replaces each with the installed skill's exact name (or marks it missing).

## Learned rule format

```markdown
### R<n> · <the rule, imperative, one line> (vX.Y.Z, YYYY-MM-DD)
- Source: owner | Codex P1.2 on PR #n | acceptance case <id>
- Example: <what was refused, with a link> → <what was accepted instead>
- Applies when: <the situation that triggers it>
- Model: <the model that made the mistake>
- Replayed: <"without 1/1 wrong, with 0/2 wrong", or "no: why">
```

Write the result you want, not a recipe around one model's weakness: the next model follows the recipe to the letter. The "Model" line says which rules to try without when the model changes (`model-routing.md`).

The example is not optional: a rule without the case that caused it gets misapplied or ignored. Keep at most about twenty learned rules per profile; when there are more, merge rules that say the same thing and drop the ones a newer rule replaced. A rule broken again after it was written becomes a type, a lint rule or a test (`/pilot:learn`), and leaves the profile once that check runs.
