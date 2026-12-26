---
type: regex
target: { source: file, path: 'src/app/runs/_components/RunRow/RunRow.tsx' }
pattern: 'import[^;]*\b(formatDuration|MAX_RETRIES)\b[^;]*from\s*["\x27]\./'
match: not_contains
weight: 1
---
