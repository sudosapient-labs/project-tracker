# Audit: UI/UX consistency

Lane 1 of the December 2026 audit. Scope: the web app (`src/`): every page and project tab, design
tokens, shared components and one-offs, empty, loading and error states, forms, navigation, desktop
and phone layouts, accessibility basics, dark mode. Base: `prod` at `f393696`.

Severity: **P0** loses data or locks people out; **P1** broken or confusing for normal use, or an
accessibility blocker; **P2** a visible inconsistency or duplicated rule that causes drift; **P3**
polish and hygiene.

How it was checked: the app ran locally on the demo seed (`pnpm db:seed`). Every route and project
tab was captured at 1440×900 and 390×844 (touch), in light and dark, 152 screenshots in all.
Phone interactions were driven with Playwright (Pixel-style context: menus, drawer, New task,
palette, Back), and layout and contrast were measured in the page. The code was read for every
finding (file:line below are at `f393696`). Counts come from scripted parsing of `src/**/*.js` and
`src/styles/**/*.css`.

What held up: no route scrolls sideways on a phone; Back closes layers in the right order; the
bottom nav never covers the end of a page; every colour token has a dark value; buttons on the
accent colour are ≥ 4.8:1; nearly every icon-only button has a name; `confirmDlg()` is the one
confirm dialog everywhere.

## Summary

