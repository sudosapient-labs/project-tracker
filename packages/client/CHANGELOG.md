# Changelog

## [0.3.0](https://github.com/sudosapient-labs/project-tracker/compare/client-v0.2.1...client-v0.3.0) (2026-12-29)


### Features

* link a project to a Slack channel from the app, API, MCP and CLI ([#140](https://github.com/sudosapient-labs/project-tracker/issues/140)) ([9156fab](https://github.com/sudosapient-labs/project-tracker/commit/9156fabd2c9bf3e2267dc38743f63ac739d6645a))
* project templates in the API, MCP and CLI ([#119](https://github.com/sudosapient-labs/project-tracker/issues/119)) ([860334e](https://github.com/sudosapient-labs/project-tracker/commit/860334e163d0b4824b28092facf5440ec76c8de9))
* **slack-bot:** full API/MCP parity, run as the person asking ([#160](https://github.com/sudosapient-labs/project-tracker/issues/160)) ([b0c2187](https://github.com/sudosapient-labs/project-tracker/commit/b0c2187135f57c9d265d0d03ab5561b2d1bee09c))
* **web:** Sudo Tracker in the Sudo Sapient brand (restyle, rename, Clerk sign-in) ([#163](https://github.com/sudosapient-labs/project-tracker/issues/163)) ([b693c23](https://github.com/sudosapient-labs/project-tracker/commit/b693c232fae86e31ca44655d8040ccae444a8322))


### Bug Fixes

* **dates:** spell each time zone one way ([#90](https://github.com/sudosapient-labs/project-tracker/issues/90)) ([86a40a0](https://github.com/sudosapient-labs/project-tracker/commit/86a40a051478125f456d543de1ebea87603bb87a))
* **repeat:** Monthly is the same day next month, and subtask dues move on ([#191](https://github.com/sudosapient-labs/project-tracker/issues/191)) ([2033915](https://github.com/sudosapient-labs/project-tracker/commit/203391557a8d1ba842bd127e7eff7366a1c490af))
* **server:** correct export access, date handling and input errors ([#192](https://github.com/sudosapient-labs/project-tracker/issues/192)) ([682cfb3](https://github.com/sudosapient-labs/project-tracker/commit/682cfb3b5419df441d879a84dc822519f4451b4a))
* **slack-bot:** honour share-dialog levels for the person asking ([#93](https://github.com/sudosapient-labs/project-tracker/issues/93)) ([0761b0a](https://github.com/sudosapient-labs/project-tracker/commit/0761b0a2e3f5be3dc1c4cc17c92e5fde32ea3f16))


### Performance Improvements

* **client:** ask for gzip, so API answers arrive compressed ([#172](https://github.com/sudosapient-labs/project-tracker/issues/172)) ([d0590ba](https://github.com/sudosapient-labs/project-tracker/commit/d0590bade43f27429dc3bdcca517d1aae2c5d2d9))

## [0.2.1](https://github.com/sudosapient-labs/project-tracker/compare/client-v0.2.0...client-v0.2.1) (2026-11-10)


### Bug Fixes

* let the Slack bot, MCP and CLI set and show due times, on the person's clock ([#42](https://github.com/sudosapient-labs/project-tracker/issues/42)) ([f85a471](https://github.com/sudosapient-labs/project-tracker/commit/f85a471049a1d8a6ac6d2733d6db28e0ebb1598f))
* show a task's newest comments in get_task and sudo-cli show ([#35](https://github.com/sudosapient-labs/project-tracker/issues/35)) ([0f82586](https://github.com/sudosapient-labs/project-tracker/commit/0f825863d13981cd28cb89e30b86e16b7615058a))
* show and enter every time on each person's own clock ([#44](https://github.com/sudosapient-labs/project-tracker/issues/44)) ([fc130f8](https://github.com/sudosapient-labs/project-tracker/commit/fc130f8b6cda0070b490421d175e128858867d1a))
* store and read due times one way everywhere, in the reader's time zone ([#41](https://github.com/sudosapient-labs/project-tracker/issues/41)) ([f0f168c](https://github.com/sudosapient-labs/project-tracker/commit/f0f168c7908e526a7a00427da003380a5f916262))

## [0.2.0](https://github.com/sudosapient-labs/project-tracker/compare/client-v0.1.0...client-v0.2.0) (2026-11-07)


### Features

* **api:** cover everything people do in the app, as the key's person ([273cc9e](https://github.com/sudosapient-labs/project-tracker/commit/273cc9ea3b21ed4b8cd9459aa04f0e87f7120af0))


### Bug Fixes

* **client:** wait out rate limits using Retry-After ([5d9a675](https://github.com/sudosapient-labs/project-tracker/commit/5d9a67507e71be49308e317ed4b721fb26d6bfff))

## 0.1.0 (2026-11-07)


### Features

* API keys, bot members, REST API, MCP, CLI and npm releases ([#11](https://github.com/sudosapient-labs/project-tracker/issues/11)) ([c8f9770](https://github.com/sudosapient-labs/project-tracker/commit/c8f9770047dfa6a23605dbfddf50bbd2d5db917a))


### Bug Fixes

* **cli:** write the config owner-only through a fresh file, warn about --key, and revoke on logout ([cb5fd2f](https://github.com/sudosapient-labs/project-tracker/commit/cb5fd2f4672867d04af6c0e6b036b3e718689939))
* close high and medium findings from the platform audit ([193642a](https://github.com/sudosapient-labs/project-tracker/commit/193642ac08c5058da09306dce1d34d14edcb6d91))
* close low findings from the platform audit and its reviews ([7f55827](https://github.com/sudosapient-labs/project-tracker/commit/7f55827802bd2a6e78ce97c504cff2b9500ede74))
* **packages:** require Node 22 or later ([c37431e](https://github.com/sudosapient-labs/project-tracker/commit/c37431ef16d8ccbf91bd67a3b9db78b2e27dd0ef))
