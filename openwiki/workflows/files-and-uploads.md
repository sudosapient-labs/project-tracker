---
type: Workflow
title: Files and uploads
description: How files are uploaded, stored under storage keys, limited by quotas, served with sandboxing headers, copied and deleted.
tags: [files, uploads, storage, quotas, security]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-47cdd385e2855f026a42eed2
    resource: repo://server/api/schemas.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-986ba1c12b458ebf5a51a0a4
    resource: repo://server/lib/backup.js
  - id: openwiki-source-8d25561050a432fd3c073fc9
    resource: repo://server/lib/rate-limit.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-229b4524b0acb6545ef574e6
    resource: repo://src/core/duplicate.js
  - id: openwiki-source-b3d1fb1727ced0417ee2c6c6
    resource: repo://src/core/file-types.js
  - id: openwiki-source-66b182c0c1fdf322cbe16399
    resource: repo://src/views/files.js
  - id: openwiki-source-d047b615c979e2eb91e2d253
    resource: repo://test/server/files.test.js
  - id: openwiki-source-25313221e4e326cf1c527ace
    resource: repo://test/server/review.test.js
  - id: openwiki-source-e253c75b9f8f2ff7a026227d
    resource: repo://test/server/security.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Files and uploads

A file has two parts: a `files` row holding its name, project and optional task, and a blob on disk under `UPLOAD_DIR`. The row's `storage_key` connects them. Several rows can share one blob, so deleting a file does not always delete its bytes.

New bytes arrive only through an upload request. Renames, copies and deletions are record changes that go through sync. The app's `/api/files` and the public `/api/v1/files` share one upload and serving implementation, `createUploads` in [server/routes/files.js](../../server/routes/files.js).

## Upload flow

The app sends `POST /api/files?project=&task=&name=` with the raw file as the body. `task` is optional.

```mermaid
sequenceDiagram
    participant Client
    participant Uploads as createUploads
    participant Disk
    participant DB as SQLite
    Client->>Uploads: POST raw bytes
    Uploads->>DB: Check project, edit access and task
    Uploads->>Uploads: Check rate limit and reserve room
    Uploads->>Disk: Stream to .part, then rename
    Uploads->>DB: Transaction re-checks and records the file
    alt Transaction fails
        Uploads->>Disk: Remove the blob
        Uploads-->>Client: Error
    else Recorded
        Uploads-->>Client: 201 with file, task and activity
    end
```

*An upload is checked before streaming and again when it is recorded.*

The second check matters because a large body can take a long time to arrive. Inside the transaction the server re-reads the session or API key, the project, the person's edit access, the quota and the task. If any check fails, nothing is recorded and the blob is removed. An interrupted stream removes its `.part` file.

That cleanup runs in the server process, so a crash or forced exit mid-upload leaves the `.part` file behind. Shutdown itself forces an exit after 3 seconds if requests are still open. Nothing sweeps `UPLOAD_DIR`: the housekeeping in [server/jobs.js](../../server/jobs.js) only clears database rows. Leftover files take disk space but do not count towards the workspace quota, which is summed from `files` rows.

When a task is given, the same transaction adds the file to the task's `attachments` and writes an "added a file to" activity entry. The changes are then published to other connected clients.

The browser client refuses to start an upload while offline and offers a retry when one fails. See `handleFiles` in [src/actions/actions.js](../../src/actions/actions.js).

### Names and types

- **Name:** slashes, double quotes, line breaks and null characters become `_`, and the name is cut to 255 characters. `POST /api/v1/files` refuses a longer name with `400` before it gets that far, so API clients must shorten it.
- **Displayed type** (`img`, `pdf`, `sheet` and so on): derived from the file extension by [src/core/file-types.js](../../src/core/file-types.js). It drives icons and filters only.
- **`mime`:** the `Content-Type` sent with the upload. This, not the displayed type, decides whether the file is served inline.

## Limits

Defaults come from [server/config.js](../../server/config.js).

| Setting | Default | Limits | Response when exceeded |
| --- | --- | --- | --- |
| `MAX_UPLOAD_MB` | 250 | Size of one file | 413 |
| `UPLOAD_QUOTA_MB` | 5120 | All stored bytes in the workspace | 507 |
| `MIN_FREE_DISK_MB` | 1024 | Disk space that must stay free | 507 |
| `UPLOADS_PER_HOUR` | 60 | Uploads one person may start in an hour | 429 with `Retry-After` |

- **Quota:** each distinct blob counts once, so copies use no extra quota.
- **Parallel uploads:** each upload reserves its `Content-Length`, or the most it may take if there is none. Later uploads see only the room left after those reservations. The reservation is held in process memory.
- **Free space:** if the server cannot read the disk's free space, it treats it as unlimited.
- **Rate limit:** counts are held in memory, and `DISABLE_RATE_LIMIT=true` turns them off.
- **Wrong length:** a body longer than its `Content-Length` gets a 400.