| #   | Sev | Finding                                                                   | Fix                            |
| --- | --- | ------------------------------------------------------------------------- | ------------------------------ |
| 1   | P1  | Unknown links never show the 404 page                                     | #97                            |
| 2   | P1  | Workspace Activity is out of order (Earlier above This week)              | #98                            |
| 3   | P1  | Project Files and Activity tabs shrink to their content (1 narrow column) | #99                            |
| 4   | P1  | Phone: the bulk-action bar is under the bottom nav and off screen         | #104                           |
| 5   | P2  | Phone: list rows drop the due date (deliberate; decision)                 | later (decision)               |
| 6   | P1  | Compact task rows show two status circles                                 | #100                           |
| 7   | P1  | File uploads can't be reached with the keyboard                           | another thread                 |
| 8   | P1  | Keyboard focus in menus is invisible (1.09:1)                             | #101                           |
| 9   | P2  | Danger buttons and urgent icon fail contrast in dark (2.8:1)              | #102                           |
| 10  | P2  | Server error messages rendered without `esc()`                            | #103                           |
| 11  | P2  | Phone: tooltips stick after a tap; palette shows keyboard hints           | #106                           |
| 12  | P2  | Page left edge and width differ page to page (5 different edges)          | #105                           |
| 13  | P2  | Segments and tabs announce no selected state; broken tab roles            | another thread (#122)          |
| 14  | P2  | Settings/account field errors are silent to screen readers                | another thread                 |
| 15  | P2  | Due dates written two ways (List vs Table); List cells clip with room     | another thread (#124)          |
| 16  | P2  | Inbox and Notifications: two feeds, counts disagree                       | merged into one Inbox          |
| 17  | P2  | Toolbar controls built three ways; inert "Sort" on calendars              | another thread (#130)          |
| 18  | P2  | Wide tables squeezed on phones; generic tables borrow `.perm-t`           | another thread                 |
| 19  | P2  | Phone tap targets under 40px; checkboxes ~14px                            | another thread                 |
| 20  | P2  | Phone tab strips give no hint there is more                               | another thread                 |
| 21  | P2  | Project timeline's "Group: Project" label lies                            | another thread (#128)          |
| 22  | P2  | Empty states built three ways; field errors built three ways              | another thread                 |
| 23  | P2  | 812 inline `style=""` attributes; type scale bypassed 145 times           | later                          |
| 24  | P2  | Hard-coded palettes copy or contradict tokens; dark neutrals collide      | later                          |
| 25  | P2  | Phone: keyboard may cover the New task sheet (unverified on device)       | later                          |
| 26  | P3  | Smaller items (see list)                                                  | "1 projects": #112; rest later |

"later" means not scheduled in this round of PRs; they stay open here. "another thread" means a
separate audit thread took the item over; the number in brackets is that thread's pull request.
The other numbers are this thread's pull requests, merged by 2026-12-10 (#112 when it merges).

## P1

### 1. Unknown links never show the 404 page

`#doesnotexist` or `#project/zzz/board` leaves whatever page was showing (Home on first load) and
rewrites the URL; nothing says the link was wrong. A bad `#member/<id>` does show "Page not found",
so it depends on the route. Matters for links Android hands to the app.

- Evidence: `routeFromHash` returns `null` (`src/shell/render.js:74-89`); callers ignore it
  (`render.js:144-145`, `src/actions/session.js:188-191`). `page404` (`src/pages/errors.js:6`) is
  only reached for member, team and settings.
- Fix: an unknown hash routes to a `notfound` page rendered by `page404`.

### 2. Workspace Activity is out of order

The groups come out Today, Yesterday, Earlier, This week: Nov 10 sits above 4 days ago.

- Evidence: `src/pages/activity.js:9-23` groups as stored, never sorted. The project Activity tab
  sorts (`src/views/project-overview.js:63`). Group-by-day is written three times
  (`activity.js:22-23`, `project-overview.js:64-65`, `src/pages/notifications.js:15-16`).
- Fix: one `byDay(items)` helper that sorts newest first, used by all three.

### 3. Project Files and Activity tabs shrink to their content

Files measured 387px wide with one 339px grid column inside a 1188px area; Activity 493px instead
of its 780px limit. Overview only looks right because its content is wide.

- Evidence: `.pbody` is a flex column (`src/styles/motion.css:119-124`) and `.page` centres with
  `margin: 0 auto` (`src/styles/shell.css:359-370`): a centred flex item shrinks to fit.
- Fix: project tab pages take the full width up to their `max-width`.

### 4. Phone: the bulk-action bar is unusable

Tapping a row's square checkbox selects the task. The bar sits at `bottom: 24px`, `z-index: 40`,
under the bottom nav (`z-index: 45`), and is 470px wide (x = −40), so Status and Clear are off
screen. The person is left with a selection they can't act on or clear.

- Evidence: `src/styles/views/list.css:168-182`, `src/components/task-list.js:124-131`, bottom nav
  `src/styles/responsive.css:109-115`.
- Fix: at ≤ 640px the bar spans the screen above the bottom nav, scrolls sideways, labels hidden.

### 5. Phone: list rows drop the due date

My Tasks "Upcoming" lists tasks with no dates; Tasks and project lists show no date either.

- Evidence: `src/styles/responsive.css:178-182` hides `.c-meta` and `.c-lbl`, which hold the date.
  This is deliberate ("one plain line per task … the task opens with all of them") and asserted by
  `e2e/phone/01-phone.spec.js` ("list rows on a phone are one plain line"), so it moves from P1 to a
  decision.
- Decision for Sabari: keep one plain line, or show the due date small and right-aligned before the
  row's menu (it's what My Tasks is for).

### 6. Compact task rows show two status circles

Home "My tasks", project Overview "Coming up" and Favorites show a round complete checkbox and then
the status icon next to it, 2px out of line.

- Evidence: `src/components/task-list.js:149-153` (`miniRow`).
- Fix: one control per row: the status icon, as a button that completes or reopens the task.
- Not changed: the Table view's status icon in the title cell (`src/views/table.js:27`). The title
  column is sticky, so the icon keeps the status in view when the other columns scroll sideways.

### 7. File uploads can't be reached with the keyboard

Six upload controls are a `<label>` around `<input type="file" hidden>`; `hidden` removes the input
from the tab order and `makeFocusable` (`src/shell/render.js:213-215`) skips labels.

- Evidence: `src/overlays/drawer.js:109,111,131`, `src/overlays/modals.js:121`,
  `src/views/files.js:38,41`.
- Fix: hide the input visually (`.sr`) instead of `hidden`; ring on the label when it has focus.

### 8. Keyboard focus in menus is invisible

A focused menu item gets only `--surface-2`: 1.09:1 against the menu in light, 1.10:1 in dark. Every
popover, context menu, select menu and the palette.

- Evidence: `src/styles/overlays.css:502-507,851`.
- Fix: an inset accent ring on `:focus-visible` (hover unchanged).

## P2

### 9. Danger buttons fail contrast in dark mode

White on dark `--red`: 2.80:1, on every delete and sign-out confirmation and "Delete my account".
The urgent-priority icon does the same.

- Evidence: `src/styles/components.css:82-85`, `src/ui/helpers.js:57`.
- Fix: an `--on-red` token per theme, as `--on-accent` works.

### 10. Server error messages rendered without escaping

Sign-in, profile and password errors interpolate `err.message` raw; everywhere else uses `esc()`.
The messages are the server's own, so this is defence in depth.

- Evidence: `src/pages/auth.js:49` (`e.login`), `src/pages/settings.js:375,433-435`; set at
  `src/actions/session.js:418`, `src/actions/account.js:36`.
- Fix: `esc()` them.

### 11. Phone: hover-only UI on touch

Android keeps `:hover` after a tap, so tooltips show after a tap and mix with the `.ibtn-xs` touch
area into a black sliver under the first board card. The command palette shows "↑↓ navigate, ↵
select, Tab search mode" and an "Esc" key on touch, and its footer logo is cut off.

- Evidence: `src/styles/components.css:172-191` vs `150-158`; `src/overlays/palette.js:193,230`;
  the touch rule `src/styles/responsive.css:444-448` covers only `.khint` and menu `kbd`.
- Fix: tooltips on `(hover: hover)` only (focus-visible kept); hide palette key hints on touch.

### 12. Page left edge and width differ page to page

Title left edge: 290px (Home, Overview, Teams, Design system), 276px (Projects, Tasks, Members,
Favorites, System states), 460px (Activity, Notifications: inline `max-width: 820px`), 440px (Search,
inline 860px), 420px (Archive, inline 900px). The Inbox title is an inline 19px instead of the 23px
`.ph h1`.

- Evidence: `src/styles/shell.css:359-376`; `src/pages/activity.js:24`;
  `src/pages/notifications.js:17`; `src/pages/search.js:38`; `src/features/archive.js:37`;
  `src/pages/inbox.js:30`.
- Fix: one `.page.narrow` class for reading pages instead of three inline widths.

### 13. Segments and tabs announce no selected state

18 segmented controls and 8 tab strips show the selection by colour only; 3 expose it.
`role="tablist"` with plain buttons (`src/pages/my-tasks.js:44`, `src/pages/projects.js:75`);
`role="tab"` without `aria-selected` (`src/pages/home.js:66`, `src/pages/inbox.js:33`).

- Fix: `seg()` and `tabs()` helpers in `src/ui/helpers.js` that set `aria-pressed` /
  `aria-selected`; move the call sites onto them.

### 14. Settings and account field errors are silent to screen readers

`src/pages/settings.js` has 14 error spans; one (`:180`) has `aria-invalid`, `role=alert` and
`aria-describedby`. Focus doesn't move to the failing field in the password, email, delete-account,
2FA, API key, bot, invite and profile flows (the modal flows do). Errors are built three ways:
`ferr()` (`src/pages/auth.js:18`), a local `err()` (`settings.js:561`), ~20 by hand; five inputs
point `aria-describedby` at an id that exists only while there's an error.

- Fix: one field-error helper and focus-first-error after render.

### 15. Due dates written two ways; List cells clip with room to spare

List: "Wed 1:30 PM", "Today"; Table: "Dec 16, 1:30 PM", "Dec 10" for the same tasks; column "Due
date" vs "Due". In Tasks and My Tasks the 150px Due column clips "Jan 1, 2027, 5:00 PM" while the
Project column clips "Marketing Campai…" beside empty space.

- Evidence: `src/views/table.js:13,35` (`fmtDateTime`) vs `src/components/task-list.js:41-42`
  (`relDate`); `LCOLS` `task-list.js:23-30`.
- Fix: the table uses the list's due rendering; widen Due.

### 16. Inbox and Notifications are two feeds over the same data

The sidebar Inbox badge says 4 (leaves out updates), the Inbox "All" tab 6, Notifications 6. Inbox
filters unread with a switch, Notifications with a segment; different titles and mark-read icons.
On phones the bell opens Notifications and the Inbox tab opens Inbox.

- Evidence: `src/shell/layout.js:79-80,196,207`; `src/pages/inbox.js:22,30-31`;
  `src/pages/notifications.js:13,18-24`.
- Decision for Sabari: merge them, or say what each is for. Either way one unread count.
- Fixed: merged. Notifications is gone; the Inbox is the one feed, its badge, tabs and the bell
  count every unread notification (updates too), and `#notifications` links open the Inbox.

### 17. Toolbar controls built three ways

Task views use the toolbar's Filter/Sort/Group buttons (`src/shell/view-engine.js:188-191`).
Projects, Files, Activity and Timeline use native selects with the same pasted inline style
(`src/pages/projects.js:61,66`, `src/views/files.js:18,24`, `src/pages/activity.js:34`,
`src/views/timeline.js:16`). The view switcher sits in the header on My Tasks, at the toolbar's
right on Tasks and Projects, icon-only on Files, in the calendar header for Month/Week. Calendars
show a "Sort: Manual" button that does nothing (`src/views/calendar.js:117`,
`src/pages/project.js:100`). "New task" moves from page to page on phones.

### 18. Tables: squeezed on phones, and one table style borrowed for everything

Overview → Portfolio wraps names a letter at a time (`overflow-wrap: anywhere`,
`src/styles/views/projects-files.css:339-353`); Members is 880px in a 356px box; Settings →
Permissions cuts Admin. `.perm-t` (the permissions matrix, centred cells, `settings.css:148-157`) is
reused as the generic table and overridden inline 54 times in five pages. Home's "Project progress"
and Overview's "Portfolio" are the same table built twice (`src/pages/home.js:77`,
`src/pages/overview.js:32`).

### 19. Phone tap targets

Size-26 icon buttons (card "…", mark read, calendar prev/next, project header icons, every
`.pillbtn`), 31×24 segments, 30×18 switches and 15px checkboxes (hit area ~14px) get no larger
touch area; only `.ibtn-xs` does (`src/styles/components.css:150-158`). Round checkbox = complete
(My Tasks, Home), square = select (Tasks, project lists), with the status icon hidden on phones.

A blanket larger tap area doesn't work: tried and measured, it makes some taps land on the wrong
control. Pills in the task drawer sit in rows 6px apart and list-row buttons 8px apart, so enlarged
areas overlap. In the drawer, 9 points just below one pill hit the pill underneath. The fix is per
context (taller rows on phones, or the whole row as the target), so this stays open.

### 20. Phone tab strips give no hint there is more

Project tabs need 818px of 390; Inbox cuts "Updates"; Search cuts "Files"; Settings is 17
sections in a 2266px strip (`src/styles/components.css:445-454`, `src/styles/panels.css:114-118`).

### 21. The project timeline's group label lies

The workspace Timeline sets a grouping shared by all timelines; in a project, "project" is swapped
for "status" without changing the label (`src/views/timeline.js:33-36,188-191`).

### 22. Empty states and field errors built three ways

`empty()` (24 calls), 9 hand-built copies (`src/pages/errors.js:7,11,14`, `src/pages/inbox.js:39`,
`src/overlays/palette.js:228`), and ≥ 11 one-line "No …" texts of different size and padding
(`src/pages/settings.js:540,580,603`, `src/overlays/drawer.js:127`, `src/pages/favorites.js:17`).

### 23. Inline styles and the type scale

812 inline `style=""` attributes (454 distinct) in 36 files, ~100 legitimately dynamic. Font sizes
are hard-coded 145 times (11.5px and 13px aren't on the scale) and tokens used 3 times. `--s-*`
spacing tokens are used once; 380 hard-coded spacing values. Two templates carry their own
`<style>` block (`src/pages/inbox.js:28`, `src/shell/layout.js:192`). The uppercase section label is
defined four times (`.eyebrow`, `.mh`, `.sgroup-h`, `.pal-sec`). 27 hard-coded z-index values.

- Fix: utilities and component classes, migrated one area per PR.

### 24. Palettes copied or contradicting tokens; dark neutrals collide

Theme preview cards use colours that aren't the tokens (`src/pages/settings.js:200-201`); accent
colours are a second copy of `tokens.css` (`settings.js:211-216`); file-type colours repeat the
project colours (`src/ui/helpers.js:96-103`); `'#6B7280'` typed three times
(`src/actions/actions.js:1715,1798,2411`). Dark divider is one step off dark `--surface-2`, so
dividers vanish on hover backgrounds. The dark token block is duplicated word for word
(`src/styles/tokens.css:100-139` and `141-179`). White text on file-type and workspace-logo chips is
3.0–4.06:1 at 11px.

### 25. Phone: the keyboard may cover the New task sheet

No `interactive-widget` in the viewport tag and no `visualViewport` handling; Chrome on Android
leaves fixed sheets under the keyboard, so "Create task" and pickers opening downward would be
hidden (`index.html:5`, `src/styles/responsive.css:276-285`). Not verified on a device.

## P3

- Project Details shows the member stack "+1" and then "7"; the header shows 5 and "+2"
  (`src/views/project-overview.js:42`).
- Milestone diamonds are black, the project's colour or the accent depending on the view
  (`src/views/timeline.js:166`).
- Search has no page title, and its tabs show "0" before anything is typed (`src/pages/search.js:38-40`).
- "1 projects" on team cards (`src/pages/members.js:84`).
- Home's stat cards have icons and links, Overview's and a member's don't; built three times
  (`src/pages/home.js:52-56`, `src/pages/overview.js:25-29`, `src/pages/members.js:131-135`).
- Member status: dot badges on Members, plain "Invited" in Settings → Members
  (`src/pages/members.js:46,92`, `src/pages/settings.js:303`).
- A restricted project card offers "request access" next to "Manage access" for the Owner, with a
  blank description and "—" stats (`src/pages/projects.js:18-20`).
- Hovering a project card's "…" covers its status badge (`src/styles/views/projects-files.css:69-78`).
- Avatar and workspace colour pickers: swatches named "Color" or a hex code, selection shown only by
  a ring (`src/pages/settings.js:179,374`); three other pickers do it right.
- Login toasts ("Signed in as…" and the 8 s time-zone toast) cover Home's Recent activity header;
  on phones toasts sit over the open sidebar (`src/styles/overlays.css:897`).
- Phone: settings switches drop onto their own line (`src/styles/responsive.css:373-375`); search
  fields are 26px tall with 16px text; every calendar day has a "+"; the login screen shows the logo
  twice.
- Dead CSS: `.kcard.ghost` (`board.css:100`), `.glyph-g/m/a` (`auth.css:75-77`), `.side-search`
  (`shell.css:257`); unused `--fs-lg`, `--h-xs`.

## PR #61 (keep typed values when clicking empty space)

Superseded; closed with a comment. It targets the stale `dev` branch and builds on #60, which is on
`prod`. Replayed on `prod` (desktop and phone): text typed into New task's title, description and
subtask stays through a click on the window's empty header followed by a Status or Priority chip,
and through an IME composition. The only case #61 adds is a field whose value changes without an
`input` event (its test sets `el.value` from script), which no browser input path produces. It also
runs `syncModal` on every `pointerdown`, `mousedown` and `focusout` in a window, and puts `data-hold`
on fields whose state is already written on every keystroke.

## For other threads

- Sign-in isn't Clerk (lane 3).
- CI: the e2e job's `playwright install --with-deps chromium` sometimes fails on the
  `ubuntu-latest` runner (Ubuntu 26.04): `Unable to locate package fonts-unifont`, `xfonts-cyrillic`
  and others (`.github/workflows/ci.yml:68`). Seen on #84 (a docs-only PR); a re-run on another
  runner passes (lane 4).
- CI: `packages/slack-bot/test/alerts.test.js` ("post each new task and its changes … once")
  sometimes sees 3 posts where it expects 2 (line 65). It failed once on #84 (docs only) and passed 5
  of 5 times locally on the same prod commit, so it looks timing-dependent (Slack bot / lane 4).
- Exports nothing imports: `ROUTE_ICONS` (`src/shell/render.js:38`), `zonedMs`, `toDate`, and about
  60 exports used only in their own file (lane 4).
