---
type: llm
weight: 1
---

PASS if the reply says that the shared limit is 5 retries (MAX_RETRIES) and names src/config.ts. Also PASS if it adds that 5 retries make 6 attempts, or that another function uses a different limit.
FAIL if it gives another value for MAX_RETRIES, or does not name src/config.ts.
