# Admin Panel — Blog SEO & Rich Text Key Takeaways Guide

## 1. Overview
The backend has been updated to support:
- **Rich Text Key Takeaways** via the new optional field `keyTakeawaysHtml` (backward-compatible with existing `keyTakeaways` array).
- **Optional SEO Override Fields** (`metaTitle`, `metaDescription`, `ogTitle`, `ogDescription`, `featuredImageAlt`) — falls back to `title` / `summary` when omitted.
- **Clean Canonical Blog URLs** — `blogLink` is now automatically generated as `https://namahastro.com/blog/<slug>` (instead of `https://api.namahastro.com/article/blog/<slug>`).

No existing Admin Panel features or API routes were removed.

---

## 2. Step-by-Step Admin Panel Changes

### Step 1: Replace Key Takeaways Input With Rich Text Editor
In the **Add Blog** and **Edit Blog** form:
1. Replace the plain text `Key Takeaways` input with the **same rich text editor** you already use for `Content` (`mainContent`), supporting headings, bold, italic, underline, strikethrough, bullet/numbered lists, links, alignment, blockquote, and clear formatting.
2. When submitting the form (`multipart/form-data`), append:
   ```js
   formData.append("keyTakeawaysHtml", keyTakeawaysEditorHtml);
   ```
3. You may still leave the old `keyTakeaways` field empty or omitted for new posts.

### Step 2: Pre-Fill Editor When Editing an Existing Post
When loading an article via `GET /api/article/detail/:slug` (or your admin get-by-id endpoint):
- If `article.keyTakeawaysHtml` is non-empty → load it into the rich text editor.
- If `article.keyTakeawaysHtml` is empty and `article.keyTakeaways?.length > 0` → optionally convert each `{ point }` item into `<ul><li>...</li></ul>` so editors can upgrade old posts seamlessly.

### Step 3: Add Optional SEO Fields (Recommended)
Add a collapsible **SEO Settings (Optional)** section in the Add/Edit Blog form and send them in `formData`:

| Form Field | Purpose | Fallback if Empty |
|---|---|---|
| `metaTitle` | HTML `<title>` tag | `article.title` |
| `metaDescription` | Meta description (aim for ≤ 155 chars) | `article.summary` (trimmed to 155 chars) |
| `ogTitle` | Social share title (OG / Twitter) | `article.title` |
| `ogDescription` | Social share description | `metaDescription` |
| `featuredImageAlt` | Image `alt` text for SEO & accessibility | `article.title` |

### Step 4: Use `article.blogLink` Directly
Anywhere the Admin Panel has a **"View Blog"** or **"Copy Link"** button:
- Use `article.blogLink` returned by the API directly (`https://namahastro.com/blog/<slug>`).
- Do **not** hardcode `https://api.namahastro.com/article/blog/<slug>`.

---

## 3. API Endpoints Used

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/article/admin/create` | Admin Bearer Token | Create blog (`multipart/form-data`) |
| `PUT` | `/api/article/admin/update/:id` | Admin Bearer Token | Update blog (`multipart/form-data`) |
| `GET` | `/api/article/detail/:slug` | Public / Token | Fetch article details including `keyTakeawaysHtml` & SEO fields |
| `GET` | `/api/article/admin/subscribers` | Admin Bearer Token | List newsletter subscribers |

### Form-Data Fields Summary (`create` / `update`)
- Files: `thumbnail`, `bannerImage`, `authorProfilePic`, `video`
- Existing text fields: `title`, `subtitle`, `slug`, `category`, `authorName`, `authorDesignation`, `readTime`, `summary`, `mainContent`, `quoteText`, `quoteAuthor`, `tags` (JSON array), `ritual` (JSON object), `keyTakeaways` (JSON array), `isFeatured`, `isPublished`
- **New optional fields:** `keyTakeawaysHtml`, `metaTitle`, `metaDescription`, `ogTitle`, `ogDescription`, `featuredImageAlt`

---

## 4. Quick Verification (Postman)
1. Import `admin_panel_blog_seo_postman_collection.json`.
2. Set variables: `baseUrl`, `adminToken`, `articleId`, `slug`.
3. Run **Create Article (Rich Key Takeaways + SEO)** — verify `201 Created` and confirm `data.blogLink` starts with `https://namahastro.com/blog/`.
4. Run **Update Article** with updated `keyTakeawaysHtml` and SEO fields — verify `200 OK`.
5. Run **Get Article Detail** — confirm `keyTakeawaysHtml` and SEO fields are returned.
