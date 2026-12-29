---
type: operations guide
title: CI and releases
description: How pull requests are checked, how dev and prod branches flow, and how release-please versions the app and publishes the npm packages. Covers failure modes and what the repository cannot prove.
tags: [ci, releases, github-actions, release-please, npm, operations]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-22d03a54ca65a8e3305dad24
    resource: repo://.editorconfig
  - id: openwiki-source-3c099d9af7cba6b30d6eaf07
    resource: repo://.gitattributes
  - id: openwiki-source-a498d12b0fe420504dc2f1dd
    resource: repo://.github/actions/setup/action.yml
  - id: openwiki-source-79b37831c9c81206da1d88ec
    resource: repo://.github/dependabot.yml
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-46fa34397e41ebf7491c7359
    resource: repo://.github/workflows/release-please.yml
  - id: openwiki-source-7c03237a6b57ffb3e526a51b
    resource: repo://.nvmrc
  - id: openwiki-source-f235d856bed1fd44853c5195
    resource: repo://.prettierignore
  - id: openwiki-source-e9146e148376fdf6f6f74f04
    resource: repo://.prettierrc.json
  - id: openwiki-source-5e59f90a38f5bdf9ed76984b
    resource: repo://.release-please-manifest.json
  - id: openwiki-source-117684dcb27da584db2e0329
    resource: repo://apps/android/README.md
  - id: openwiki-source-0e05d5b67384bcb69946333b
    resource: repo://apps/android/twa-manifest.json
  - id: openwiki-source-711af934117be9e78eb01aef
    resource: repo://docs/ci-and-releases.md
  - id: openwiki-source-16b97cbfa50dd2e922fba80e
    resource: repo://docs/openwiki.md
  - id: openwiki-source-276795f6d5ad19adb078c64e
    resource: repo://eslint.config.js
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4b6964316e286cec163caaab
    resource: repo://packages/cli/test/cli.test.js
  - id: openwiki-source-426a14e490211d4888dc1a71
    resource: repo://packages/mcp/test/mcp.test.js
  - id: openwiki-source-de016790dc10c8a3cbc1625d
    resource: repo://packages/slack-bot/Dockerfile
  - id: openwiki-source-838775db970f8e98c97bcd00
    resource: repo://packages/slack-bot/package.json
  - id: openwiki-source-ebee4a6bd315dc1dfbba354d
    resource: repo://playwright.config.js
  - id: openwiki-source-482fa4ca84f42b04ba025fc1
    resource: repo://release-please-config.json
  - id: openwiki-source-98d5ddb014a0fd4d678f6f2a
    resource: repo://tsconfig.json
  - id: openwiki-source-1f12f4f91f4aafb3dd101d62
    resource: repo://vitest.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# CI and releases

GitHub Actions checks every pull request and every push to `dev` or `prod`. On `prod`, release-please also maintains a release PR; merging it creates tags and GitHub releases, and publishes any released npm packages. No workflow deploys the app: Railway does that on its own (see [Deployment and backups](deployment-and-backups.md)).

The workflows are the authority here. [docs/ci-and-releases.md](../../docs/ci-and-releases.md) holds the team's process and one-time setup; differences are listed [below](#where-the-docs-differ).

## Branches

| Branch | Documented role | Automation in this repository |
| --- | --- | --- |
| `dev` | staging | CI |
| `prod` | production | CI and the Release workflow |

