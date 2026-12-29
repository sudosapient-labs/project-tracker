# Changelog

## [0.3.0](https://github.com/sudosapient-labs/project-tracker/compare/mcp-v0.2.1...mcp-v0.3.0) (2026-12-29)


### Features

* **bots:** add a workspace bot in one step, no project checklist ([ae026b8](https://github.com/sudosapient-labs/project-tracker/commit/ae026b88f77272db98f713ff1dc9ba54da2b363e))
* **bots:** add a workspace bot in one step, no project checklist ([a048c43](https://github.com/sudosapient-labs/project-tracker/commit/a048c43fcf2932de00bebe1cd9e313fcfba6016e))
* link a project to a Slack channel from the app, API, MCP and CLI ([#140](https://github.com/sudosapient-labs/project-tracker/issues/140)) ([9156fab](https://github.com/sudosapient-labs/project-tracker/commit/9156fabd2c9bf3e2267dc38743f63ac739d6645a))
* **mcp:** icon, colour and milestones for projects and teams ([#116](https://github.com/sudosapient-labs/project-tracker/issues/116)) ([b3bb946](https://github.com/sudosapient-labs/project-tracker/commit/b3bb946ec68a55d185a1fd5e9d726e09b53c2690))
* project templates in the API, MCP and CLI ([#119](https://github.com/sudosapient-labs/project-tracker/issues/119)) ([860334e](https://github.com/sudosapient-labs/project-tracker/commit/860334e163d0b4824b28092facf5440ec76c8de9))
* **slack-bot:** full API/MCP parity, run as the person asking ([#160](https://github.com/sudosapient-labs/project-tracker/issues/160)) ([b0c2187](https://github.com/sudosapient-labs/project-tracker/commit/b0c2187135f57c9d265d0d03ab5561b2d1bee09c))
* subtask notes through the API, MCP and CLI ([#110](https://github.com/sudosapient-labs/project-tracker/issues/110)) ([f18414e](https://github.com/sudosapient-labs/project-tracker/commit/f18414eaab450223c7d341b65e7147af84954283))
* **web:** Sudo Tracker in the Sudo Sapient brand (restyle, rename, Clerk sign-in) ([#163](https://github.com/sudosapient-labs/project-tracker/issues/163)) ([b693c23](https://github.com/sudosapient-labs/project-tracker/commit/b693c232fae86e31ca44655d8040ccae444a8322))


### Bug Fixes

* **cli,mcp:** stop dropping options and use the person’s time zone ([#194](https://github.com/sudosapient-labs/project-tracker/issues/194)) ([1782d7a](https://github.com/sudosapient-labs/project-tracker/commit/1782d7a58606580467a937272d9cea10c15fa332))
* labels from the catalogue only (API, MCP, CLI) ([#118](https://github.com/sudosapient-labs/project-tracker/issues/118)) ([32f7578](https://github.com/sudosapient-labs/project-tracker/commit/32f7578792d4d77c094176fe057583e2a0515359))
* **mcp:** list tools page through results instead of stopping short ([#107](https://github.com/sudosapient-labs/project-tracker/issues/107)) ([f246ee6](https://github.com/sudosapient-labs/project-tracker/commit/f246ee6cb4f3f4e353d8ec6ea640773634c5eeac))
* **web:** drop redundant unit tests and fix the flaky ones ([#181](https://github.com/sudosapient-labs/project-tracker/issues/181)) ([e547188](https://github.com/sudosapient-labs/project-tracker/commit/e547188ed2894b25962ba96978b01f7288302ffb))

## [0.2.1](https://github.com/sudosapient-labs/project-tracker/compare/mcp-v0.2.0...mcp-v0.2.1) (2026-11-10)


### Bug Fixes

* let the Slack bot, MCP and CLI set and show due times, on the person's clock ([#42](https://github.com/sudosapient-labs/project-tracker/issues/42)) ([f85a471](https://github.com/sudosapient-labs/project-tracker/commit/f85a471049a1d8a6ac6d2733d6db28e0ebb1598f))
* list my work soonest due first across all my tasks, not just the newest 30 ([#34](https://github.com/sudosapient-labs/project-tracker/issues/34)) ([a3a8ea6](https://github.com/sudosapient-labs/project-tracker/commit/a3a8ea6a7b0de28228244fcbf7789ab1d00029b3))
* say what went through when one of several CLI or MCP changes fails ([#36](https://github.com/sudosapient-labs/project-tracker/issues/36)) ([03d9a9d](https://github.com/sudosapient-labs/project-tracker/commit/03d9a9d2c626cd4be670d43afbe426c90a20eb28))
* show a task's newest comments in get_task and sudo-cli show ([#35](https://github.com/sudosapient-labs/project-tracker/issues/35)) ([0f82586](https://github.com/sudosapient-labs/project-tracker/commit/0f825863d13981cd28cb89e30b86e16b7615058a))
* show and enter every time on each person's own clock ([#44](https://github.com/sudosapient-labs/project-tracker/issues/44)) ([fc130f8](https://github.com/sudosapient-labs/project-tracker/commit/fc130f8b6cda0070b490421d175e128858867d1a))
* stop lost edits, lost confirmations and wrong access found in the state machine audit ([#43](https://github.com/sudosapient-labs/project-tracker/issues/43)) ([4c198c5](https://github.com/sudosapient-labs/project-tracker/commit/4c198c5b5585501418dfad1fea7626d44c28fc34))

## [0.2.0](https://github.com/sudosapient-labs/project-tracker/compare/mcp-v0.1.0...mcp-v0.2.0) (2026-11-07)


### Features

* **mcp:** tools for everything the API covers, grouped, with admin tools for Owners and Admins ([f208703](https://github.com/sudosapient-labs/project-tracker/commit/f2087033987c3e4332aefb78eb772fcd110e0525))


### Bug Fixes

* **client:** wait out rate limits using Retry-After ([5d9a675](https://github.com/sudosapient-labs/project-tracker/commit/5d9a67507e71be49308e317ed4b721fb26d6bfff))
* **mcp:** check tool arguments against each tool's inputSchema ([97b58f6](https://github.com/sudosapient-labs/project-tracker/commit/97b58f66c0712a350e9cdb632566138200e787c8))

## 0.1.0 (2026-11-07)


### Features

* API keys, bot members, REST API, MCP, CLI and npm releases ([#11](https://github.com/sudosapient-labs/project-tracker/issues/11)) ([c8f9770](https://github.com/sudosapient-labs/project-tracker/commit/c8f9770047dfa6a23605dbfddf50bbd2d5db917a))


### Bug Fixes

* **cli:** write the config owner-only through a fresh file, warn about --key, and revoke on logout ([cb5fd2f](https://github.com/sudosapient-labs/project-tracker/commit/cb5fd2f4672867d04af6c0e6b036b3e718689939))
* close high and medium findings from the platform audit ([193642a](https://github.com/sudosapient-labs/project-tracker/commit/193642ac08c5058da09306dce1d34d14edcb6d91))
* close low findings from the platform audit and its reviews ([7f55827](https://github.com/sudosapient-labs/project-tracker/commit/7f55827802bd2a6e78ce97c504cff2b9500ede74))
* **mcp:** cap sudo-mcp --http request bodies, answer 500 on errors, and warn off loopback ([13db2b2](https://github.com/sudosapient-labs/project-tracker/commit/13db2b20b1b348cee59e76be6dbdbcc0b78a4f67))
* **mcp:** fence untrusted workspace text and annotate every tool ([0dae512](https://github.com/sudosapient-labs/project-tracker/commit/0dae512548e73884888bd138569f8319b0d9eba2))
* **packages:** let release-please bump the CLI and MCP version constants ([c599542](https://github.com/sudosapient-labs/project-tracker/commit/c599542133df4de722f620e69863b385be8d6653))
* **packages:** require Node 22 or later ([c37431e](https://github.com/sudosapient-labs/project-tracker/commit/c37431ef16d8ccbf91bd67a3b9db78b2e27dd0ef))
