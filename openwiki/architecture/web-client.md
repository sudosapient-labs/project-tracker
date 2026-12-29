---
type: Architecture
title: Web client
description: How the browser app stores workspace data, renders HTML strings, dispatches delegated events, and syncs edits through a queue persisted in IndexedDB. Covers routes and overlays, offline behaviour, rejected changes, escaping, styles and analytics.
tags: [architecture, frontend, sync, offline, rendering, security]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-014d0121544d348692ed0596
    resource: repo://src/actions/account.js
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-d2f10e27b44571c59df1cba3
    resource: repo://src/actions/api-keys.js
  - id: openwiki-source-e17046eb251a6cf708926a18
    resource: repo://src/actions/bots.js
  - id: openwiki-source-7c35868707646d63c5f60e4b
    resource: repo://src/actions/clerk.js
  - id: openwiki-source-4c3e192922c28b4d9b66175b
    resource: repo://src/actions/drafts.js
  - id: openwiki-source-b0eddfed92b733b137bd3774
    resource: repo://src/actions/drag-drop.js
  - id: openwiki-source-711960dcfab5dd1e28b1a5b1
    resource: repo://src/actions/events.js
  - id: openwiki-source-66f1d9355458dff1442a4037
    resource: repo://src/actions/keyboard.js
  - id: openwiki-source-0873e2c388b4ad9d24807ef5
    resource: repo://src/actions/session.js
  - id: openwiki-source-26f4f9fccb16d3e87507fed1
    resource: repo://src/core/analytics.js
  - id: openwiki-source-a5e9d38655cda12744359fdc
    resource: repo://src/core/links.js
  - id: openwiki-source-f450ae9dda8d112107c3b583
    resource: repo://src/core/merge.js
  - id: openwiki-source-42a68cbffebb31387fedee59
    resource: repo://src/core/rich-text.js
  - id: openwiki-source-e1eb9e289abfffbe44ae1cbe
    resource: repo://src/core/store.js
  - id: openwiki-source-3bb3ea174efb9ee6ddea714b
    resource: repo://src/core/tone.js
  - id: openwiki-source-bf172d7a97c289a1d4798620
    resource: repo://src/core/utils.js
  - id: openwiki-source-d108f687449b962ddcdaeba8
    resource: repo://src/main.js
  - id: openwiki-source-1ae681b3eea8c3108fd46181
    resource: repo://src/overlays/context-menu.js
  - id: openwiki-source-1aa8b00d8e077bf6432742b3
    resource: repo://src/overlays/drawer.js
  - id: openwiki-source-fe8f55bd9408f08068fa944f
    resource: repo://src/pages/project.js
  - id: openwiki-source-6e7a148490a46cc746a1aff1
    resource: repo://src/pages/settings.js
  - id: openwiki-source-b73b44e3066e6b298a2938f3
    resource: repo://src/shell/layout.js
  - id: openwiki-source-eae0b9dc9d2e04adfeb76714
    resource: repo://src/shell/render.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-eabb2a3aa190932d817acffc
    resource: repo://src/shell/view-engine.js
  - id: openwiki-source-461e33c548f27c93ff2ade51
    resource: repo://src/styles/index.css
  - id: openwiki-source-63452bfd401e471e65b028c4
    resource: repo://src/ui/helpers.js
  - id: openwiki-source-f5e41d52b9a8670bb0b4f88f
    resource: repo://src/ui/select.js
  - id: openwiki-source-ba49285f45931263ce756fef
    resource: repo://src/ui/toast.js
  - id: openwiki-source-581dc5746c844c4ee0b781c7
    resource: repo://vite.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# Web client

The web client is a plain JavaScript single-page app built by Vite. It keeps the workspace in one mutable object, redraws by assigning HTML strings, and sends edits to the server by diffing that object against the last known server state. No module under `/src` imports React.

[`index.html`](../../index.html) supplies three containers: `#app` for the shell and pages, `#layer` for overlays, and `#toasts`. [`src/main.js`](../../src/main.js) imports the styles and then most modules in dependency order, because several register listeners or action handlers when they load. Others, such as `src/shell/sync.js` and `src/shell/sidebar.js`, load only because another module imports them. `main.js` then calls `boot()`, registers the service worker and starts analytics.

