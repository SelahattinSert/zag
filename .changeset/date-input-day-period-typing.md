---
"@zag-js/date-input": patch
---

Fix typing PM in locales where AM and PM start with the same letter, such as `ÖÖ` and `ÖS` in Turkish. The era segment
had the same problem.
