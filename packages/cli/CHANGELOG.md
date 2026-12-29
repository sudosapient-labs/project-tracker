# Changelog

## [0.3.0](https://github.com/sudosapient-labs/project-tracker/compare/cli-v0.2.1...cli-v0.3.0) (2026-12-29)


### Features

* link a project to a Slack channel from the app, API, MCP and CLI ([#140](https://github.com/sudosapient-labs/project-tracker/issues/140)) ([9156fab](https://github.com/sudosapient-labs/project-tracker/commit/9156fabd2c9bf3e2267dc38743f63ac739d6645a))
* project templates in the API, MCP and CLI ([#119](https://github.com/sudosapient-labs/project-tracker/issues/119)) ([860334e](https://github.com/sudosapient-labs/project-tracker/commit/860334e163d0b4824b28092facf5440ec76c8de9))
* **slack-bot:** full API/MCP parity, run as the person asking ([#160](https://github.com/sudosapient-labs/project-tracker/issues/160)) ([b0c2187](https://github.com/sudosapient-labs/project-tracker/commit/b0c2187135f57c9d265d0d03ab5561b2d1bee09c))
* subtask notes through the API, MCP and CLI ([#110](https://github.com/sudosapient-labs/project-tracker/issues/110)) ([f18414e](https://github.com/sudosapient-labs/project-tracker/commit/f18414eaab450223c7d341b65e7147af84954283))
* **web:** Sudo Tracker in the Sudo Sapient brand (restyle, rename, Clerk sign-in) ([#163](https://github.com/sudosapient-labs/project-tracker/issues/163)) ([b693c23](https://github.com/sudosapient-labs/project-tracker/commit/b693c232fae86e31ca44655d8040ccae444a8322))


### Bug Fixes

* **cli,mcp:** stop dropping options and use the person’s time zone ([#194](https://github.com/sudosapient-labs/project-tracker/issues/194)) ([1782d7a](https://github.com/sudosapient-labs/project-tracker/commit/1782d7a58606580467a937272d9cea10c15fa332))
* **cli:** stop when the person's time zone can't be read ([#202](https://github.com/sudosapient-labs/project-tracker/issues/202)) ([54146fa](https://github.com/sudosapient-labs/project-tracker/commit/54146faf2283d049d1f6c0000bff8f0b8e62aaf0))
* labels from the catalogue only (API, MCP, CLI) ([#118](https://github.com/sudosapient-labs/project-tracker/issues/118)) ([32f7578](https://github.com/sudosapient-labs/project-tracker/commit/32f7578792d4d77c094176fe057583e2a0515359))


### Performance Improvements

* **client:** ask for gzip, so API answers arrive compressed ([#172](https://github.com/sudosapient-labs/project-tracker/issues/172)) ([d0590ba](https://github.com/sudosapient-labs/project-tracker/commit/d0590bade43f27429dc3bdcca517d1aae2c5d2d9))

## [0.2.1](https://github.com/sudosapient-labs/project-tracker/compare/cli-v0.2.0...cli-v0.2.1) (2026-11-10)


### Bug Fixes

* let the Slack bot, MCP and CLI set and show due times, on the person's clock ([#42](https://github.com/sudosapient-labs/project-tracker/issues/42)) ([f85a471](https://github.com/sudosapient-labs/project-tracker/commit/f85a471049a1d8a6ac6d2733d6db28e0ebb1598f))
* say what went through when one of several CLI or MCP changes fails ([#36](https://github.com/sudosapient-labs/project-tracker/issues/36)) ([03d9a9d](https://github.com/sudosapient-labs/project-tracker/commit/03d9a9d2c626cd4be670d43afbe426c90a20eb28))
* show a task's newest comments in get_task and sudo-cli show ([#35](https://github.com/sudosapient-labs/project-tracker/issues/35)) ([0f82586](https://github.com/sudosapient-labs/project-tracker/commit/0f825863d13981cd28cb89e30b86e16b7615058a))
* show and enter every time on each person's own clock ([#44](https://github.com/sudosapient-labs/project-tracker/issues/44)) ([fc130f8](https://github.com/sudosapient-labs/project-tracker/commit/fc130f8b6cda0070b490421d175e128858867d1a))

## [0.2.0](https://github.com/sudosapient-labs/project-tracker/compare/cli-v0.1.0...cli-v0.2.0) (2026-11-07)


### Features

* **cli:** commands for everything the API covers, and sudo-cli api for any endpoint ([4018f2c](https://github.com/sudosapient-labs/project-tracker/commit/4018f2c289035eb63675e7ad00b1fefa7daa5a25))


### Bug Fixes

* **client:** wait out rate limits using Retry-After ([5d9a675](https://github.com/sudosapient-labs/project-tracker/commit/5d9a67507e71be49308e317ed4b721fb26d6bfff))

## 0.1.0 (2026-11-07)


### Features

* API keys, bot members, REST API, MCP, CLI and npm releases ([#11](https://github.com/sudosapient-labs/project-tracker/issues/11)) ([c8f9770](https://github.com/sudosapient-labs/project-tracker/commit/c8f9770047dfa6a23605dbfddf50bbd2d5db917a))


### Bug Fixes

* **cli:** open only links on the workspace's origin, and clean error messages before printing ([36ef29d](https://github.com/sudosapient-labs/project-tracker/commit/36ef29d7d7fdcf8202b77b99fb0b102c7cd275f3))
* **cli:** write the config owner-only through a fresh file, warn about --key, and revoke on logout ([cb5fd2f](https://github.com/sudosapient-labs/project-tracker/commit/cb5fd2f4672867d04af6c0e6b036b3e718689939))
* close high and medium findings from the platform audit ([193642a](https://github.com/sudosapient-labs/project-tracker/commit/193642ac08c5058da09306dce1d34d14edcb6d91))
* close low findings from the platform audit and its reviews ([7f55827](https://github.com/sudosapient-labs/project-tracker/commit/7f55827802bd2a6e78ce97c504cff2b9500ede74))
* **packages:** let release-please bump the CLI and MCP version constants ([c599542](https://github.com/sudosapient-labs/project-tracker/commit/c599542133df4de722f620e69863b385be8d6653))
* **packages:** require Node 22 or later ([c37431e](https://github.com/sudosapient-labs/project-tracker/commit/c37431ef16d8ccbf91bd67a3b9db78b2e27dd0ef))