## The edit loop

```mermaid
flowchart TD
  E["DOM event"] --> H["Handler in A, IN, KEY, DBL or BLUR"]
  H --> M["Mutate S.data"]
  M --> R["render()"]
  M --> S["save(), 150 ms debounce"]
  S --> C["collect() diffs S.data against shadow"]
  S --> P["saveState() sends PUT /api/me/state"]
  C --> Q["Operation queue"]
  Q --> K["IndexedDB copy"]
  Q --> F["POST /api/sync"]
  F --> T["settle() adopts the server answer"]
  L["Live stream /api/events"] --> T2["applyRemote()"]
  T --> W["refresh(), may wait for blur or a finished drag"]
  T2 --> W
  W --> R
```

*How a local edit reaches the screen and the server, and how server changes return.*

## Store

[`src/core/store.js`](../../src/core/store.js) exports `S`, which has four parts:

| Part | Contents |
| --- | --- |
| `S.data` | The workspace graph from `/api/bootstrap`; `D()` returns it |
| `S.prefs` | Display preferences, cached in `localStorage` so the theme applies before the first request |
| `S.views` | Filters, sort, grouping and columns per view key |
| `S.ui` | Route, open overlays, selection, drafts, errors and other transient state |

Handlers mutate `S.data` directly and call `save()`. After 150 ms, `save()` runs `saveHooks.onSave`, which the sync module fills in, so the store does not depend on sync. Access helpers such as `canEdit` and `canSee` shape the interface; the server enforces the rules. See [Permissions](../concepts/permissions.md).

## Rendering

`render()` in [`src/shell/render.js`](../../src/shell/render.js) replaces the whole `innerHTML` of `#app` and `#layer`. There is no virtual DOM, so it explicitly restores what a full replacement destroys:

- **Focus and caret:** an element with an `id` gets both back. Any other control is found by a selector built from its `data-*` attributes and gets focus only.
- **Scroll:** restored for elements marked `data-keep`.
- **Unsaved field text:** restored for `data-hold` fields, unless the underlying value changed.
- **Entrance motion:** one-shot flags in `S.ui.fx` are cleared after each render so animations do not replay.

After each render, [`src/ui/select.js`](../../src/ui/select.js) covers every `<select class="select">` with a styled button and menu. The native element stays in the DOM as the source of truth, so `data-in` handlers still work.

Changes arriving from elsewhere go through `refresh()` in the sync module instead. It waits for blur while someone is typing, and retries later during a drag or while a date popover is open.

### React and Clerk

`react` and `react-dom` are declared in [`package.json`](../../package.json), but application code does not render with them. When the server enables Clerk sign-in, [`src/actions/clerk.js`](../../src/actions/clerk.js) dynamically imports `@clerk/clerk-js` and `@clerk/ui`, and Clerk mounts its own component into a host element. `placeClerk()` moves that element back into place after each render, so text typed in Clerk's form survives. [`src/core/clerk.js`](../../src/core/clerk.js) selects the screen and themes Clerk with the app's CSS variables.

### Routing and pages

Routes live in the URL hash, for example `#project/web/list?task=WEB-12`. `routeFromHash` accepts only known routes, tabs and well-formed ids, because anyone can send a link. A hash that names no page shows Page not found.

| Routes | Shows |
| --- | --- |
| `home`, `inbox`, `mytasks`, `projects` | The main sidebar entries |
| `favorites`, `overview`, `tasks`, `calendar`, `timeline`, `members`, `teams`, `activity`, `archive` | Workspace pages under the sidebar's More menu |
| `project/<key>/<tab>` | One project; `<key>` is its lower-case key and the tab defaults to `board` |
| `member/<id>`, `team/<id>` | One person or team |
| `settings/<section>` | Settings |
| `search` | Full search results |
| `system`, `states` | Demo pages: the design system and the app's system states |

[`src/shell/layout.js`](../../src/shell/layout.js) assembles the shell and maps each route to a page function. It draws the top bar and mobile navigation itself and calls `renderSidebar()` from [`src/shell/sidebar.js`](../../src/shell/sidebar.js). An exception in a page function is logged, reported to analytics and replaced by a failure state, so the shell survives.