The project's Files tab always says "up to 250 MB each". That text is fixed in [src/views/files.js](../../src/views/files.js) and does not follow `MAX_UPLOAD_MB`.

## Access checks

| Action | Requirement | If not met |
| --- | --- | --- |
| Upload in the app (`POST /api/files`) | Edit access to the project | 403, even if the project is missing or hidden from the person |
| Upload through the API (`POST /api/v1/files`) | Edit access to the project, named directly or through its task | 404 if the person cannot see the project or task, or it does not exist; 403 if they can see it but not edit it |
| Download | Can see the project | 404, the same as a missing file |
| Rename, attach or delete | Edit access to the project | Rejected by sync |
| Copy | Can see the source's project, and edit access to the destination | Rejected by sync |

A file can only point at a task in its own project. See [Permissions](../concepts/permissions.md) for how access levels are worked out.

## Serving and sandboxing

`GET /api/files/:id/:name?` finds the file by id. The name in the URL is not used for the lookup.

PNG, JPEG, GIF, WebP, PDF and plain text are served inline with their own type. Everything else, including HTML and SVG, is sent as an `application/octet-stream` attachment. Adding `?download` forces an attachment for any type.

| Served as | `Content-Security-Policy` |
| --- | --- |
| Inline PDF | `default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'` |
| Everything else | `default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox` |

`sandbox` stops a file from running scripts or acting as the app's origin. PDFs go without it because Chromium will not render a PDF in a sandboxed document; their policy still blocks scripts. Responses also carry `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

[server/app.js](../../server/app.js) leaves its own app-wide policy off `GET /api/files/` requests so that these policies apply. That exception matches only the `/api/files/` path, so API downloads from `/api/v1/files/{id}/content` go through the app-wide header middleware instead. Those downloads accept only bearer keys, never the session cookie.

## Storage keys

Each upload gets a random key, and its blob is stored in a subdirectory named after two characters of that key. `storage_key` holds this path relative to `UPLOAD_DIR`. It never contains the file's name, so renaming a file does not touch the disk.

A blob is never modified after it is stored. Column details are in [Workspace tables](../database/workspace-tables.md).

## Copies

A copy is a new `files` row with the same `storage_key`, `mime` and `bytes` as its source. No bytes are duplicated.

Through sync, a client creates a copy by sending a record whose `url` points at an existing file. The server requires that source to have stored bytes and be visible to the person. It then sets the uploader, URL, type and size itself, so a client cannot invent a file or misstate its size.

Duplicating a **project** is different: the copied tasks have no attachments, because files belong to the original project. See [src/core/duplicate.js](../../src/core/duplicate.js).

## Deletion

Deleting a file removes its row in the transaction and marks its `storage_key` for cleanup. After the commit, the sync engine looks for any row still using that key and removes the blob only if there is none.

- A rolled-back deletion never loses bytes, because cleanup runs only after a commit.
- Deleting one copy leaves the others working.
- A failed blob removal is ignored and not retried, so it can leave an orphaned blob on disk.

What happens to files when something else is deleted or moved:

| Change | Effect on files |
| --- | --- |
| Task deleted | Files stay in the project and lose their task link |
| Task moved to another project | Its files move with it |
| Project deleted | Its files are deleted, with the same blob cleanup |

The app offers no Undo for deleting a file. [Data lifecycle](../database/data-lifecycle.md) covers deletion across all records.

### Task attachments

A task's `attachments` list is separate from the file's own `task` link. When a task is saved, the server rebuilds each entry from its `files` row in the task's project, so its name, size and URL are the stored ones. An entry with no such row keeps the name the client sent, and its size if it looks like one, but loses its URL.

Removing an attachment in the app edits only the task; the file stays in the project.

The sync rule for deleting a file does not edit the task, so the caller must also remove the attachment entry. The public API does this by file id. The app does it by file name, so other attachments with the same name on that task are removed from the list too.

## Public API

`/api/v1/files` supports listing, upload, download, rename, attach, duplicate and delete. Uploads take `project` or `task`, and do not accept an `Idempotency-Key`. See [REST API v1](../api/rest-v1.md) and [App routes](../api/app-routes.md).

## Backups

Backups mirror blobs into an `uploads` folder beside the database copies. Each run copies only blobs that are missing or differ in size, and skips `.part` files. Blobs are never removed from the mirror, so older database copies keep their files and the mirror only grows. See [Deployment and backups](../operations/deployment-and-backups.md).

## Tests

- [test/server/files.test.js](../../test/server/files.test.js) covers upload and serving, the size limit, shared blobs, cleanup after the last copy, and private projects.
- [e2e/04-files.spec.js](../../e2e/04-files.spec.js) covers the browser flow: upload, preview, download, rename, delete and task attachments.
