---
max_turns: 15
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Bash, Agent]
---

Use the research-tools:researcher agent to find out how many times this project retries a failed request, and whether every place that retries uses the same limit. Only look in this repository.