According to [the docs](../../docs/ci-and-releases.md#branches), every push to `dev` deploys to `staging`, a separate Railway environment with its own volume, database and secrets.

The documented process is:

1. Cut a short-lived branch from `dev` and squash-merge it back through a PR. The PR title becomes the commit.
2. Test on staging.
3. Merge `dev` into `prod` with a **merge commit**, not a squash, so release-please sees each Conventional Commit.
4. After an urgent fix made directly on `prod`, merge `prod` back into `dev`.

## Pull request checks

[ci.yml](../../.github/workflows/ci.yml) runs these jobs in parallel, except that `e2e` waits for `build` and `ci-ok` waits for everything.

| Job | What it proves |
| --- | --- |
| `lint` | `pnpm lint` and `pnpm format:check` pass |
| `typecheck` | `pnpm typecheck` passes; only files starting with `// @ts-check` are checked |
| `test` | `pnpm test` (Vitest) passes for the root and package tests |
| `build` | `pnpm build` succeeds; `dist/` is uploaded for `e2e` |
| `e2e` | Playwright's desktop journeys, then its phone checks, pass in Chromium against that same `dist/`; traces are uploaded on failure |
| `docker` | Both images build, the app image answers `/api/health` within about 60 attempts, and the Slack bot image can import its code |
| `pr-title` | The PR title is a Conventional Commit; skipped on pushes |
| `ci-ok` | No job above failed or was cancelled; skipped jobs are accepted |

`ci-ok` is designed to be the single required check. A newer push to a PR cancels its previous run. Pushes to `dev` and `prod` are grouped by commit and never cancelled, so each commit gets a result.

Most jobs share the [setup action](../../.github/actions/setup/action.yml): Node from `.nvmrc` (24), pnpm with a dependency cache, and a frozen-lockfile install.

The `lint` job's rules, and the settings that keep files in line with them, are at the repository root:

| File | What it sets |
| --- | --- |
| [eslint.config.js](../../eslint.config.js) | ESLint's recommended rules, with browser, Node or service worker globals by path; skips build output and the generated Android project |
| [.prettierrc.json](../../.prettierrc.json) | Prettier style: 160 columns, single quotes, trailing commas, no parentheses around a lone arrow parameter |
| [.prettierignore](../../.prettierignore) | What Prettier skips: build output, the lockfile, changelogs, the generated Android project and `openwiki/` |
| [.editorconfig](../../.editorconfig) | Editor defaults: UTF-8, LF, two-space indents |
| [.gitattributes](../../.gitattributes) | Git checks text out with LF, except `.bat` files, which get CRLF |

CI never builds or tests the Android app in `apps/android`. The lint and format gates cover only the files there outside the generated project.

To check locally, run the commands in the [PR template](../../.github/pull_request_template.md): `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm test:e2e`. The last one builds first. These do not cover the `docker` job. See [Testing](../testing/testing.md) for the suites.

## Versioning

[release-please-config.json](../../release-please-config.json) defines five components, each with its own version in [.release-please-manifest.json](../../.release-please-manifest.json).

| Component | Tag | Published to npm |
| --- | --- | --- |
| App (`.`) | `vX.Y.Z` | No |
| `packages/client` | `client-vX.Y.Z` | `@sudosapient/client` |
| `packages/cli` | `cli-vX.Y.Z` | `@sudosapient/cli` |
| `packages/mcp` | `mcp-vX.Y.Z` | `@sudosapient/mcp` |
| `packages/slack-bot` | `slack-bot-vX.Y.Z` | No, private |

- `fix:` gives a patch release and `feat:` a minor one. Breaking changes give a minor release below 1.0 and a major one after.
- The app ignores commits that touch only `packages/` or `apps/`, so Android-only changes do not release it.
- The Android app is not a release-please component. Its version is `appVersionCode` and `appVersion` in [apps/android/twa-manifest.json](../../apps/android/twa-manifest.json), raised by hand for each APK handed out; see [Ship an update](../../apps/android/README.md#ship-an-update).
- The CLI and MCP versions are also constants in source, marked `x-release-please-version`. release-please bumps them, and tests fail if they differ from `package.json`.

## Release and publish flow

[release-please.yml](../../.github/workflows/release-please.yml) runs on every push to `prod`.

```mermaid
flowchart TD
  P["Push to prod"] --> R["release-please"]
  R -->|"unreleased changes"| PR["Open or update release PR"]
  PR -->|"merged, which is a push"| P
  R -->|"release PR was merged"| T["Tags and GitHub releases"]
  T --> Q{"Any path under packages?"}
  Q -->|"no"| D["Done"]
  Q -->|"yes"| C["check-npm"]
  Q -->|"yes"| K["pack-npm"]
  C --> N["publish-npm"]
  K --> N
```

*From a push to `prod` through the release PR to npm.*

| Job | Isolation | Work |
| --- | --- | --- |
| `check-npm` | Read-only, no dependency cache | Installs, then lints, type-checks and tests again |
| `pack-npm` | Read-only, installs nothing | Runs `pnpm pack`, resolving `workspace:*` to real versions |
| `publish-npm` | Only job with `id-token: write`; no checkout or install | Publishes the tarballs with provenance, `client` first |

This split keeps dependency code away from both the published tarballs and the publishing identity. Publishing uses npm trusted publishing (OIDC), so the workflow uses no npm token. npm authorizes the workflow by filename, so keep `npm publish` in `release-please.yml`. Also keep each package's `repository.url`, which npm checks according to the docs.

For what the packages do, see [Client and CLI](../integrations/client-and-cli.md).

## When a release goes wrong

- **Publish failed:** re-run `publish-npm`. Its tarballs are kept for 7 days, and versions already on npm are skipped.
- **Slack bot released alone:** the npm jobs still start because its path is under `packages/`. `pack-npm` has nothing to pack, so its artifact upload fails and the Release run goes red.
- **App deploy held back:** the docs say Railway's "Wait for CI" can wait on the Release workflow too. Release the app and packages separately where practical, or fix the failed publish.
- **No checks on the release PR:** PRs opened with `GITHUB_TOKEN` do not start CI. Set `RELEASE_PLEASE_TOKEN` to change that.
- **First publish of a new package:** it must be done by hand before a trusted publisher can be attached. Follow the [one-time npm setup](../../docs/ci-and-releases.md#one-time-npm-setup).

## Scheduled automation

**Dependabot** checks npm, GitHub Actions and Docker weekly. npm minor and patch updates are grouped, and npm has a limit of five open PRs. Its Docker entry covers only the root directory, so the base image in [the Slack bot's Dockerfile](../../packages/slack-bot/Dockerfile) is not covered and needs updating by hand. Workflow actions are pinned to commit SHAs.

This wiki is not on a schedule: it is updated by hand, as [docs/openwiki.md](../../docs/openwiki.md#update-it) describes.

## Secrets

The workflows use only these two:

| Name | Used for |
| --- | --- |
| `GITHUB_TOKEN` | PR title check; release-please fallback |
| `RELEASE_PLEASE_TOKEN` | Optional; lets release PRs start CI |

## Where the docs differ

- The docs' CI diagram and job table omit `docker`, which `ci-ok` requires.
- The docs say the release PR changes only `package.json` and `CHANGELOG.md`; the configuration also has it update the manifest and the CLI and MCP version constants.

## What the repository cannot prove

Check these in the relevant service's settings:

- **GitHub:** whether branch protection or rulesets exist, whether `ci-ok` is required, and which merge methods are allowed. The docs describe protection as "by convention for now".
- **GitHub:** whether Actions may create PRs, which secrets are set, and whether the `npm` environment is limited to `prod` without reviewers.
- **npm:** the trusted publisher settings and which versions are live.
- **Railway:** the staging environment, the branch triggers and "Wait for CI".
