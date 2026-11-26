---
'dotenv-diff': patch
---

Strip inline comments from `.env` values, so `KEY=value # note` is read as `value`.