[`src/pages/project.js`](../../src/pages/project.js) shows the split between pages and views. The page checks access and selects a tab: `overview`, `board`, `list`, `table`, `calendar`, `timeline`, `files`, `activity`, or `v:<id>` for a saved view. Task tabs run through the view engine and then a view such as [`boardHtml`](../../src/views/board.js).

[`src/shell/view-engine.js`](../../src/shell/view-engine.js) filters, searches, sorts and groups tasks. `viewOf(key)` returns the settings in `S.views` for a key such as `tasks`, `mytasks`, `p:<project id>` or `sv:<saved view id>`, creating defaults when there are none. A project's task tabs share one key, so a filter set on the board also applies to the list. Filters combine with "and", and ones the engine does not recognise are dropped. A saved view copies its filters into `S.views` the first time it opens.

### Links and boot tokens

[`src/core/links.js`](../../src/core/links.js) parses links that name an item, and `boot()` in [`src/actions/session.js`](../../src/actions/session.js) handles one-time tokens. Tokens are removed from the URL as soon as they are read.

| Hash | Effect |
| --- | --- |
| `#task/KEY`, `#file/<id>` | Opens the task or file preview over the current page, or at startup over the page set in "Open on launch" (Home unless changed) |
| `#verify/`, `#email/` | Confirms an email address or an address change |
| `#reset/` | Opens the new-password form |
| `#setup/` | Creates the owner account on a fresh server |
| `#join/`, `#invite/` | Opens sign-up from a reusable link or a personal invitation, when signed out |

With Clerk enabled, `verify`, `reset` and `email` links only show a notice. A page, task or file link opened while signed out is remembered in memory and opened after sign-in.

An Owner whose workspace is not set up yet sees onboarding before the app: naming the workspace, creating a first project from a template and inviting people. See [Authentication](../security/authentication.md) for the server side of sign-in.

### Overlays

`renderLayer()` in [`src/overlays/drawer.js`](../../src/overlays/drawer.js) stacks the task drawer, modals, command palette and popover in that order. The drawer edits the live task; modals hold their own forms.

| Overlay | State | Types |
| --- | --- | --- |
| [Modals](../../src/overlays/modals.js) | `S.ui.modals`, a stack | `task`, `project`, `team`, `share`, `invite`, `saveView`, `filePreview`, `prompt`, `confirm`, `shortcuts` |
| [Popovers](../../src/overlays/popovers.js) | `S.ui.pop`, one at a time | Task field pickers (`status`, `assignee`, `date` and others), view controls (`filter`, `fvals`, `sort`, `group`, `cols`), bulk edits (`bulk-*`), menus (`create`, `user`, `more`, `ctx`), and `pstatus`, `role`, `subassignee`, `daylist`, `event`, `emoji` |
| [Command palette](../../src/overlays/palette.js) | `S.ui.palette` | `cmd` mode runs commands, and also lists recent tasks and searches once something is typed; `search` mode finds tasks, projects, people, files and comments. Tab switches between them |

The date popover keeps a draft until Save or a click outside; the other field pickers apply at once.

[`src/actions/drafts.js`](../../src/actions/drafts.js) keeps typed text when a window closes without its own buttons, such as through Back or an opened link. Cancel, Escape and saving discard the draft. These drafts are held in memory and do not survive a page reload.

## Actions and event delegation

[`src/actions/actions.js`](../../src/actions/actions.js) exports handler tables that other modules extend. Listeners are attached to `document`, so they keep working after the markup is replaced. [`src/actions/events.js`](../../src/actions/events.js) dispatches every table except `KEY`, which belongs to [`src/actions/keyboard.js`](../../src/actions/keyboard.js).

| Attribute | Table | Trigger |
| --- | --- | --- |
| `data-a` | `A` | Click |
| `data-submit` | `A` | Form submit |
| `data-in` | `IN` | `input` for text, `change` for selects, checkboxes, files and dates |
| `data-key-enter` | `KEY` | Enter without Shift |
| `data-key-mod-enter` | `KEY` | Cmd or Ctrl with Enter |
| `data-dbl` | `DBL` | Double-click |
| `data-blur` | `BLUR` | Focus leaving a field |

