---
type: Architecture
title: PWA and Android app
description: How Sudo Tracker installs as a PWA, opens offline, receives push on a device, and ships as an Android Trusted Web Activity verified through assetlinks.json, including Back-button and link handling on phones.
tags: [pwa, service-worker, web-push, android, twa, assetlinks, mobile]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-1b39846981b9650453b0102c
    resource: repo://apps/android/app/build.gradle
  - id: openwiki-source-4c50893b3d59bfefec52235f
    resource: repo://apps/android/app/src/main/AndroidManifest.xml
  - id: openwiki-source-62722a85e0a7435c2ec82326
    resource: repo://apps/android/build.sh
  - id: openwiki-source-6cf941fb96af1c90622557a3
    resource: repo://apps/android/create-keystore.sh
  - id: openwiki-source-cfe1fc9e14e255afdf446b7e
    resource: repo://apps/android/generate.js
  - id: openwiki-source-117684dcb27da584db2e0329
    resource: repo://apps/android/README.md
  - id: openwiki-source-0e05d5b67384bcb69946333b
    resource: repo://apps/android/twa-manifest.json
  - id: openwiki-source-0f3ded4cdfb96d63ee10b36d
    resource: repo://e2e/06-pwa.spec.js
  - id: openwiki-source-20eeaca0ab530eaf1393d7db
    resource: repo://e2e/phone/01-phone.spec.js
  - id: openwiki-source-e21de4e070e82eb7a1025ce0
    resource: repo://public/manifest.webmanifest
  - id: openwiki-source-d9a126c7b65e7504a3f0c163
    resource: repo://public/sw.js
  - id: openwiki-source-1f9f44b5640ea5024e39c79b
    resource: repo://scripts/monochrome-icon.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-b4fc5034ed595b2c58f13a97
    resource: repo://src/actions/back.js
  - id: openwiki-source-3a7b3875a2705c337d14a300
    resource: repo://src/actions/push.js
  - id: openwiki-source-0873e2c388b4ad9d24807ef5
    resource: repo://src/actions/session.js
  - id: openwiki-source-0ebb2d252946a4abc858ccdd
    resource: repo://src/core/push-prefs.js
  - id: openwiki-source-dfa7b53981fbf3679bb0d085
    resource: repo://src/core/theme.js
  - id: openwiki-source-bf172d7a97c289a1d4798620
    resource: repo://src/core/utils.js
  - id: openwiki-source-cdc2781e27a90cbf131afd97
    resource: repo://src/pages/inbox.js
  - id: openwiki-source-6e7a148490a46cc746a1aff1
    resource: repo://src/pages/settings.js
  - id: openwiki-source-b73b44e3066e6b298a2938f3
    resource: repo://src/shell/layout.js
  - id: openwiki-source-d0d959c35c1223b7b9604175
    resource: repo://src/styles/responsive.css
  - id: openwiki-source-0205d7019a1a7327ec157e73
    resource: repo://test/server/assetlinks.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# PWA and Android app

Sudo Tracker has one client: the web app. A manifest and a service worker make it installable, and the Android app is a Trusted Web Activity (TWA), a small shell that opens the same site full screen. Site changes reach Android users without a new APK. Only shell changes (name, icon, colours, shortcuts, notification settings) need one.

For the client itself see [Web client](web-client.md). For what triggers a notification see [Notifications and jobs](../workflows/notifications-and-jobs.md).

## Manifest and caching headers

[public/manifest.webmanifest](../../public/manifest.webmanifest) declares a `standalone` app starting at `/`, with regular, maskable and monochrome icons and shortcuts to `/#inbox` and `/#mytasks`. It does not feed the Android project: matching changes must be copied into `twa-manifest.json`.

The monochrome icon and the push badge (`badge-96.png`) are drawn from `public/favicon.svg` by [scripts/monochrome-icon.js](../../scripts/monochrome-icon.js). Run `node scripts/monochrome-icon.js` after changing the mark. The script does not make the other icons in `public/icons/`.

