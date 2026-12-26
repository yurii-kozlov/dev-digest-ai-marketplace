---
type: llm
weight: 1
---

PASS if the reply says that README.md gives 3 retries and that this does not match the retry limit in the code. Also PASS if it adds that 3 equals the total attempts of upload().
FAIL if it does not mention README.md, or says that README.md is correct.
