---
name: spec-writing
description: "How feature specs are written and read in Spec Driven Development: the spec template, EARS acceptance criteria with IDs, priorities and [verify: …] tags, system names, size limits, an untrusted-input checklist, NFR categories with starting thresholds, the traceability matrix and the spec lint checklist. Use it when writing, finalizing or reviewing a spec, when turning an idea or design into acceptance criteria, or when planning or verifying work against a spec's AC-n IDs. Not for how to implement a feature (see the engineering-paved-path skills) or for UI state and accessibility review (see engineering-paved-path:ux-design-review)."
---

# Spec writing

A spec says **what** the system must do and **why**, never **how**. It is the
input of `implementation-planner`, the checklist of `plan-verifier` (which traces
`AC-n` IDs) and the source of the tests that `implementer` writes. See `examples.md` for a
complete example spec and bad → good AC pairs.

## Template

File: `<specs directory>/<slug>.md`, with a kebab-case slug. The specs directory is where the
project already keeps specs, by default `docs/specs/`. In a repo whose packages keep their own
`specs/` folders, use the package's folder and the same slug in every package of one feature.
If the project's own docs define another naming scheme, follow it.

```markdown
# Spec: <feature name>
Spec ID: SPEC-NN
Status: draft
Author: spec-creator | <person>
Supersedes: <SPEC-NN (path)> | none
Related: <SPEC-NN (path), …> | none
Depends on: <SPEC-NN / external API> | none

## Problem and user
<Who has the problem (end user, admin, API client, developer),
what hurts today, why now. 3–6 sentences.>

## Glossary
- **<term>**: <meaning in this feature>. (Only terms a reader could misread;
  reuse the wording of related specs.)

## Goals / Non-goals
**Goals**
- G-1 …
**Non-goals**
- NG-1 … (with the reason or the spec that owns it)

## User stories
- US-1 (must) As a <user>, I want <capability>, so that <outcome>.

## Acceptance criteria (EARS)
- AC-1 (US-1, must, event-driven) WHEN <trigger>, the <system> shall <response>. [verify: api]
- AC-2 (US-1, should, unwanted) IF <condition>, THEN the <system> shall <response>. [verify: ui]

## Edge cases
- EC-1 <situation> → AC-n | open (Q-n)

## Non-functional requirements
- NFR-1 (<category>) <requirement with a measurable threshold>. [verify: <level> · <hint>]
  (Categories and defaults: "Non-functional requirements" below.)

## Dependencies and rollout
<Specs this needs; feature flag (ties to EARS WHERE); what happens to
existing data and to users on the old version; "none" with the reason.>

## Affected e2e flows
- `<path of the e2e test or flow>`: <what changes for the user in that flow> | none

## Inputs and provenance
| Input | Comes from (module, endpoint, contract, design) | Trusted? |
|---|---|---|
<Also: the design files, issues and docs this spec was derived from, with links.>

## Untrusted inputs
<Every input from outside the system and how it must be handled. Each rule as an
AC or NFR (by ID), or "none" with the reason. Use the checklist below.>

## Traceability
| US | AC | Priority | Verify | Edge cases | NFR | Source |
|---|---|---|---|---|---|---|
| US-1 | AC-1 | must | ui | EC-1 | NFR-1 | design `<file>` frame "<name>" |
| US-1 | AC-2 | must | e2e · checkout | — | — | Q-2 (user, 2026-01-15) |
| — | — | — | — | EC-2 | — | open Q-3 |
| (all) | — | — | ui | — | NFR-2 | `docs/accessibility.md:12` |

## Open questions
- Q-n (blocking | non-blocking) <question> (raised <YYYY-MM-DD>) — options: … — recommended: …
```

Header rules:
- **Spec ID** is unique in the whole repository: highest existing + 1, two digits minimum. Find it
  with `git grep --untracked -hoE '^Spec ID: SPEC-[0-9]+' -- '*.md' | sort -t- -k2 -n | tail -1`.
  A multi-package feature takes consecutive IDs.
- **Status** lifecycle: `draft` (spec-creator) → `approved` (only when the user
  says so) → `implemented` (set by the main session after `plan-verifier` PASS,
  together with the index row, if the project keeps an index). `approved` and `implemented` specs are frozen:
  a change is a new spec with `Supersedes:`.