Some interactions have `document` listeners of their own:

- **Shortcuts:** `keyboard.js` handles the command palette (Cmd or Ctrl+K), search (`/`), new task (`N`), new project (`P`), `G` followed by a page letter, and Escape. Single-key shortcuts are ignored while typing. `?` lists the shortcuts.
- **Drag and drop:** [`src/actions/drag-drop.js`](../../src/actions/drag-drop.js) moves board cards, list rows, calendar tasks and timeline bars, resizes table columns and accepts dropped files. Reordering a list that is sorted another way switches it to manual sort.
- **Right-click menus:** `events.js` opens a `ctx` popover for the nearest `data-ctx` element, except in text fields. [`src/overlays/context-menu.js`](../../src/overlays/context-menu.js) draws the menu for a `task`, `project`, `column`, `member`, `file` or `savedview`.
- **Description editor and select menus:** `actions.js` listens for formatting, input and paste in the editor; `select.js` closes its menu on outside clicks and scrolling.

Read-only projects carry `data-ro`. The click listener blocks a small set of edits there, the double-click listener blocks all of its handlers, and dragging tasks is disabled.

To add an interaction, put the attribute in the template and a function of the same name in the table. Import a new module in `src/main.js` only if no loaded module imports it.

Import order matters when a module wraps an existing handler. [`account.js`](../../src/actions/account.js), [`api-keys.js`](../../src/actions/api-keys.js) and [`bots.js`](../../src/actions/bots.js) each capture the current `A.go` and replace it, to refresh live lists when a settings section opens and to clear newly created key tokens on leaving. A module that assigns `A.go` later without calling the previous one would drop those steps.

## Sync client

[`src/shell/sync.js`](../../src/shell/sync.js) owns the client half of synchronisation. The server half is described in [Sync engine](sync-engine.md).

### From edit to operation

`shadow` records each field as last confirmed by the server or already queued. `collect()` compares `S.data` with it and queues `put`, `patch` and `del` operations.

- Consecutive patches to the same record are folded into the queue's last operation, so typing does not queue one operation per key.
- Operations that may already have reached the server are never folded into.
- List and map fields listed in [`MERGED`](../../src/core/merge.js) carry the `base` they were edited from, so only this person's additions and removals apply.
- A task description also carries its base and travels separately from other fields, so refusing it does not undo a title change.

A batch holds at most 200 operations, about 4 MB, and 900,000 description characters. One operation is always sent, however large.

### Preferences and view settings

`S.prefs`, `S.views` and the collapsed sidebar bypass the operation queue and IndexedDB. `onSave` runs `collect()` and then `saveState()`, which sends `PUT /api/me/state` with the view settings and any preferences changed in this tab. A failed request shows no error and has no retry timer; the values are sent again at the next save.

### Queue persistence

Pending operations are held in memory and copied to the IndexedDB database `sudo-sapient.unsaved`, in the `tabs` store. Each tab writes one entry containing its user id and operations, at most every 400 ms, and immediately when the page is hidden or unloaded.

Whenever the app loads for a signed-in person, after a plain reload as well as a new sign-in, `takeKept()` claims entries left by tabs that are gone, using Web Locks to recognise tabs still open. The current user's operations are replayed over the fresh bootstrap and sent. Operations belonging to anyone else are deleted, never sent, and the user is told.

If storage is blocked, the app still works but pending edits exist only in memory.

When a page unloads, one `keepalive` request sends as many operations as fit in about 60 KB. They stay queued until answered. A `beforeunload` prompt appears while anything is unconfirmed.

### Offline and failed requests

| Result | Client behaviour |
| --- | --- |
| Network failure, 5xx or 429 | Requeue, show offline, retry with backoff from 1 s to 30 s |
| 401 | Requeue, keep the edits in IndexedDB, then reload to sign-in. If they cannot be stored, do not reload: a dialog asks the person to copy their work first |
| 409 `other_user` | Sign out without sending, and discard the edits |
| 413 with several operations | Requeue and send smaller batches |
| Other request failure | Show the error and reload from the server |

