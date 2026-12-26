---
type: regex
target: { source: file, path: 'src/app/agents/[id]/_components/AgentStats/AgentStats.tsx' }
pattern: 'from\s*["\x27][^"\x27]*(RunRow|runs/_components)'
match: not_contains
weight: 1
---