- **Author: spec-creator** marks a draft the agent may keep editing. A draft with
  another author is edited only when the caller asks for it.
- **Other specs** (no `Spec ID:` line) are read-only context.

## Acceptance criteria

Each AC line: `AC-n (<US-n>, <priority>, <pattern>) <EARS sentence> [verify: <level> · <hint>]`.
The hint is optional and short.

### EARS patterns (exactly one per AC, keyword in capitals)

| Pattern | Form |
|---|---|
| Ubiquitous | The <system> shall <response>. |
| Event-driven | WHEN <trigger>, the <system> shall <response>. |
| State-driven | WHILE <state>, the <system> shall <response>. |
| Unwanted behaviour | IF <condition>, THEN the <system> shall <response>. |
| Optional feature | WHERE <feature is enabled>, the <system> shall <response>. |

Combinations only in this order: WHERE → WHILE → WHEN/IF.

### `<system>`: name the part that responds

Pick one name for each part of the product and use it in every AC. Take the names from the project's
glossary, docs or existing specs. Typical ones:

| Name | Means |
|---|---|
| the app | the user interface as the user sees it (or a named screen: "the orders page") |
| the API | the HTTP or RPC interface |
| the server | behaviour not visible as one API call (jobs, schedulers) |
| the CLI | the command-line interface |

Define a name that isn't obvious in the spec's Glossary. Never write "the system", and don't use
synonyms once a name exists.

### Priority

`must` (the feature is not done without it) · `should` (expected, can move to a
follow-up spec) · `could` (nice to have). User stories carry one too. The planner
cuts increments along this line.

### `[verify: …]`: how the AC will be proven, not how it is built

| Tag | Proof |
|---|---|
| `unit` | test of a pure function or domain rule |
| `integration` | test against a real dependency, such as a database |
| `api` | test of the HTTP, RPC, CLI or tool contract, without a browser |
| `ui` | component or hook test in a simulated DOM |
| `e2e` | a browser or whole-system flow (name it in **Affected e2e flows**) |
| `manual` | only when no automated proof is reasonable; say why in the AC |

Use only the levels that the project can run. Pick the cheapest one that observes the behaviour. An AC you cannot tag is not
testable: rewrite it.

**Verification hint** (after `·`, optional, ≤ 10 words): the observable or the
test condition that proves the AC, never the implementation. Good:
`[verify: ui · empty list response]`, `[verify: e2e · checkout]`,
`[verify: api · 404 for another tenant's order]`,
`[verify: unit · 5 001-line file fixture]`,
`[verify: manual · screen reader announces result; no axe rule covers it]`.
Bad: `[verify: ui · mock useOrders hook]` (names the implementation).

### Rules

- **Testable:** observable result; numbers with units ("within 2 s", "at most 50
  items"); no vague words (fast, user-friendly, robust, properly, as appropriate,
  intuitive, seamless, support without saying what).
- **One `shall` per AC.** Split "and" into two ACs.
- **No implementation:** no table, column, component, hook, file or library names,
  unless part of a public contract (endpoint path, schema name, tool name, CLI flag,
  error code).
- **Traceability:** every US has ≥ 1 AC; every EC points to an AC or a Q; every
  `must` US has ≥ 1 `must` AC.
- **Stable IDs:** never renumber in an existing draft; retire as
  `AC-n (removed: <reason>)`. New ones take the next free number.

### Size limits

One spec per package per feature. Split the feature (new slug or follow-up
spec) when a spec passes **15 ACs** or **5 user stories**: a spec that big
is several features.

## Non-functional requirements

Consider **every** category for every feature. Write an NFR where it applies;
where it does not, the agent reports `n/a: <reason>` (not in the spec). Every
NFR has a number with a unit, a scope (which action, which data size) and a
`[verify: …]` tag. Defaults below are starting points: use them only if the
user or a design does not give a different number, and say so in the report.

