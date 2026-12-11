# Findings: PostHog and a live walk-through, 2026-12-11

Sources: PostHog project **sudo-tracker** (all data since it went live on 2026-12-09: 7 recorded
sessions, about 5 minutes of active use, desktop Chrome and Firefox only), and a scripted walk of
the live site at `a87ad16` (prod) on a 1280px desktop and a Pixel 7: every page, and all 15
projects in each of their 7 views, watching for errors and for anything wider than the screen.

Severity as in [FINDINGS-2026-12-11.md](FINDINGS-2026-12-11.md): **P1** fix this week · **P2** fix
soon · **P3** tidy-up.

## Fixed in this PR

| ID   | Sev | Finding                                                                                                                                                                                                                             | Fix                                                                                       |
| ---- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| PH-1 | P1  | Opening a notification whose task and project are gone (deleted, or no longer shared) replaced the Inbox with "Something went wrong." (`TypeError: Cannot read properties of null (reading 'id')`). Seen in a replay on 2026-12-11. | `src/pages/inbox.js`: the preview leaves out "Open project" when there's no project.      |
| PH-2 | P1  | Errors like PH-1 never reached PostHog's Error tracking: the page renderer catches them and draws its error state, so nothing is left uncaught. It was found only in a replay's console.                                            | `src/shell/layout.js` reports what it catches (`reportError` in `src/core/analytics.js`). |
| PH-3 | P2  | Moving between pages wasn't recorded as a page view: the router changes only the hash, with `pushState`, which neither PostHog nor `hashchange` sees. 13 page views for 7 sessions.                                                 | `src/shell/render.js` calls `pageView()` after each route change.                         |
| PH-4 | P2  | Clicking a calendar day did nothing; only its small **+**, shown on hover, added a task. PostHog logged dead clicks on a day's empty space and on its date number.                                                                  | A click on a day's empty space (month and week views) starts a task due that day.         |
| PH-5 | P2  | On a 1280px screen with the sidebar open, the Tasks page rows were 32px wider than the page: it scrolled sideways and each row's **More** button was cut off.                                                                       | The Project column's minimum is 120px, not 160px; it still grows into spare room.         |

Each has a test in `e2e/20-ui-posthog-findings.spec.js` (PH-1 to PH-4 behaviour) or
`test/core/analytics.test.js`.

## Not fixed

| ID   | Sev | Finding                                                                                                                                                |
| ---- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PH-6 | P3  | Three dead clicks on a sidebar section heading (such as "Projects") from My Tasks. One person, once; watch for more before changing anything.          |
| PH-7 | P3  | One dead click on an empty board column. Same: too little data to act on.                                                                              |
| PH-8 | —   | Too little use to judge phones, speed or where people give up. No phone sessions yet. Look again once the team has used the tracker for a week or two. |

## What was clean

- No errors on any page, desktop or phone, other than PH-1.
- Nothing wider than a Pixel 7's screen in any of the 105 project views or the workspace pages.
- No rage clicks.