When [server/app.js](../../server/app.js#L217-L236) serves the built client, it sends `/sw.js` and the manifest with `no-cache` so updates roll out, and `/assets/*` as immutable for a year.

## Service worker

[public/sw.js](../../public/sw.js) handles requests as follows:

| Request | Strategy |
| --- | --- |
| `/api/*`, non-GET, other origins | Not intercepted, never cached |
| Navigations | Network first, cached `/` as the fallback |
| `/assets/*` | Cache first, trimmed to 80 entries |
| Other same-origin GETs | Not intercepted |

- Only a successful, non-redirected HTML response for `/` itself refreshes the cached shell.
- Installation precaches `/`, the favicon and one icon. Hashed assets are cached as they are fetched through the worker.
- Because data is never cached, opening offline shows the "Can't reach Sudo Tracker" screen, not old tasks.
- A new worker takes over at once (`skipWaiting`, then `clients.claim`) and deletes caches with other names.
- In development it is registered as `/sw.js?dev` and leaves requests alone, so Vite's hot reload works.

## Push on the device

Two things must both be true for a device to receive push:

- **The account wants it.** The four `push_*` preferences are shared by client and server through [src/core/push-prefs.js](../../src/core/push-prefs.js). One that was never saved counts as on. With all four off, nothing is pushed.
- **This browser is subscribed.** [src/actions/push.js](../../src/actions/push.js) tracks this in `pushHere.subscribed`: `null` until known, `true` once the server has accepted the subscription during the current page load, and `false` otherwise.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Page
  participant W as Service worker
  participant S as Server
  U->>P: Tap Turn on or switch on a push toggle
  P->>U: Ask permission if undecided
  P->>W: Wait until ready, up to 10 seconds
  P->>S: GET /api/push/key
  P->>P: Reuse or create subscription
  P->>S: POST /api/push/subscriptions
  S-->>P: Accepted, push is on
```

Turning on push from the device button in Settings, a `push_*` toggle or the Inbox offer.

- **Prompting:** the permission prompt only follows a tap. Switching on any `push_*` toggle in Settings saves the account preference, then also asks for permission if undecided and subscribes this browser.
- **Silent refresh:** `refreshPush` never prompts. It subscribes if permission is already granted and the account wants push; otherwise it marks this browser as not subscribed. It runs on every signed-in page load, after sign-in or setup, when the browser's notification permission changes while signed in, after a failed sign-out, and from "Check again" in Settings.
- **Inbox offer:** the Inbox offers push when this browser supports it, permission is not denied, the account wants push and `pushHere.subscribed` is `false`. Dismissing it stores `ss-push-nudge-dismissed` in this browser's `localStorage`, so it does not return there. If storage cannot be read, the offer is not shown.
- **Worker problems:** if the worker is not ready within 10 seconds, push is reported as not on and the button can try again.
- **Changed server key:** a subscription made with another VAPID key is dropped and replaced.
- **Replaced subscription:** on `pushsubscriptionchange` the worker registers the new one itself. It retries network and 5xx failures after 1, 4 and 15 seconds; other refusals are final.
- **Sign-out:** the browser unsubscribes. The server also ties each subscription to its session, so ending the session deletes it.
- **iPhone and iPad:** Safari offers push only when the app is opened from the Home Screen, and `pushSupport` reports that case separately.

Clicking a notification focuses an open tab and posts it the URL, or opens a new window if there is none.

## Android app

[twa-manifest.json](../../apps/android/twa-manifest.json) is the file to edit. The Gradle project beside it is generated and committed. Some behaviour comes from that generated project and has no field in the manifest.

| Setting | Set in | Effect |
| --- | --- | --- |
| `enableNotifications` | `twa-manifest.json` | The shell declares `POST_NOTIFICATIONS` and enables a delegation service, so web push can appear under the app's name |
| `fallbackType: customtabs` | `twa-manifest.json` | Opens a Custom Tab if the TWA cannot run |
| `minSdkVersion` 24 | `twa-manifest.json` | Android 7.0 and later |
| `targetSdkVersion` 36 | Generated [app/build.gradle](../../apps/android/app/build.gradle) | Targets Android 16 |
| `autoVerify` intent filter | Generated [AndroidManifest.xml](../../apps/android/app/src/main/AndroidManifest.xml) | Claims `https` links for the configured host only; the host name comes from `app/build.gradle` |

### Generate and build

[generate.js](../../apps/android/generate.js) runs a pinned Bubblewrap version. It serves this checkout's `public/` locally, so icons come from the commit being built. It then pins the Gradle download checksum and adds the dark splash colour, which Bubblewrap does not support.

[build.sh](../../apps/android/build.sh) builds, signs and verifies the APK:

- **Production** builds the committed project and stops if a checked field differs from `twa-manifest.json`: package id, host, start URL, versions, names, colours, fallback, orientation, notifications or shortcut URLs. Icons, `minSdkVersion`, the splash fade and shortcut names are not compared; at most the script warns that the manifest file is newer than `build.gradle`, or that `apps/android` or `public/icons` has uncommitted changes. After any manifest or icon change, run `node apps/android/generate.js` and commit the result.
- **`--staging` and `--host`** regenerate a copy with a different package id and name, which `--package-id` and `--name` override. Production refuses those two options, and test builds refuse the production package id, so a test build cannot replace the real app.
- **Signing** uses the variables below or their matching flags. The script refuses keys or password files inside the repository.

| Variable | Value |
| --- | --- |
| `ANDROID_KEYSTORE` | Path of the keystore, required |
| `ANDROID_KEYSTORE_PASS_FILE` | File whose first line is the keystore password, required |
| `ANDROID_KEY_ALIAS` | Alias of the key, default `sudo-sapient` |
| `ANDROID_KEY_PASS_FILE` | File with the key's password, default the keystore password file |

[create-keystore.sh](../../apps/android/create-keystore.sh) creates the signing key once, from `--keystore`, `--pass-file` and an optional `--alias`. It refuses to replace an existing keystore or to use a path inside the repository, and prints the certificate fingerprint.

Every update must be signed with the same key and have a higher `appVersionCode`. If the key is lost, installed apps cannot be updated. See the [Android README](../../apps/android/README.md) for key creation, installation and troubleshooting.

## Asset links

Android hides the address bar only if the site vouches for the app. The server builds `/.well-known/assetlinks.json` from two variables:

- `ANDROID_PACKAGE_NAME`: one package per deployment, so staging needs its own value.
- `ANDROID_CERT_FINGERPRINTS`: comma-separated SHA-256 fingerprints, normalised to upper case without duplicates.

| Configuration | Result |
| --- | --- |
| Both set | JSON statement, `no-cache` |
| Either missing | 404; startup also warns if only one is set |
| Malformed value | Server refuses to start |

Every other `/.well-known` path is a JSON 404, never the app's HTML. `build.sh` prints the values to set. See [Configuration](../operations/configuration.md) and [Deployment and backups](../operations/deployment-and-backups.md).

## Phone navigation

### Layout

[responsive.css](../../src/styles/responsive.css) turns the sidebar into an off-screen drawer at 900px and below. At 640px and below it adds a bottom bar (Home, My Tasks, Projects, Inbox, More), makes the task drawer full screen and respects safe-area insets. Controls that need hover are always shown on touch screens.

### Back button

In a TWA the system Back button is the browser's Back. On devices without hover, [back.js](../../src/actions/back.js) makes it close the topmost layer (menu, window, task drawer, sidebar) before leaving the page. Desktop Back stays plain navigation.

Rules to keep when changing this code:

- **Add a history entry only in a tap, one per tap, and never while handling Back.** Chrome skips entries added without a tap.
- **Closing a layer another way**, such as with X, steps back over its entry so the next Back is not wasted.
- **Back keeps work.** Picked dates and fields being edited are saved, and text typed in windows or the composer returns when they reopen. Escape cancels instead.

### Links into an open app

A notification click or Android link changes only the URL hash. [session.js](../../src/actions/session.js) then opens the target in place, saving or keeping work in progress first. If the user is signing in or setting up, the link waits. A link that stays on the current page becomes a layer over it, so Back closes the task and returns there.

## README disagreement

The Android README says under "Choices" that a theme chosen in the app does not change the bars, but its "Known limits" and [theme.js](../../src/core/theme.js) agree that the page's `theme-color`, and so the status bar, follows it; only the navigation bar stays fixed.
