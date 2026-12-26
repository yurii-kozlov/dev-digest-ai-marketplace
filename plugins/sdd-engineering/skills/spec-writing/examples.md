# Spec writing: examples

The spec below is an **illustration of the format**, not a planned feature. It is
small on purpose: copy its shape, not its content.

## Example spec

```markdown
# Spec: Saved filters
Spec ID: SPEC-07
Status: draft
Author: spec-creator
Supersedes: none
Related: none
Depends on: SPEC-03 (docs/specs/order-list-filters.md)

## Problem and user
A support agent opens the orders page dozens of times a day and sets the same
three or four filters each time. There is no way to keep a combination, so agents
share screenshots of the filter panel. Support asked for this after the number of
filters doubled in the last release.

## Glossary
- **Saved filter**: a named combination of filter values that belongs to one user.

## Goals / Non-goals
**Goals**
- G-1 A user can save the current filters under a name, apply them and delete them.
**Non-goals**
- NG-1 Sharing saved filters with a team (needs roles, a later spec).
- NG-2 Saving the sort order or the visible columns.

## User stories
- US-1 (must) As a support agent, I want to save the current filters, so that I
  can return to the same list with one click.
- US-2 (should) As a support agent, I want to delete a saved filter, so that the
  list holds only the ones I use.

## Acceptance criteria (EARS)
- AC-1 (US-1, must, event-driven) WHEN the user saves the current filters under a
  new name, the app shall show the new entry in the saved list within 1 s. [verify: ui · entry in the list]
- AC-2 (US-1, must, event-driven) WHEN the user selects a saved filter, the orders
  page shall show only orders that match all its values. [verify: e2e · orders]
- AC-3 (US-1, must, unwanted) IF the name is empty, longer than 60 characters or
  already used by this user, THEN the API shall reject the request with a 422 that
  names the reason. [verify: api · three invalid names]
- AC-4 (US-1, must, unwanted) IF saving fails, THEN the app shall keep the typed
  name and show an error message with a "Retry" action. [verify: ui · 500 response]
- AC-5 (US-2, should, event-driven) WHEN the user deletes a saved filter, the app
  shall remove it from the saved list. [verify: ui]
- AC-6 (US-2, should, state-driven) WHILE the deleted filter is applied, the orders
  page shall keep its filter values. [verify: ui]

## Edge cases
- EC-1 Double click on "Save" → AC-3 (the second request has a used name)
- EC-2 A saved filter uses a status that no longer exists → open (Q-1)

## Non-functional requirements
- NFR-1 (accessibility) Saving, applying and deleting work with the keyboard only, and
  each control has an accessible name (WCAG 2.2: 2.1.1, 4.1.2). [verify: ui]
- NFR-2 (security) A request for another user's saved filter returns 404 in 100 % of
  cases, also when the ID exists. [verify: api · second user's ID]
- NFR-3 (limits) A user can keep at most 50 saved filters. Request 51 returns a 422
  that names the limit. [verify: api · 51 filters]

## Dependencies and rollout
Needs the filters of SPEC-03. No flag: users without saved filters see an empty
list with a hint. No existing data changes.

## Affected e2e flows
- `e2e/orders.spec.ts`: save a filter, reload the page, apply it.

## Inputs and provenance
| Input | Comes from | Trusted? |
|---|---|---|
| Filter name | the user | no |
| Filter values | the filter panel (SPEC-03) | no, the request can be forged |
| Design | `designs/saved-filters.png` (frame "Orders / saved") | — |

## Untrusted inputs
- Filter name: length and uniqueness by AC-3, shown as plain text.
- Saved filter ID in the URL: NFR-2.

## Traceability
| US | AC | Priority | Verify | Edge cases | NFR | Source |
|---|---|---|---|---|---|---|
| US-1 | AC-1 | must | ui | — | NFR-1 | design `saved-filters.png` "Orders / saved" |
| US-1 | AC-2 | must | e2e · orders | — | — | request |
| US-1 | AC-3 | must | api | EC-1 | — | Q-2 (user, 2026-01-15) |
| US-1 | AC-4 | must | ui | — | — | ux-design-review, error state |
| US-2 | AC-5 | should | ui | — | NFR-1 | design `saved-filters.png` "Orders / saved" |
| US-2 | AC-6 | should | ui | — | — | P-1 (accepted) |
| (all) | — | — | api | — | NFR-2 | untrusted-inputs checklist |
| (all) | — | — | api | — | NFR-3 | Q-3 (user, 2026-01-15) |
| — | — | — | — | EC-2 | — | open Q-1 |

## Open questions
- Q-1 (non-blocking) What should happen when a saved filter uses a removed status?
  (raised 2026-01-15) — options: A) ignore that value and say so, B) show no orders —
  recommended: A
```

## Bad → good acceptance criteria

| Bad | Why | Good |
|---|---|---|
| The system should load orders fast. | vague word, no unit, "the system", no pattern keyword | WHEN the user opens the orders page, the app shall show the first 50 orders within 1 s with 10 000 orders stored. [verify: e2e] |
| WHEN the user clicks Save, the app shall save the settings and show a toast. | two results in one | AC-a … the API shall return the stored settings. [verify: api] · AC-b … the app shall show a confirmation message. [verify: ui] |
| The API shall insert a row into `saved_filters`. | implementation (table name) | WHEN a valid save request arrives, the API shall return the saved filter with its ID. [verify: api] |
| The app shall handle errors properly. | untestable | IF the orders request fails, THEN the app shall show an error message with a "Retry" action. [verify: ui] |
| IF the file is huge, THEN the server shall truncate it. | no threshold, no observable outcome | IF an import has more than 5 000 rows, THEN the server shall import the first 5 000 and report `truncated: true`. [verify: unit] |
| WHEN the user is on the settings page and the key is missing… | a state written as WHEN | WHILE no API key is configured, WHEN the user starts an export, the app shall show a link to Settings instead of starting it. [verify: ui] |
