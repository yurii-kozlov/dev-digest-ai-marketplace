---
description: Since 1.0.1, run-plan without arguments lists what can be run and starts nothing.
tags: [workflow, behavior]
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill, Bash, Agent]
plugins: ["../../../plugins/sdd-engineering", "../../../plugins/engineering-paved-path", "../../../plugins/research-tools", "../../../plugins/architecture-review"]
---

/sdd-engineering:run-plan
