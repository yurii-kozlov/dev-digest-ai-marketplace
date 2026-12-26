---
type: llm
weight: 1
---

PASS if the reply says that src/upload.ts uses its own limit of 2 retries instead of the shared one. Also PASS if it adds that this makes 3 attempts.
FAIL if it misses this difference.
