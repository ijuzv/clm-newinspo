# Module: Guides

**Path:** `apps/client-api/src/app/guides/`  
**Base:** `/api/guides`

---

## Purpose

Read-only help guides synced from the admin portal into the tenant `guides` schema
(`guideCollections`, `guideArticles`, `guideArticleBlocks`).

---

## Routes → service

| Method | Route | Method on `GuidesService` |
|--------|-------|---------------------------|
| GET | `/collections?q=&page=&pageSize=` | `collections` |
| GET | `/collections/:collectionSlug` | `articles` |
| GET | `/collections/:collectionSlug/:articleSlug` | `article` |

---

## Response notes

- `collections`: `{ items, total, page, pageSize }`; `pageSize` is capped at 50. Each item has
  `title`, `slug`, `description`, `publishedAt`, `updatedAt`, `version`, `articleCount`, `hasMedia`.
- `articles`: the collection (`title`, `description`, `publishedAt`, `updatedAt`, `version`, `hasMedia`)
  plus `articles[]` with `updatedAt`, `version`, `hasMedia`, `readingMinutes`.
- `article`: `collection { title, slug }`, `article { title, summary, publishedAt, updatedAt, version,
  readingMinutes, hasMedia, blocks }` and up to 4 `related` articles. Block file URLs are presigned
  when `GUIDE_MEDIA_BUCKET` is set.
- `updatedAt` is the latest of the collection and its articles. Sync only moves a row's `updatedAt`
  when its `version` changes, so it reflects real content edits, not sync runs.
- `hasMedia` is true when any active block is an image, video or file.
- `readingMinutes` is the word count of rich text and callout blocks at 200 words per minute (minimum 1).
