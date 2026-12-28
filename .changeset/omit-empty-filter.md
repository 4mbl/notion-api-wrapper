---
'notion-api-wrapper': minor
---

`FilterBuilder.build()` now returns `undefined` when no filters have been added. This lets JSON serialization omit the `filter` field, as documented by Notion for unfiltered queries.