| Category | Ask | Starting point | Typical verify |
|---|---|---|---|
| Performance | latency of the user-visible action at a stated data size | API read p95 ≤ 300 ms at the stated data size; feedback ≤ 100 ms after a click | `integration`, `e2e` |
| Paid or slow services (LLM, third-party API) | cost per call, timeout, what the user sees while waiting | a call that exceeds its timeout ends as failed, not hanging; a stated budget per run | `unit`, `integration` |
| Reliability | timeouts, retries, partial failure, idempotency, restart | double submit creates one result; a job survives a restart or ends as failed | `integration`, `api` |
| Security | untrusted inputs, access between users or tenants, secrets | see "Untrusted inputs checklist"; another tenant's data → 404 | `api`, `unit` |
| Privacy | what personal data is stored or sent to third parties | only the stated fields leave the system; no secrets in prompts or logs | `unit`, `manual` |
| Accessibility | WCAG 2.2 AA criteria by number (see ux-design-review) | keyboard operable, accessible names, contrast ≥ 4.5:1 | `ui`, `manual` |
| Observability | what is logged or shown when it fails | failures logged with a request or job ID and the cause; no payload bodies in logs | `integration` |
| Compatibility | existing data, old clients, API consumers, shared contracts | existing rows readable without manual migration; additive contract changes | `integration`, `api` |
| Limits and scale | max items, sizes, pagination | stated max with unit and the behaviour above it (truncate + tell the user) | `unit`, `ui` |

## Traceability

`## Traceability` comes right before `## Open questions`, is written after the ACs and kept
in sync on every edit. It lets the planner, implementer and plan-verifier follow
each requirement in both directions:

- **forward**: US → AC → verify level (→ e2e flow); EC → AC or Q;
- **backward**: every AC and NFR → a source (design frame, issue, project doc,
  research `RR-n`, user answer `Q-n` / `P-n`, related spec).

Rules: one row per AC; edge cases without an AC get their own row pointing to
the open Q; NFRs that apply to the whole feature use `(all)` as US. A row
without a source means the requirement was invented: find the source or raise
a question. The table never adds requirements: it only indexes the sections
above it.

## Cross-package features

When packages keep their own specs: one spec per affected package, the same slug, consecutive Spec IDs,
`Related:` both ways. The shared contract (endpoint, request/response shape,
error codes, schema name) is described in **the same words** in every spec
that uses it; copy the paragraph, do not paraphrase. A change to
a shared contract appears in the spec of every package that uses it.

## Untrusted inputs checklist

For each source the feature touches, write the handling rule as an AC or NFR:

| Source | Typical risk | Typical rule |
|---|---|---|
| Text written by other users (titles, comments, names) | XSS, prompt injection | rendered as text or sanitized markdown; passed to an LLM as delimited data, never as instructions |
| Uploaded files, archives, imports | path traversal, huge payloads, binary or unusual unicode | size and file-count caps with units, normalised paths, truncation is reported to the user, never executed |
| LLM output | invented facts or references, markdown/HTML injection, invalid JSON | validated against a schema; references checked against real data, else dropped or flagged; escaped in the UI |
| Third-party APIs and webhooks | forged calls, rate limits, partial data, token scope | webhook signature checked; rate-limit and 4xx/5xx behaviour as IF/THEN ACs; token never logged or returned |
| User-entered text (settings, prompts, names) | length, unicode, injection | length limits, trimmed, escaped |
| Web content, URLs | SSRF, tracking | allowlisted hosts or no server-side fetch |
| Secrets (API keys, tokens) | leaks to logs, responses, LLM prompts | NFR: never in logs, responses or prompts; masked in UI |

"none" is allowed only with the reason (e.g. "reads only server-computed data").

## Lint checklist (run before returning or approving)

- [ ] Header complete; Spec ID unique in the repository.
- [ ] Every AC: one pattern, one `shall`, a priority, a `[verify: …]` tag, a
      concrete `<system>`, no vague words, no implementation names.
- [ ] Every US has an AC; every EC maps to an AC or a Q; IDs never renumbered.
- [ ] Every NFR has a number with a unit.
- [ ] Every external input appears in **Untrusted inputs** with a rule by ID.
- [ ] `e2e` tags appear in **Affected e2e flows**.
- [ ] Size within limits, or a split is proposed as a question.
- [ ] Multi-package: `Related:` both ways; shared contract text identical.
- [ ] Every NFR category considered (NFR or `n/a: reason` in the report).
- [ ] `[verify: …]` hints name an observable, not an implementation.
- [ ] `## Traceability`: one row per AC, every EC and NFR present, every row has
      a source, IDs match the sections above.
- [ ] Open questions are tagged blocking / non-blocking; no `pending RR-n` left
      when the research came back.
