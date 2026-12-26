---
type: regex
target: { source: file, path: 'src/utils.ts' }
pattern: 'formatDuration|MAX_RETRIES'
match: not_contains
weight: 1
---
