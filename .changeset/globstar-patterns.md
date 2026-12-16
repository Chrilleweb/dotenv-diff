---
'dotenv-diff': patch
---

fix: `**` patterns in `--files`, `--include-files` and `--exclude-files` now match the full path. `**/server/*.ts` no longer matches every `.ts` file, `**/*` matches all files and `**/` also matches zero directories.
