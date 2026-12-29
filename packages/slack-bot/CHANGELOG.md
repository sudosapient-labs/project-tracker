# Changelog

## [0.3.0](https://github.com/sudosapient-labs/project-tracker/compare/slack-bot-v0.2.0...slack-bot-v0.3.0) (2026-12-29)


### Features

* **bots:** add a workspace bot in one step, no project checklist ([ae026b8](https://github.com/sudosapient-labs/project-tracker/commit/ae026b88f77272db98f713ff1dc9ba54da2b363e))
* **bots:** add a workspace bot in one step, no project checklist ([a048c43](https://github.com/sudosapient-labs/project-tracker/commit/a048c43fcf2932de00bebe1cd9e313fcfba6016e))
* **slack-bot:** full API/MCP parity, run as the person asking ([#160](https://github.com/sudosapient-labs/project-tracker/issues/160)) ([b0c2187](https://github.com/sudosapient-labs/project-tracker/commit/b0c2187135f57c9d265d0d03ab5561b2d1bee09c))
* **slack-bot:** in a linked channel, use its project without asking which ([#143](https://github.com/sudosapient-labs/project-tracker/issues/143)) ([8fbcc2d](https://github.com/sudosapient-labs/project-tracker/commit/8fbcc2d75a1138f4b15e9c36ea9709daff80f56b))
* **slack-bot:** post a linked project's activity to its channel ([#142](https://github.com/sudosapient-labs/project-tracker/issues/142)) ([e1d2cdb](https://github.com/sudosapient-labs/project-tracker/commit/e1d2cdb51c2ef22e0cabe89326301964253b2f87))
* **web:** Sudo Tracker in the Sudo Sapient brand (restyle, rename, Clerk sign-in) ([#163](https://github.com/sudosapient-labs/project-tracker/issues/163)) ([b693c23](https://github.com/sudosapient-labs/project-tracker/commit/b693c232fae86e31ca44655d8040ccae444a8322))


### Bug Fixes

* labels from the catalogue only (API, MCP, CLI) ([#118](https://github.com/sudosapient-labs/project-tracker/issues/118)) ([32f7578](https://github.com/sudosapient-labs/project-tracker/commit/32f7578792d4d77c094176fe057583e2a0515359))
* **slack-bot:** ask before bulk deletes, refuse before Confirm, name tasks on delete cards ([#164](https://github.com/sudosapient-labs/project-tracker/issues/164)) ([3b4de1d](https://github.com/sudosapient-labs/project-tracker/commit/3b4de1d1eafc9f2576df93ba7bcab21abd87df23))
* **slack-bot:** honour share-dialog levels for the person asking ([#93](https://github.com/sudosapient-labs/project-tracker/issues/93)) ([0761b0a](https://github.com/sudosapient-labs/project-tracker/commit/0761b0a2e3f5be3dc1c4cc17c92e5fde32ea3f16))
* **slack-bot:** match only the bot's own Slack workspace by email ([#91](https://github.com/sudosapient-labs/project-tracker/issues/91)) ([ab4b9cb](https://github.com/sudosapient-labs/project-tracker/commit/ab4b9cb0f3990bfd76d6c96620c9a422322a67eb))
* **slack-bot:** post each project alert once ([#203](https://github.com/sudosapient-labs/project-tracker/issues/203)) ([90b6083](https://github.com/sudosapient-labs/project-tracker/commit/90b6083ea41370d8c43fc870fca7238b7a555f40))
* **slack-bot:** read a mentioned person as their tracker member ([1ce0c73](https://github.com/sudosapient-labs/project-tracker/commit/1ce0c737ad2210d2708dbb11d6b24cd86d52c5d9))
* **slack-bot:** read a mentioned person as their tracker member ([6caf3ee](https://github.com/sudosapient-labs/project-tracker/commit/6caf3ee458a0f0702bee6e9fd67cf77345868d18))
* **slack-bot:** show every change on Confirm and read recent messages ([#193](https://github.com/sudosapient-labs/project-tracker/issues/193)) ([88bbf46](https://github.com/sudosapient-labs/project-tracker/commit/88bbf4625ba4425fec1005fbb65aea07c29efde3))
* **slack-bot:** update_task clears a due or description when given "" ([#153](https://github.com/sudosapient-labs/project-tracker/issues/153)) ([a783716](https://github.com/sudosapient-labs/project-tracker/commit/a7837162ccd30c8a364e3de04c7e08e637c2acc7))
* **web:** drop redundant unit tests and fix the flaky ones ([#181](https://github.com/sudosapient-labs/project-tracker/issues/181)) ([e547188](https://github.com/sudosapient-labs/project-tracker/commit/e547188ed2894b25962ba96978b01f7288302ffb))


### Performance Improvements

* **slack-bot:** read a short first page of activity when checking for alerts ([#173](https://github.com/sudosapient-labs/project-tracker/issues/173)) ([b12c6fd](https://github.com/sudosapient-labs/project-tracker/commit/b12c6fdbf313586112f557ddff0bc6c9073c15f3))

## [0.2.0](https://github.com/sudosapient-labs/project-tracker/compare/slack-bot-v0.1.0...slack-bot-v0.2.0) (2026-12-03)


### Features

* **slack-bot:** post a project's new tasks and changes to its channel ([#66](https://github.com/sudosapient-labs/project-tracker/issues/66)) ([b67c6e3](https://github.com/sudosapient-labs/project-tracker/commit/b67c6e38ac1325f8fc7baf4ff8fae90a5cbf87e8))

## 0.1.0 (2026-11-10)


### Features

* bring the Slack bot and the staging environment from dev to prod ([f8f4787](https://github.com/sudosapient-labs/project-tracker/commit/f8f47879aab157ffbf57a4ff130e83ef222c3a00))
* **slack-bot:** answer lists and project status with cards: Slack's native tables and charts ([#40](https://github.com/sudosapient-labs/project-tracker/issues/40)) ([650498e](https://github.com/sudosapient-labs/project-tracker/commit/650498e172da2e6c9a2951e6b032a738ea361405))
* **slack-bot:** Sudo Tracker, a Slack agent built on LangChain ([#24](https://github.com/sudosapient-labs/project-tracker/issues/24)) ([3892d00](https://github.com/sudosapient-labs/project-tracker/commit/3892d0015c50702b3a46bbeb711eade70ad2a6fd))


### Bug Fixes

* keep Railway settings on the services so the Slack bot builds its own image ([#39](https://github.com/sudosapient-labs/project-tracker/issues/39)) ([fc6b584](https://github.com/sudosapient-labs/project-tracker/commit/fc6b584b70c710a5c014481191d5e379e4cb336a))
* let the Slack bot, MCP and CLI set and show due times, on the person's clock ([#42](https://github.com/sudosapient-labs/project-tracker/issues/42)) ([f85a471](https://github.com/sudosapient-labs/project-tracker/commit/f85a471049a1d8a6ac6d2733d6db28e0ebb1598f))
* list my work soonest due first across all my tasks, not just the newest 30 ([#34](https://github.com/sudosapient-labs/project-tracker/issues/34)) ([a3a8ea6](https://github.com/sudosapient-labs/project-tracker/commit/a3a8ea6a7b0de28228244fcbf7789ab1d00029b3))
* show and enter every time on each person's own clock ([#44](https://github.com/sudosapient-labs/project-tracker/issues/44)) ([fc130f8](https://github.com/sudosapient-labs/project-tracker/commit/fc130f8b6cda0070b490421d175e128858867d1a))
* **slack-bot:** close the holes found in the audit ([#28](https://github.com/sudosapient-labs/project-tracker/issues/28)) ([252b52d](https://github.com/sudosapient-labs/project-tracker/commit/252b52d051806dec2a0ff0349c2f88c046ffb103))
* **slack-bot:** give the bot its own Railway config so it builds its own image ([#37](https://github.com/sudosapient-labs/project-tracker/issues/37)) ([ada5406](https://github.com/sudosapient-labs/project-tracker/commit/ada540685d9fcd92daba3409781f55c11aec0d6c))
* stop lost edits, lost confirmations and wrong access found in the state machine audit ([#43](https://github.com/sudosapient-labs/project-tracker/issues/43)) ([4c198c5](https://github.com/sudosapient-labs/project-tracker/commit/4c198c5b5585501418dfad1fea7626d44c28fc34))
