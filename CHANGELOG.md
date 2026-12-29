# Changelog

All notable changes to this project are documented here. From 0.2.0 on this file is written by
[release-please](https://github.com/googleapis/release-please) from Conventional Commit messages
when the release PR is merged (see [CI and releases](docs/ci-and-releases.md)), so don't edit those
entries by hand. Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0](https://github.com/sudosapient-labs/project-tracker/compare/v0.4.1...v0.5.0) (2026-12-29)


### Features

* **auth:** end app sessions when Clerk ends them ([#96](https://github.com/sudosapient-labs/project-tracker/issues/96)) ([84589e6](https://github.com/sudosapient-labs/project-tracker/commit/84589e653ae516c3c9fad505f50d08b49893ecb3))
* **auth:** let Clerk own credentials when it's configured ([#126](https://github.com/sudosapient-labs/project-tracker/issues/126)) ([cc7e562](https://github.com/sudosapient-labs/project-tracker/commit/cc7e5623daf9b11f7332307028ac4ff280c5bd45))
* **auth:** open an app session from a Clerk session token ([#89](https://github.com/sudosapient-labs/project-tracker/issues/89)) ([5e781f4](https://github.com/sudosapient-labs/project-tracker/commit/5e781f4e58d875cfacc57d2b4dc4892634808c95))
* **auth:** sign in and up with Clerk in the app when the server has it on ([#125](https://github.com/sudosapient-labs/project-tracker/issues/125)) ([49016f0](https://github.com/sudosapient-labs/project-tracker/commit/49016f0d6e5590b46583da10e1daacc2ff388970))
* **bots:** add a workspace bot in one step, no project checklist ([ae026b8](https://github.com/sudosapient-labs/project-tracker/commit/ae026b88f77272db98f713ff1dc9ba54da2b363e))
* **bots:** add a workspace bot in one step, no project checklist ([a048c43](https://github.com/sudosapient-labs/project-tracker/commit/a048c43fcf2932de00bebe1cd9e313fcfba6016e))
* bring PostHog analytics from dev to prod ([f393696](https://github.com/sudosapient-labs/project-tracker/commit/f39369623e5443af1919a6a234ed0817ebd08afb))
* link a project to a Slack channel from the app, API, MCP and CLI ([#140](https://github.com/sudosapient-labs/project-tracker/issues/140)) ([9156fab](https://github.com/sudosapient-labs/project-tracker/commit/9156fabd2c9bf3e2267dc38743f63ac739d6645a))
* **mcp:** icon, colour and milestones for projects and teams ([#116](https://github.com/sudosapient-labs/project-tracker/issues/116)) ([b3bb946](https://github.com/sudosapient-labs/project-tracker/commit/b3bb946ec68a55d185a1fd5e9d726e09b53c2690))
* PostHog analytics on the live site ([#74](https://github.com/sudosapient-labs/project-tracker/issues/74)) ([a2992d9](https://github.com/sudosapient-labs/project-tracker/commit/a2992d992bbf00fc728bad84c877869249b0bb6c))
* project templates in the API, MCP and CLI ([#119](https://github.com/sudosapient-labs/project-tracker/issues/119)) ([860334e](https://github.com/sudosapient-labs/project-tracker/commit/860334e163d0b4824b28092facf5440ec76c8de9))
* **slack-bot:** full API/MCP parity, run as the person asking ([#160](https://github.com/sudosapient-labs/project-tracker/issues/160)) ([b0c2187](https://github.com/sudosapient-labs/project-tracker/commit/b0c2187135f57c9d265d0d03ab5561b2d1bee09c))
* subtask notes through the API, MCP and CLI ([#110](https://github.com/sudosapient-labs/project-tracker/issues/110)) ([f18414e](https://github.com/sudosapient-labs/project-tracker/commit/f18414eaab450223c7d341b65e7147af84954283))
* **web:** Sudo Tracker in the Sudo Sapient brand (restyle, rename, Clerk sign-in) ([#163](https://github.com/sudosapient-labs/project-tracker/issues/163)) ([b693c23](https://github.com/sudosapient-labs/project-tracker/commit/b693c232fae86e31ca44655d8040ccae444a8322))


### Bug Fixes

* a new project's key is made one way, the app's, in the app and the API ([#131](https://github.com/sudosapient-labs/project-tracker/issues/131)) ([eda43dd](https://github.com/sudosapient-labs/project-tracker/commit/eda43ddc3e99166a1e2d7102004e95e3580a7333))
* a start after the due moves to the due from every writer, not only the app ([#109](https://github.com/sudosapient-labs/project-tracker/issues/109)) ([29ec21b](https://github.com/sudosapient-labs/project-tracker/commit/29ec21bdd1edb0d0db3da2abdb80b9a977992bda))
* **analytics:** keep the one-time tokens in links out of PostHog ([#183](https://github.com/sudosapient-labs/project-tracker/issues/183)) ([2ecbf4f](https://github.com/sudosapient-labs/project-tracker/commit/2ecbf4fe49c5f144d24217daeb2a099862076515))
* **api:** look up members once per request ([#92](https://github.com/sudosapient-labs/project-tracker/issues/92)) ([6187621](https://github.com/sudosapient-labs/project-tracker/commit/61876210b972a7bb00eaa4db43af0c8a5382cb3e))
* **auth:** ask for the app's two-factor code when an account first moves to Clerk ([#152](https://github.com/sudosapient-labs/project-tracker/issues/152)) ([88e0dce](https://github.com/sudosapient-labs/project-tracker/commit/88e0dce24a959c8bd0bb8754bc07266684a4e865))
* **auth:** count wrong codes for turning two-factor off in the account's limit ([#200](https://github.com/sudosapient-labs/project-tracker/issues/200)) ([75092e3](https://github.com/sudosapient-labs/project-tracker/commit/75092e33fcffc213d0bc9b2f05e9371a6b0f75a2))
* **auth:** let Clerk sign-ups through the CSP and keep join links across Google sign-in ([#150](https://github.com/sudosapient-labs/project-tracker/issues/150)) ([96ae11b](https://github.com/sudosapient-labs/project-tracker/commit/96ae11b8bc0f78bb20d7340a596cf17145c7b939))
* **auth:** require the Clerk webhook signing secret with Clerk on in production ([#157](https://github.com/sudosapient-labs/project-tracker/issues/157)) ([861577d](https://github.com/sudosapient-labs/project-tracker/commit/861577da760232237204277fc92ebdedcda00831))
* **auth:** sign out password sessions when the server starts with Clerk on ([#159](https://github.com/sudosapient-labs/project-tracker/issues/159)) ([ff84bfd](https://github.com/sudosapient-labs/project-tracker/commit/ff84bfd878f81ab6104aee6afb7a457ff44ef104))
* **bots:** keep Acts for people as chosen; only installs spend the key budget ([f318aa3](https://github.com/sudosapient-labs/project-tracker/commit/f318aa3f387c74799368193e175b1a495ab4708a))
* **dates:** spell each time zone one way ([#90](https://github.com/sudosapient-labs/project-tracker/issues/90)) ([86a40a0](https://github.com/sudosapient-labs/project-tracker/commit/86a40a051478125f456d543de1ebea87603bb87a))
* **deps:** update hono, @hono/node-server, dompurify, cross-spawn and ws ([#85](https://github.com/sudosapient-labs/project-tracker/issues/85)) ([5c458ab](https://github.com/sudosapient-labs/project-tracker/commit/5c458ab3506d211902e867e3a93d5e64ae5c18d8))
* **keys:** a bot's key stops working when its admin leaves or is demoted ([#117](https://github.com/sudosapient-labs/project-tracker/issues/117)) ([ca657b7](https://github.com/sudosapient-labs/project-tracker/commit/ca657b7590ea347fc92ee373ee90bce44e0f467f))
* labels from the catalogue only (API, MCP, CLI) ([#118](https://github.com/sudosapient-labs/project-tracker/issues/118)) ([32f7578](https://github.com/sudosapient-labs/project-tracker/commit/32f7578792d4d77c094176fe057583e2a0515359))
* **mentions:** the longest name after an @ wins ([#190](https://github.com/sudosapient-labs/project-tracker/issues/190)) ([b925bfc](https://github.com/sudosapient-labs/project-tracker/commit/b925bfcd8b76e4645a278dd6cc1ab8330f7c883e))
* **notifications:** hide notifications about projects the reader can no longer see ([#123](https://github.com/sudosapient-labs/project-tracker/issues/123)) ([92ddab0](https://github.com/sudosapient-labs/project-tracker/commit/92ddab0308f6dd897e801e9c190ebf72bd9115ec))
* one rule for Duplicate project in the app and the API ([#88](https://github.com/sudosapient-labs/project-tracker/issues/88)) ([61db3bc](https://github.com/sudosapient-labs/project-tracker/commit/61db3bc639b604e4a288c005898884baca733738))
* **repeat:** Monthly is the same day next month, and subtask dues move on ([#191](https://github.com/sudosapient-labs/project-tracker/issues/191)) ([2033915](https://github.com/sudosapient-labs/project-tracker/commit/203391557a8d1ba842bd127e7eff7366a1c490af))
* **search:** find non-ASCII capitals, and search a description's text ([#189](https://github.com/sudosapient-labs/project-tracker/issues/189)) ([4b55539](https://github.com/sudosapient-labs/project-tracker/commit/4b55539cda3e74dcf45e951a7efdb1feef9c1898))
* **server:** correct export access, date handling and input errors ([#192](https://github.com/sudosapient-labs/project-tracker/issues/192)) ([682cfb3](https://github.com/sudosapient-labs/project-tracker/commit/682cfb3b5419df441d879a84dc822519f4451b4a))
* **slack-bot:** honour share-dialog levels for the person asking ([#93](https://github.com/sudosapient-labs/project-tracker/issues/93)) ([0761b0a](https://github.com/sudosapient-labs/project-tracker/commit/0761b0a2e3f5be3dc1c4cc17c92e5fde32ea3f16))
* **sync:** a create sent again after a lost answer no longer undoes others' edits ([#155](https://github.com/sudosapient-labs/project-tracker/issues/155)) ([a87ad16](https://github.com/sudosapient-labs/project-tracker/commit/a87ad164a409df6985470ef08a148a52e5f2070f))
* **sync:** a refused project delete leaves the project's tasks and files in place ([#154](https://github.com/sudosapient-labs/project-tracker/issues/154)) ([23fb700](https://github.com/sudosapient-labs/project-tracker/commit/23fb7008aa8fb8a5c24a97e4bf3ed606ceb02b38))
* **sync:** count each person's reaction once per emoji ([#129](https://github.com/sudosapient-labs/project-tracker/issues/129)) ([dcedc4d](https://github.com/sudosapient-labs/project-tracker/commit/dcedc4d925bf71829dd70aabc96a4aec55c2ba6c))
* **sync:** count tags after a CDATA opening when limiting how deeply descriptions nest ([#177](https://github.com/sudosapient-labs/project-tracker/issues/177)) ([4e14db0](https://github.com/sudosapient-labs/project-tracker/commit/4e14db02713cad0c53bb98cec78e2e08f9f046e2))
* **sync:** never give a departed member's id to a newcomer ([#81](https://github.com/sudosapient-labs/project-tracker/issues/81)) ([e76dd2b](https://github.com/sudosapient-labs/project-tracker/commit/e76dd2bc2659e9ad1563d9ef37c2ff4d2c2f519b))
* **sync:** refuse inherited names like toString as unknown collections ([#127](https://github.com/sudosapient-labs/project-tracker/issues/127)) ([1d3e61b](https://github.com/sudosapient-labs/project-tracker/commit/1d3e61b3ae233238b46f901517dc87b131df2d69))
* **sync:** say why a description was refused even when checking it stalled ([#82](https://github.com/sudosapient-labs/project-tracker/issues/82)) ([9159269](https://github.com/sudosapient-labs/project-tracker/commit/9159269808ebdd664acc98d5ab4c80a356f6554d))
* **web:** a project's timeline says it groups by Status when it does ([#128](https://github.com/sudosapient-labs/project-tracker/issues/128)) ([f4facbb](https://github.com/sudosapient-labs/project-tracker/commit/f4facbb9a999edda498733182a95a96f38533845))
* **web:** bulk edits and column actions leave hidden tasks alone ([#185](https://github.com/sudosapient-labs/project-tracker/issues/185)) ([692d4f8](https://github.com/sudosapient-labs/project-tracker/commit/692d4f86a60929351eb3d5b3a044cde49a26b22d))
* **web:** correct presence, menus, mentions and settings details ([#198](https://github.com/sudosapient-labs/project-tracker/issues/198)) ([a167744](https://github.com/sudosapient-labs/project-tracker/commit/a16774417d3172cbeef2ccfa9d305f1113071e73))
* **web:** drop redundant unit tests and fix the flaky ones ([#181](https://github.com/sudosapient-labs/project-tracker/issues/181)) ([e547188](https://github.com/sudosapient-labs/project-tracker/commit/e547188ed2894b25962ba96978b01f7288302ffb))
* **web:** drop the inert calendar Sort button and give toolbar selects one class ([#130](https://github.com/sudosapient-labs/project-tracker/issues/130)) ([acb1840](https://github.com/sudosapient-labs/project-tracker/commit/acb184082045ec089a2ada407edc38d0e90afd3f))
* **web:** empty lists say so one way ([#141](https://github.com/sudosapient-labs/project-tracker/issues/141)) ([d9a0292](https://github.com/sudosapient-labs/project-tracker/commit/d9a02923e70f6541b82774d7c2a296ab69e50d2d))
* **web:** escape server error messages on sign-in and in Settings ([#103](https://github.com/sudosapient-labs/project-tracker/issues/103)) ([e9343d9](https://github.com/sudosapient-labs/project-tracker/commit/e9343d900ba31da5897468d0786c34983784136f))
* **web:** field errors are announced, linked to their field and focused ([#136](https://github.com/sudosapient-labs/project-tracker/issues/136)) ([fc686c3](https://github.com/sudosapient-labs/project-tracker/commit/fc686c392236f72666ceb2f75fb282a76f784f30))
* **web:** fixes from PostHog replays and a live walk-through ([b93620c](https://github.com/sudosapient-labs/project-tracker/commit/b93620c43fd4d6913be8ce5e742e79c6e16908a3))
* **web:** give compact task rows one status control ([#100](https://github.com/sudosapient-labs/project-tracker/issues/100)) ([1334e22](https://github.com/sudosapient-labs/project-tracker/commit/1334e22ce1b499dafd2dda3c917b9fd2dc20247a))
* **web:** give data tables their own class and let them scroll on phones ([#139](https://github.com/sudosapient-labs/project-tracker/issues/139)) ([14b20bb](https://github.com/sudosapient-labs/project-tracker/commit/14b20bb13a5c972efa5d89a23a6b27bc9f86436e))
* **web:** give people picked in the share dialog the level that was chosen ([#184](https://github.com/sudosapient-labs/project-tracker/issues/184)) ([d1f0614](https://github.com/sudosapient-labs/project-tracker/commit/d1f061498ea3fc267b12f5050ba9924f24b6bc60))
* **web:** give the reading pages one column width ([#105](https://github.com/sudosapient-labs/project-tracker/issues/105)) ([8102b1f](https://github.com/sudosapient-labs/project-tracker/commit/8102b1f2b9f9f223109ac6a0f23b889c2f5b5d71))
* **web:** Inbox no longer breaks on a notification with no project; report caught errors and every page view to PostHog; click a calendar day to add a task; Tasks rows fit 1280px ([267a88f](https://github.com/sudosapient-labs/project-tracker/commit/267a88f534482441dabd15752c8e6fdd819f9ced))
* **web:** Inbox preview without a project for an open task; report each caught error once ([c59b0b1](https://github.com/sudosapient-labs/project-tracker/commit/c59b0b19fecbe40b53e4f406b0bab2c916452678))
* **web:** keep a click when a live update was waiting ([#201](https://github.com/sudosapient-labs/project-tracker/issues/201)) ([d69a9b8](https://github.com/sudosapient-labs/project-tracker/commit/d69a9b8fb6521d88425f9a186dfc96d7226e4636))
* **web:** keep offline settings and stop false success messages ([#186](https://github.com/sudosapient-labs/project-tracker/issues/186)) ([4263501](https://github.com/sudosapient-labs/project-tracker/commit/4263501fa21dea3ee70ecff6b92f72e86cd1dd17))
* **web:** keep the bar for selected tasks usable on a phone ([#104](https://github.com/sudosapient-labs/project-tracker/issues/104)) ([ca47ee9](https://github.com/sudosapient-labs/project-tracker/commit/ca47ee96096d443a2613ff732aa1ae4d016be399))
* **web:** larger tap areas for small controls on touch screens, fitted to each place ([#149](https://github.com/sudosapient-labs/project-tracker/issues/149)) ([79894f1](https://github.com/sudosapient-labs/project-tracker/commit/79894f1d6a1f29060053b4c1a1ed674fd44f0a1a))
* **web:** leave hover-only hints off touch screens ([#106](https://github.com/sudosapient-labs/project-tracker/issues/106)) ([d19c020](https://github.com/sudosapient-labs/project-tracker/commit/d19c02038daac66681b1505180b1cdd899e1691c))
* **web:** let project tabs use the full width ([#99](https://github.com/sudosapient-labs/project-tracker/issues/99)) ([36cc393](https://github.com/sudosapient-labs/project-tracker/commit/36cc393874c44ebc306be730ad4df348e19c22b6))
* **web:** list the workspace activity feed newest first ([#98](https://github.com/sudosapient-labs/project-tracker/issues/98)) ([ab01c81](https://github.com/sudosapient-labs/project-tracker/commit/ab01c810eda6c955103459274116adbe2dbdc055))
* **web:** make danger buttons readable in dark mode ([#102](https://github.com/sudosapient-labs/project-tracker/issues/102)) ([3bd4028](https://github.com/sudosapient-labs/project-tracker/commit/3bd40281b53247186efe37fde405264261dcde80))
* **web:** one due-date group per task, and lists and calendars that add up ([#187](https://github.com/sudosapient-labs/project-tracker/issues/187)) ([6d87e6e](https://github.com/sudosapient-labs/project-tracker/commit/6d87e6e1e59fc97df20daa88456502098dd8ab6c))
* **web:** one Inbox instead of Inbox and Notifications ([#151](https://github.com/sudosapient-labs/project-tracker/issues/151)) ([b2173ad](https://github.com/sudosapient-labs/project-tracker/commit/b2173adce43ebb83175dc13e8f2265e3b6968d77))
* **web:** reach file uploads with the keyboard ([#120](https://github.com/sudosapient-labs/project-tracker/issues/120)) ([c77ab19](https://github.com/sudosapient-labs/project-tracker/commit/c77ab199ebc5287c845fd830d99a4789f09052c4))
* **web:** readable toast icons, file badges and colour ticks in both themes ([#188](https://github.com/sudosapient-labs/project-tracker/issues/188)) ([c35d5b2](https://github.com/sudosapient-labs/project-tracker/commit/c35d5b26426cfbc3712dfa12e17348c5219c6797))
* **web:** say 1 member, not 1 members ([#112](https://github.com/sudosapient-labs/project-tracker/issues/112)) ([1c3a420](https://github.com/sudosapient-labs/project-tracker/commit/1c3a4204d83c212823bb6747a69ed2c526b22a06))
* **web:** segments and tabs announce which option is chosen ([#122](https://github.com/sudosapient-labs/project-tracker/issues/122)) ([223e448](https://github.com/sudosapient-labs/project-tracker/commit/223e44854749fad036a081b7cd3b4ed29624199f))
* **web:** show a due the same way in the List and the Table ([#124](https://github.com/sudosapient-labs/project-tracker/issues/124)) ([57612da](https://github.com/sudosapient-labs/project-tracker/commit/57612da1bb42c02f37bd332993c77dce296b5274))
* **web:** show a focus ring on the menu item with keyboard focus ([#101](https://github.com/sudosapient-labs/project-tracker/issues/101)) ([37594d7](https://github.com/sudosapient-labs/project-tracker/commit/37594d75799d12c80ec2af031892ea5145d72009))
* **web:** show a task's due date in phone lists ([#144](https://github.com/sudosapient-labs/project-tracker/issues/144)) ([007785c](https://github.com/sudosapient-labs/project-tracker/commit/007785c4f8bab191263a205c592cf1e3de2ff0a2))
* **web:** show Page not found for links to no page ([#97](https://github.com/sudosapient-labs/project-tracker/issues/97)) ([d5d1d26](https://github.com/sudosapient-labs/project-tracker/commit/d5d1d268e308a5f819224f4fce291fc0de2624a2))
* **web:** show which side of a phone tab strip has more to scroll to ([#145](https://github.com/sudosapient-labs/project-tracker/issues/145)) ([b4cf7f1](https://github.com/sudosapient-labs/project-tracker/commit/b4cf7f1be48a2bd7a3574756cd7b8f7b1017689b))


### Performance Improvements

* **api:** list endpoints work per page, not per table ([#121](https://github.com/sudosapient-labs/project-tracker/issues/121)) ([a265af5](https://github.com/sudosapient-labs/project-tracker/commit/a265af56caf8020728ffb1c9fbfa4da06a185be7))
* **server:** create and delete tasks without scanning every task [10WH (10x Win Hunt)] ([#174](https://github.com/sudosapient-labs/project-tracker/issues/174)) ([724e1a2](https://github.com/sudosapient-labs/project-tracker/commit/724e1a2bf0d13f06f0df673c1ba3f8c505152cfc))
* **sync:** index hot lookups and delete a project's tasks in one pass ([#83](https://github.com/sudosapient-labs/project-tracker/issues/83)) ([416a259](https://github.com/sudosapient-labs/project-tracker/commit/416a259ad008d474348488f246534e5009eb8626))
* **web:** draw long lists as they're scrolled to [10WH (10x Win Hunt)] ([#175](https://github.com/sudosapient-labs/project-tracker/issues/175)) ([b81900f](https://github.com/sudosapient-labs/project-tracker/commit/b81900f3a8c8f26a456cbf8d1f2659b4e2a0ea9c))

## [0.4.1](https://github.com/sudosapient-labs/project-tracker/compare/v0.4.0...v0.4.1) (2026-12-06)


### Bug Fixes

* one-line task rows on phones, and say when a new task has no project ([#71](https://github.com/sudosapient-labs/project-tracker/issues/71)) ([db09c2b](https://github.com/sudosapient-labs/project-tracker/commit/db09c2bb0e5215aa92660176416b9e584a3d9a72))

## [0.4.0](https://github.com/sudosapient-labs/project-tracker/compare/v0.3.2...v0.4.0) (2026-12-03)


### Features

* **android:** add the Android app, a Trusted Web Activity with build and signing scripts ([#49](https://github.com/sudosapient-labs/project-tracker/issues/49)) ([94b1121](https://github.com/sudosapient-labs/project-tracker/commit/94b1121e072da4a5f40aa7327c486ce88ed42b7f))
* **board:** show assignee first name beside avatar on cards ([#68](https://github.com/sudosapient-labs/project-tracker/issues/68)) ([f953089](https://github.com/sudosapient-labs/project-tracker/commit/f953089c03f594649170ed05a173c47a8b0be6dd))
* serve Android assetlinks.json from config and stop /.well-known falling back to the app ([#47](https://github.com/sudosapient-labs/project-tracker/issues/47)) ([6236f79](https://github.com/sudosapient-labs/project-tracker/commit/6236f79f68095b69ad6442da423ac7ac42402560))
* **web:** work on phones and in the Android app: Back closes what's open, links open the task, phone layout ([#50](https://github.com/sudosapient-labs/project-tracker/issues/50)) ([5be3275](https://github.com/sudosapient-labs/project-tracker/commit/5be3275d22fe84e7199c27e35cdf623a85321ef0))


### Bug Fixes

* address CodeRabbit review findings from [#51](https://github.com/sudosapient-labs/project-tracker/issues/51) ([#53](https://github.com/sudosapient-labs/project-tracker/issues/53)) ([a7f2175](https://github.com/sudosapient-labs/project-tracker/commit/a7f2175ddaebb6285620e852a7434cbcaa29f7ae))
* **board:** show the assignee as a pill that fits inside the card ([#70](https://github.com/sudosapient-labs/project-tracker/issues/70)) ([08843d1](https://github.com/sudosapient-labs/project-tracker/commit/08843d183c44258dc6ceff4b4943d0a0a0b758f4))
* fit the Overview portfolio table in its panel ([5584390](https://github.com/sudosapient-labs/project-tracker/commit/55843908ca7b954448d9d8b904770a8d125fa12a))
* fit the Overview portfolio table in its panel ([a6ed189](https://github.com/sudosapient-labs/project-tracker/commit/a6ed189903fa6438d75660b019b9d85fc771636e))
* keep typed form data when leaving a window, and name empty fields ([#54](https://github.com/sudosapient-labs/project-tracker/issues/54)) ([d4d5e53](https://github.com/sudosapient-labs/project-tracker/commit/d4d5e538e9b858eedca94ba9b86a7cdbafa44126))
* keep typed subtasks through chip re-renders, and name empty fields ([#57](https://github.com/sudosapient-labs/project-tracker/issues/57)) ([74b5564](https://github.com/sudosapient-labs/project-tracker/commit/74b5564cb96a806f7a0eec5cdf421f4b55681000))
* keep typed values when clicking outside a window ([#58](https://github.com/sudosapient-labs/project-tracker/issues/58)) ([ae628cc](https://github.com/sudosapient-labs/project-tracker/commit/ae628cc2e87eba70b20c9614c9c81b417cfc49ba))
* leave windows open when clicking outside so typed values stay ([#60](https://github.com/sudosapient-labs/project-tracker/issues/60)) ([4a0c096](https://github.com/sudosapient-labs/project-tracker/commit/4a0c096b2f1ff11f2483d913b6aa147af69c0852))
* let the portfolio's name column take the spare width, and cap lead names ([1c6cafe](https://github.com/sudosapient-labs/project-tracker/commit/1c6cafe666202596100c0f860b672a74f90077b1))
* narrow-screen and Home fixes ([010c41d](https://github.com/sudosapient-labs/project-tracker/commit/010c41d5258e6c3483123feb37d2af7a3eeff337))
* narrow-screen and Home fixes without changing the design ([04f7f70](https://github.com/sudosapient-labs/project-tracker/commit/04f7f703f9710e0a3a09bb04d9195606366f7726))
* show whether this device gets push, turn it on with one tap, and finish every notification headline ([#48](https://github.com/sudosapient-labs/project-tracker/issues/48)) ([3ed67e2](https://github.com/sudosapient-labs/project-tracker/commit/3ed67e290766da2d99572c7e79d5ad48026b8e19))

## [0.3.2](https://github.com/sudosapient-labs/project-tracker/compare/v0.3.1...v0.3.2) (2026-11-10)


### Features

* **slack-bot:** answer lists and project status with cards: Slack's native tables and charts ([#40](https://github.com/sudosapient-labs/project-tracker/issues/40)) ([650498e](https://github.com/sudosapient-labs/project-tracker/commit/650498e172da2e6c9a2951e6b032a738ea361405))


### Bug Fixes

* let the Slack bot, MCP and CLI set and show due times, on the person's clock ([#42](https://github.com/sudosapient-labs/project-tracker/issues/42)) ([f85a471](https://github.com/sudosapient-labs/project-tracker/commit/f85a471049a1d8a6ac6d2733d6db28e0ebb1598f))
* show and enter every time on each person's own clock ([#44](https://github.com/sudosapient-labs/project-tracker/issues/44)) ([fc130f8](https://github.com/sudosapient-labs/project-tracker/commit/fc130f8b6cda0070b490421d175e128858867d1a))
* stop lost edits, lost confirmations and wrong access found in the state machine audit ([#43](https://github.com/sudosapient-labs/project-tracker/issues/43)) ([4c198c5](https://github.com/sudosapient-labs/project-tracker/commit/4c198c5b5585501418dfad1fea7626d44c28fc34))
* store and read due times one way everywhere, in the reader's time zone ([#41](https://github.com/sudosapient-labs/project-tracker/issues/41)) ([f0f168c](https://github.com/sudosapient-labs/project-tracker/commit/f0f168c7908e526a7a00427da003380a5f916262))


### Miscellaneous Chores

* **release:** record 0.3.1 and make the next release 0.3.2 ([#46](https://github.com/sudosapient-labs/project-tracker/issues/46)) ([bf84390](https://github.com/sudosapient-labs/project-tracker/commit/bf8439063d0f97e44009c3b17ae0f77b03d4308f))

## [0.3.1](https://github.com/sudosapient-labs/project-tracker/compare/v0.3.0...v0.3.1) (2026-11-09)


### Features

* bring the Slack bot and the staging environment from dev to prod ([f8f4787](https://github.com/sudosapient-labs/project-tracker/commit/f8f47879aab157ffbf57a4ff130e83ef222c3a00))


### Bug Fixes

* keep Railway settings on the services so the Slack bot builds its own image ([#39](https://github.com/sudosapient-labs/project-tracker/issues/39)) ([fc6b584](https://github.com/sudosapient-labs/project-tracker/commit/fc6b584b70c710a5c014481191d5e379e4cb336a))
* list my work soonest due first across all my tasks, not just the newest 30 ([#34](https://github.com/sudosapient-labs/project-tracker/issues/34)) ([a3a8ea6](https://github.com/sudosapient-labs/project-tracker/commit/a3a8ea6a7b0de28228244fcbf7789ab1d00029b3))
* show a task's newest comments in get_task and sudo-cli show ([#35](https://github.com/sudosapient-labs/project-tracker/issues/35)) ([0f82586](https://github.com/sudosapient-labs/project-tracker/commit/0f825863d13981cd28cb89e30b86e16b7615058a))

## [0.3.0](https://github.com/sudosapient-labs/project-tracker/compare/v0.2.0...v0.3.0) (2026-11-07)


### Features

* **api:** cover everything people do in the app, as the key's person ([273cc9e](https://github.com/sudosapient-labs/project-tracker/commit/273cc9ea3b21ed4b8cd9459aa04f0e87f7120af0))


### Bug Fixes

* **app:** load over plain http on another address, not a blank page ([66c1e34](https://github.com/sudosapient-labs/project-tracker/commit/66c1e3481c9642d3ac74e715e1edaec5a3b07247))
* **client:** wait out rate limits using Retry-After ([5d9a675](https://github.com/sudosapient-labs/project-tracker/commit/5d9a67507e71be49308e317ed4b721fb26d6bfff))
* **mcp:** check tool arguments against each tool's inputSchema ([97b58f6](https://github.com/sudosapient-labs/project-tracker/commit/97b58f66c0712a350e9cdb632566138200e787c8))
* **ui:** don't pull focus to a dialog's first field after someone picked another ([#21](https://github.com/sudosapient-labs/project-tracker/issues/21)) ([b88bbc2](https://github.com/sudosapient-labs/project-tracker/commit/b88bbc22d00b7ffd12322ce616fe96d97d31ed26))

## [0.2.0](https://github.com/sudosapient-labs/project-tracker/compare/v0.1.1...v0.2.0) (2026-11-07)


### Features

* API keys, bot members, REST API, MCP, CLI and npm releases ([#11](https://github.com/sudosapient-labs/project-tracker/issues/11)) ([c8f9770](https://github.com/sudosapient-labs/project-tracker/commit/c8f9770047dfa6a23605dbfddf50bbd2d5db917a))
* **api:** let a key revoke itself with DELETE /api/v1/me/key ([e1b9a3e](https://github.com/sudosapient-labs/project-tracker/commit/e1b9a3e7b6d61322a03accc55d6a3f420e3d6d9d))


### Bug Fixes

* **auth:** answer refused sign-ups the same whether or not the address has an account or invite ([72eb6d8](https://github.com/sudosapient-labs/project-tracker/commit/72eb6d8a410fe10fe80d2f4b4cb9d68998a68480))
* **auth:** check access again when a write happens, not only when it starts ([d478594](https://github.com/sudosapient-labs/project-tracker/commit/d478594d4e61071d9beb0dd57881a83221bd2aa4))
* **auth:** count password attempts before checking them, per account ([f129472](https://github.com/sudosapient-labs/project-tracker/commit/f1294723b73c622b779d6d220442f654be591a58))
* **auth:** don't open a session for a password that changed while it was checked ([7b060d2](https://github.com/sudosapient-labs/project-tracker/commit/7b060d2d388f6adb108ed7ba86f1520dbf10a566))
* **auth:** give password-confirmed actions their own per-person budget ([7cb4b28](https://github.com/sudosapient-labs/project-tracker/commit/7cb4b287321ea001d4414ed7ade878f0f3539621))
* **auth:** leave nothing of the person in the tab after signing out ([92d605d](https://github.com/sudosapient-labs/project-tracker/commit/92d605d37a6691ab43e89dc6ff35ee7b972d2ee5))
* **auth:** refuse requests without credentials before reading their body ([c0764f7](https://github.com/sudosapient-labs/project-tracker/commit/c0764f75543028ca4918a3ea372181d4b9aee471))
* **auth:** retire a join link when its creator stops being an Owner or Admin ([372490b](https://github.com/sudosapient-labs/project-tracker/commit/372490b506277a1722dd153dfe001697dc64fa2d))
* **auth:** revoke API keys when the password is changed ([#17](https://github.com/sudosapient-labs/project-tracker/issues/17)) ([492003e](https://github.com/sudosapient-labs/project-tracker/commit/492003ed6e199955d83fb7fe3928984884399f07))
* **bots:** escape the bot name in the revoke-key confirmation ([b28e103](https://github.com/sudosapient-labs/project-tracker/commit/b28e103799a47cd9c278055b0c5ab59f380e6164))
* **cli:** open only links on the workspace's origin, and clean error messages before printing ([36ef29d](https://github.com/sudosapient-labs/project-tracker/commit/36ef29d7d7fdcf8202b77b99fb0b102c7cd275f3))
* close high and medium findings from the platform audit ([193642a](https://github.com/sudosapient-labs/project-tracker/commit/193642ac08c5058da09306dce1d34d14edcb6d91))
* close low findings from the platform audit and its reviews ([7f55827](https://github.com/sudosapient-labs/project-tracker/commit/7f55827802bd2a6e78ce97c504cff2b9500ede74))
* **db:** run migrations with foreign keys off and refuse one that leaves a broken reference ([3d448c8](https://github.com/sudosapient-labs/project-tracker/commit/3d448c80bbbb9a72776455cd464f1685f950452f))
* **docker:** never follow symlinks when chowning, and only touch /data and BACKUP_DIR ([e756284](https://github.com/sudosapient-labs/project-tracker/commit/e75628482ed9266d85aa38eac74bf800425a2882))
* **drag:** drop on a collapsed column, and no timeline drags in read-only projects ([7df7f17](https://github.com/sudosapient-labs/project-tracker/commit/7df7f17a0c7094edf09fb8e51dee6633abc7286c))
* **files:** add an upload rate limit, a workspace quota and a free-disk reserve ([05c80bc](https://github.com/sudosapient-labs/project-tracker/commit/05c80bc78f1eff32fb4ca2b25b13c944a990655a))
* **files:** reserve the room an upload needs while it streams in ([91aba98](https://github.com/sudosapient-labs/project-tracker/commit/91aba98934595da803472136ad85e84f7d1db0fe))
* **jobs:** remind whoever a task is reassigned to, and cover everything since the last digest ([379cee8](https://github.com/sudosapient-labs/project-tracker/commit/379cee8aaf7128d136e38e3ba98035c72df9543e))
* **mcp:** fence untrusted workspace text and annotate every tool ([0dae512](https://github.com/sudosapient-labs/project-tracker/commit/0dae512548e73884888bd138569f8319b0d9eba2))
* **packages:** let release-please bump the CLI and MCP version constants ([c599542](https://github.com/sudosapient-labs/project-tracker/commit/c599542133df4de722f620e69863b385be8d6653))
* **palette:** suggest shortcuts into real projects, not demo data ([4b58143](https://github.com/sudosapient-labs/project-tracker/commit/4b58143da24ae306846108dd44aa0f6497ad2335))
* **pwa:** cache only the app page as the offline shell ([97e8a2e](https://github.com/sudosapient-labs/project-tracker/commit/97e8a2e280d68e4fd0f75603eae1259fb2b68be8))
* **security:** drop over-long link targets before sanitising, and rate-limit sync per person ([20f2ac8](https://github.com/sudosapient-labs/project-tracker/commit/20f2ac82a5c24f568b20dd4ab9e6f6b39c3dc6c1))
* **security:** key IPv6 clients' rate limits on their /64, and warn when a proxy goes unconfigured ([08c6233](https://github.com/sudosapient-labs/project-tracker/commit/08c62337f7d70a1da4ef3b728464ba33d06f9d09))
* **security:** no-store every API answer, clear the cache on sign-out, and deny framing ([73370b7](https://github.com/sudosapient-labs/project-tracker/commit/73370b7519ac8e16a125eeefd28b9b2781da82ac))
* **session:** a tab signs out when someone else signs in on this browser ([bf1dbcd](https://github.com/sudosapient-labs/project-tracker/commit/bf1dbcd0dea7fa5e9abca433c3d3c70b57f0db6a))
* **session:** signing out asks before dropping unsaved changes, and needs the server to end the session ([bcd6244](https://github.com/sudosapient-labs/project-tracker/commit/bcd62449081b21ed0302fe8875f5b1578c081f3b))
* **sync:** a reload and an answer on its way converge on the server's latest ([3f07eb2](https://github.com/sudosapient-labs/project-tracker/commit/3f07eb28b704439318953f6a6ddb8de595cd3ca9))
* **sync:** answer a favourite of a record someone can't open like a missing one, and store nothing ([b33f62b](https://github.com/sudosapient-labs/project-tracker/commit/b33f62b88d050b5f0285021c098f7405d57c2a35))
* **sync:** bound rich-text descriptions before sanitising them ([f80c213](https://github.com/sudosapient-labs/project-tracker/commit/f80c213aa4c5cfa4088a6dacb1ecc0b62b31a88e))
* **sync:** close the hidden-record probe and refuse a stale tab's changes for a new sign-in ([2f2bab0](https://github.com/sudosapient-labs/project-tracker/commit/2f2bab0e822089a671d78f06246ff8538ac5ccab))
* **sync:** fold queued edits to a record together and keep batches within the server's limits ([3ae5f9c](https://github.com/sudosapient-labs/project-tracker/commit/3ae5f9cc529c9bdd1b7166279bf47bd0abc75dd8))
* **sync:** going offline and retrying don't re-render under the caret ([0cd6e82](https://github.com/sudosapient-labs/project-tracker/commit/0cd6e825cb578ef70efc247c294834c80e873579))
* **sync:** keep edits made while a reload loads, and defer the rest of a batch after a deferred op ([b789b37](https://github.com/sudosapient-labs/project-tracker/commit/b789b37aace4e12ba71035c2d8122098eee8a331))
* **sync:** keep queued edits until the server confirms them, across pagehide ([c9add33](https://github.com/sudosapient-labs/project-tracker/commit/c9add33af8979a444a95c0ea7de68bc4a96aee40))
* **sync:** keep queued edits when the app reloads, and send them on unload ([a7d0a98](https://github.com/sudosapient-labs/project-tracker/commit/a7d0a98b57fd843bbf9fee993a9f7f0dca911590))
* **sync:** let a comment's author change only its text, and their own reactions like everyone else ([fc227c2](https://github.com/sudosapient-labs/project-tracker/commit/fc227c28ebbcc267ca7094269c16a8a474eb68ba))
* **sync:** make the project task-key counter server-owned ([c6ab7a7](https://github.com/sudosapient-labs/project-tracker/commit/c6ab7a7532fcf43040c960a1d98623048e4b1be9))
* **sync:** measure rich-text depth with the sanitiser's own parser, with a time backstop ([11869d0](https://github.com/sudosapient-labs/project-tracker/commit/11869d0f4f0db182a8beb7e0f2c78347767a69ff))
* **sync:** measure rich-text nesting as the sanitiser parses it, per request ([639e24d](https://github.com/sudosapient-labs/project-tracker/commit/639e24defbf3a5a3ce317cd709c922fd401d27dc))
* **sync:** merge stale edits of list and map fields instead of replacing them ([ee16e65](https://github.com/sudosapient-labs/project-tracker/commit/ee16e65134f1ecec9e222fb33eb1de31202ef3e4))
* **sync:** never fold a later edit into an Undo restore or an op already sent on pagehide ([d03c5ba](https://github.com/sudosapient-labs/project-tracker/commit/d03c5ba32d6ce50c3db1fa2998c5b0f2d72553dc))
* **sync:** purge expired Undo copies on a timer and at startup, and a removed member's with them ([3070e97](https://github.com/sudosapient-labs/project-tracker/commit/3070e970f00c8f86a911b119dfbd0d4f86d24f3c))
* **sync:** refuse an Undo whose kept copy is gone instead of creating the record anew ([92d19e7](https://github.com/sudosapient-labs/project-tracker/commit/92d19e7b892db5564f8f09fae542b44f238ce5af))
* **sync:** report refused changes to every save waiting, and keep descriptions and pre-delete edits apart ([517f33a](https://github.com/sudosapient-labs/project-tracker/commit/517f33a7d563c7142f64b91ca9fb30f3a2edd0e0))
* **sync:** restore deleted records as they were when a delete is undone ([873787c](https://github.com/sudosapient-labs/project-tracker/commit/873787c32a1b200f609f449231eb8ff3c34309d3))
* **sync:** send one ordered keepalive request on pagehide, and keep what the server defers ([6e62188](https://github.com/sudosapient-labs/project-tracker/commit/6e621886bee295b632a3202d6abfc6b7b5f3e671))
* **sync:** three-way merge comment reactions and project milestones ([c053c24](https://github.com/sudosapient-labs/project-tracker/commit/c053c24ca99e970bef6a242d91981f5c96078ab5))
* **tasks:** keep rich descriptions intact in quick edit ([cd80c94](https://github.com/sudosapient-labs/project-tracker/commit/cd80c944c4fbd262ca7c2f067e0f43f5e22e16d9))
* **tasks:** reopening a repeating task removes the next occurrence it scheduled ([e21878c](https://github.com/sudosapient-labs/project-tracker/commit/e21878c3525de624ff4f27a1dcfb99c0aac17b66))


### Performance Improvements

* **rich-text:** check and sanitise each description once ([05db28f](https://github.com/sudosapient-labs/project-tracker/commit/05db28febd753b15b0c141134838df698a358785))

## [0.1.1](https://github.com/sudosapient-labs/project-tracker/compare/v0.1.0...v0.1.1) (2026-11-05)


### Bug Fixes

* **docs:** record that the prod rename and release setup are done ([#9](https://github.com/sudosapient-labs/project-tracker/issues/9)) ([6f64f45](https://github.com/sudosapient-labs/project-tracker/commit/6f64f4563a10167ee9e942b198afca1a2189515a))

## [0.1.0] - 2026-10-31

First release of Sudo Sapient.

### Added

#### Workspace

- Home dashboard, inbox, my tasks, favourites, notifications, search and a command palette.
- Projects with board, list, table, calendar, timeline and files views, an overview, saved views,
  filters, and archiving.
- Tasks with subtasks, comments, reactions, mentions, attachments, repeat settings, start and due
  dates with optional times, and undo that only rewinds what its action touched.
- Members, teams, activity and settings; a single, self-hosted workspace (no billing or workspace
  switching).
- A real time-zone setting and time format; due dates, overdue and reminders follow each person's
  zone.
- URL routing for every page and view, so reloads keep your place, back/forward work and deep links
  to tasks, projects and files open after sign-in.

#### Backend and accounts

- Hono API on Node's built-in SQLite with migrations (`.sql` and `.js`) applied on start.
- Sign-up (the first account owns the workspace), email verification, sign-in, password reset and
  change, and a list of signed-in sessions that can be ended.
- Two-factor authentication with TOTP and recovery codes.
- Sync engine: the client sends field-level changes, the server validates and permission-checks each
  one and returns the canonical record; changes made offline are retried.
- Live updates to other people and tabs over Server-Sent Events.
- Per-account preferences, view settings, favourites and sidebar order.
- Change your sign-in email (confirmed from the new address), download your data as JSON, and delete
  your account.

#### Collaboration

- Emailed invites with roles, resending invites, and a reusable workspace invite link.
- Project sharing: workspace-wide or private projects, with Can view / Can comment / Can edit / Full
  access per person.
- Requesting access to a private project notifies its lead.
- Guests only see the projects they're added to.

#### Files

- Uploads stream to disk (up to 250 MB by default) with real progress, from the drawer, comments, the
  files view and drag and drop; image thumbnails and previews; duplicated files share stored bytes.

#### Notifications, email and push

- Notification preferences for mentions (including @team and @workspace), assignments, status changes
  and comments.
- Email through Resend: mention, assignment and comment emails, and a weekday morning digest.
- Due-tomorrow reminders and overdue alerts.
- Web Push notifications that arrive with the app closed and open the task when clicked.

#### App

- Installable PWA: web app manifest, app icons and a service worker that opens the app without a
  connection.
- Sudo Sapient brand: wordmark, app icon and monogram.

#### Operations

- Dockerfile for a single-process deployment with a persistent `/data` volume and a health check,
  and `railway.json` for deploying on Railway.
- `GET /api/health`, which also checks the database.
- Backups of the database and uploads (`pnpm db:backup`, or daily in the server with `BACKUP_DIR`).
- Request logging without secrets, clean shutdown, and pruning of old sessions, tokens, mail and
  notifications.
- Demo workspace seed for development (`pnpm db:seed`).
- CI running lint, format check, API tests (Vitest), a production build and end-to-end journeys
  (Playwright).
- Documentation for architecture, configuration, deployment, security and operations.

### Security

- Passwords hashed with scrypt; sessions are random tokens stored hashed, in `HttpOnly`,
  `SameSite=Lax`, `Secure` cookies.
- CSRF protection through a required request header on every mutating request.
- Production behaviour unless `NODE_ENV` is `development` or `test`; the first account in production
  needs a setup token.
- Rate limits on auth, invites, invite links and access requests; per-account sign-in lockout with
  device cookies so the lockout can't be used to keep the owner out; `X-Forwarded-For` read by hop
  count (`TRUST_PROXY`).
- Two-factor hardening: codes work once, recovery codes are used up atomically, an account-wide pause
  after repeated wrong codes, re-authentication to set up or turn off, and Owner resets for lost
  phones. TOTP secrets encrypted at rest with `SECRET_KEY`.
- Changing or resetting the password ends other sessions, their push subscriptions and pending email
  changes.
- Project permissions enforced on the server for every write, upload, download, notification, digest,
  bootstrap and live update; Owners and Admins can recover a locked project without reading its work.
- Rich-text descriptions sanitised on the server and in the client against one allowlist; every
  user-typed field escaped; choice fields, file types and attachment links validated on write.
- Strict Content Security Policy; served files sandboxed; request body size limits.
- Emailed links wiped from the outbox after sending and never returned by the API in production.
- Push only to the browsers' push services.

[Unreleased]: https://github.com/sudosapient-labs/project-tracker/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/sudosapient-labs/project-tracker/releases/tag/v0.1.0