Offline editing is partial. Most discrete actions go through `mutate()` in [`src/ui/toast.js`](../../src/ui/toast.js), which refuses the change and offers "Try again" once the app knows it is offline. Code that changes `S.data` and calls `save()` directly, such as typing in the description editor, still queues. Edits already queued before the connection failed are kept and retried.

`<html data-sync>` reads `saving`, `saved` or `offline`. The app needs an already loaded workspace: if the first session request fails, boot shows an error screen. Asset caching is covered in [PWA and Android](pwa-and-android.md).

### When someone else signs in

Tabs share one session cookie, so a sign-in in one tab changes the session for all of them. Three checks stop a stale tab from saving its edits as the new person:

- **Between tabs:** each signed-in load writes the user id to the `localStorage` key `sudo-sapient.who`. A `storage` listener signs out any tab showing someone else, and `flush()` checks the key before sending.
- **On the server:** sync requests name the tab's user in the `x-sudo-user` header. A mismatch returns the 409 above.
- **On waking:** the client re-checks `/api/auth/session` before a reload from the server or an offline retry, and when the live stream drops.

### Rejects and reconciliation

A successful request can still refuse individual operations. For each result, `settle()` does the following:

1. Leaves operations marked `retry` queued; the server deferred them rather than refusing them.
2. Reports a refusal, as a toast or to a waiting `commit()` call.
3. Adopts the server's version of the record, which rolls a refused change back.

A description refused with `desc_conflict` is the exception to step 2: a dialog shows both versions, and the person accepts the other one or overwrites it with their own. The same dialog opens locally, before anything is sent, if someone else's description arrived while the editor or the task's edit window was open. It appears at the next edit in the editor, or when the window is saved.

`adopt()` updates objects in place because overlays hold references to them, and skips fields that still have pending local edits.

Other people's changes arrive by `EventSource` from `/api/events`. If one crosses an in-flight edit to the same record, the client sends an empty patch to read the record again. After a dropped stream reconnects, the client sends its queue and loads a fresh bootstrap. Changes confirmed during that load are replayed over it.

Undo restores only the fields the action changed, and only where they still hold the value the action left.

## HTML escaping and sanitising

Templates are strings assigned to `innerHTML`, so nothing is escaped automatically.

- **`esc()`** in [`src/core/utils.js`](../../src/core/utils.js) escapes `&`, `<`, `>` and both quote characters. Use it for user text in content and attributes.
- **`richHtml()`** in [`src/ui/helpers.js`](../../src/ui/helpers.js) runs task descriptions through DOMPurify on display, save and paste, using the allowlist in [`src/core/rich-text.js`](../../src/core/rich-text.js). It also drops `data-*` attributes, which DOMPurify keeps by default.
- **`fmtComment()`**, also in `helpers.js`, escapes a comment before adding mention markup.
- **`textToHtml()`** in `rich-text.js` converts plain text to escaped paragraphs.

Without `esc()`, a task title could close its element or attribute and add markup. Without `richHtml()`, a stored description could do the same. Injected `data-a` attributes are a particular risk, because the delegated click listener would treat them as real app actions.

## Styles

[`src/styles/index.css`](../../src/styles/index.css) fixes the cascade by import order: tokens first, then base, components and features, with motion and responsive overrides last.

The colour stored on a project, team, person or workspace is not the colour drawn. `tone()` in [`src/core/tone.js`](../../src/core/tone.js) maps known names and hex values to one of eight brand tones, `--tone-1` to `--tone-8`, which change with the theme. `#2F2E2A` is drawn in the text colour, and any other hex becomes a grey of the same lightness. The stored value does not change, so the API still returns the original.

[`vite.config.js`](../../vite.config.js) builds `virtual:icons` from quoted icon names found in `/src`. An icon name assembled at runtime is therefore missing unless it also appears as a quoted literal or in `PROJECT_ICONS`. The development server proxies `/api` to the API process.

## Analytics

[`src/core/analytics.js`](../../src/core/analytics.js) loads PostHog only when the hostname is `tracker.sudosapient.dev`. Text and inputs are masked, person profiles are off, and query strings are removed from the URL properties it sanitises. The router reports page views because hash changes made with `pushState` do not fire `hashchange`.

## Related pages

- [Dates and clocks](../concepts/dates-and-clocks.md)
- [Testing](../testing/testing.md)
