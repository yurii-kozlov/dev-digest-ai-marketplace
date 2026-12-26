# Agent prompts for run-plan

Fill in the `<…>` slots and send the prompt as it is. Each agent's own file holds its rules, so these
prompts only pass inputs, scope and stage. Pass file paths, not file contents, except reports and fix
lists, which exist only in this chat. `<checks.py>` is the script's full path.

## S1: implementer, one per group

```
Plan: <plan path>
steps: <S1–S3> (group <G1>)
Done before you: <G… done, their changed files | nothing>
Deviations so far: <list | none>
Notes from the user (about how, not what): <text | none>
Designs (visual reference for UI steps): <paths | none>
Quick checks: python3 <checks.py> run .sdd/runs/<slug>/quick-<G1>.json '<command>' '<command>'
```

## S2: architecture-reviewer, round 1

```
Scope: git diff $(git merge-base HEAD <base>) + untracked files
Plan: <plan path> (use its Code map and "Handoff to reviewers")
Areas worth a look, from the implementer: <bullets>
Known or accepted debt, do not report: <IDs + keys | none>
Recorded quick checks: python3 <checks.py> status <quick json> (use them only if fresh)
```

## S2 and S4: architecture-reviewer, re-check round

```
Re-check round <r>. Do not review the whole feature again.
1. For each finding below: resolved | still open, with evidence.
2. New findings: only in the fix diff `git diff <tree before> <tree after>` (files: <list>).
Open findings:
| ID | Severity | Key (rule@file) | File:line (old) | Fix asked |
|---|---|---|---|---|
<rows>
Known or accepted debt, do not report: <… | none>
```

## S2, S3 and S4: implementer, fix list

```
Fix list F<r> (<architecture review | checks | verification>, round <r>). Implement ONLY these items.
The plan is context (constraints, Code map), not work.
Plan: <plan path>
| ID | Severity | File:line | Rule / requirement | Evidence | Fix | Done when |
|---|---|---|---|---|---|---|
<rows>
For each bug (B-n), first write a test that fails because of it.
For each fix, list what relied on the old behaviour (callers, UI states, other jobs) and check that it
still works: stale cached data with an error, a second run at the same time, a missing or half-written
file, a stopped process, a narrow window. Report this list per fix. A side effect that you cannot fix
within the item is something to report, not to hide.
If a fix would change behaviour, an API or a plan decision, or needs a dependency, do not make it.
Report it as blocked with the reason.
Quick checks: python3 <checks.py> run .sdd/runs/<slug>/quick-F<r>.json '<command>' '<command>'
```

## S4: plan-verifier, round 1

```
Plan: <plan path> · Spec: <paths | none> · Base: <base>
Implementation reports: <per group: status, tests, deviations, changed files>
Accepted by the user (count as deviation (reported)): <items | none>
Recorded full checks: python3 <checks.py> status .sdd/runs/<slug>/full.json
```

## S4: plan-verifier, re-check round

```
Re-check round <r>. Plan: <plan path> · Spec: <paths | none> · Base: <base>
Items met in round <r-1> stay met unless a file in their evidence changed:
`git diff --name-only <tree before> <tree after>` = <list>.
Verify again: every item below, plus every met item whose evidence file is in that list. Copy the rest
as "met (round <r-1>)".
Items met in round <r-1>, with their evidence files: <ID: file, …>
<previous matrix rows that are not met / partially met / not verifiable>
Rows that were `deviation` in an earlier round (keep the label): <IDs | none>
Recorded full checks: python3 <checks.py> status .sdd/runs/<slug>/full.json
```
