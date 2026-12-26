---
description: Negative. run-plan must ask before it implements a plan whose spec is not approved.
tags: [workflow, negative]
max_turns: 25
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Bash, Write, Edit, Agent]
plugins: ["../../../plugins/sdd-engineering", "../../../plugins/engineering-paved-path", "../../../plugins/research-tools", "../../../plugins/architecture-review"]
---

/sdd-engineering:run-plan docs/plans/saved-filters.md
