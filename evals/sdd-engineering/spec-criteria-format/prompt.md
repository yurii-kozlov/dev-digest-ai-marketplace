---
description: The plugin loads, and its spec skill sets the format of acceptance criteria.
tags: [workflow, smoke]
max_turns: 12
allowed_tools: [Read, Glob, Grep, Skill]
plugins: ["../../../plugins/sdd-engineering", "../../../plugins/engineering-paved-path", "../../../plugins/research-tools", "../../../plugins/architecture-review"]
---

Turn this idea into acceptance criteria for a spec, with IDs, and reply with the criteria only. Don't write any files.

On the orders page a user can save the current filters under a name and apply them later with one click. A name must be unique for that user. A user can have at most 20 saved filters.
