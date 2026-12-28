# notion-api-wrapper

## 6.1.0-beta.4

### Minor Changes

- afb815b: `FilterBuilder.build()` now returns `undefined` when no filters have been added. This lets JSON serialization omit the `filter` field, as documented by Notion for unfiltered queries.

## 6.1.0-beta.3

### Minor Changes

- 2d9935a: Add a data source iterator and page builder to `NotionClient`.

## 6.1.0-beta.2

### Minor Changes

- 29118c6: Add opt-in, configurable retries to `NotionClient`.
- 29118c6: Allow custom `fetch` implementations per `NotionClient` instance or per API call.

### Patch Changes

- 7dfc54a: Return `null` for unsupported formula and rollup values when simplifying Notion page properties.

## 6.1.0-beta.1

### Minor Changes

- 3945766: Honor includeTrashed option in data source queries

### Patch Changes

- 11382f8: Fix empty icon breaking data source query

## 6.1.0-beta.0

### Minor Changes

- dd3783f: Remove archived field in order to align with API version 2026-03-11. Use `in_trash` instead.
- 1a724b0: Support page move API
- e12f304: Sync Notion types

## 6.0.0-beta.7

### Minor Changes

- 9c0cdce: Sync Notion types

## 6.0.0-beta.6

### Minor Changes

- 2a0e74b: Add retrieveDatabase
- 2a0e74b: Add cli to extract page, database, and block ids from urls, as well as to fetch datasource ids

## 6.0.0-beta.5

### Patch Changes

- 947cc9e: Setup npm trusted publishing

## 6.0.0-beta.4

### Major Changes

- 6f9c48a: Make NotionDataSource.properties read-only
- 6f9c48a: Make notionToken private, make notionVersion read-only in PageBuilder and NotionClient
- 6f9c48a: Rename NotionDataSource.getColumns -> NotionDataSource.getProperties
- c53b24c: Expose Notion API error messages and combine error classes.
- 6f9c48a: Make FilterBuilder.filters read-only

## 6.0.0-beta.3

### Minor Changes

- 8b8a26a: Allow title property key override in `PageBuilder.title` method.

## 6.0.0-beta.2

### Minor Changes

- 3eed435: Vendor Notion types

## 6.0.0-beta.1

### Major Changes

- dc1a229: Refactor the package API to support Data Sources from the new Notion API version.
- dc1a229: Combine queryDataSource and queryDataSourceFull.

### Minor Changes

- b4c5f91: Expose NotionClient class as an alternative way to use the API.

## 6.0.0-beta.0

### Major Changes

- 19b613b: Change default yieldSize to 1
- 19b613b: Return the bare result when DatabaseIterator yieldSize is 1
- 19b613b: Use actual date objects for date props instead of strings
- 19b613b: Refactor DatabaseIterator and rename it to NotionDatabase
- 19b613b: Change environment variable to look for from NOTION_API_KEY to NOTION_TOKEN
- 19b613b: Switch to modern ESM output
- 19b613b: Set minimum supported node version to 20

### Minor Changes

- 19b613b: Validate page and database ids
- 19b613b: Allow chaining with page builder
- 19b613b: Improve error consistency
- 19b613b: Expose getter for page builder data
- 19b613b: Add fetch, update, trash support to PageBuilder
- 19b613b: Implement PageBuilder
- 19b613b: Implement trashPage
- 19b613b: Expose get and update functions
- 19b613b: Expose create page function
- 19b613b: Implement PageBuilder.from

### Patch Changes

- 19b613b: Update examples
- 19b613b: Pass auth options to get page and create page from page builder
- 19b613b: Improve typings
- 19b613b: Improve database iterator typing
- 19b613b: Default end date to null in page builder
