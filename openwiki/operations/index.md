# Files

- [CI and releases](ci-and-releases.md) - How pull requests are checked, how dev and prod branches flow, and how release-please versions the app and publishes the npm packages. Covers failure modes and what the repository cannot prove.
- [Configuration](configuration.md) - Environment variables read by the server, web build, CLI, MCP server and Slack bot, with defaults, effects and what fails when a value is wrong.
- [Deployment and backups](deployment-and-backups.md) - How the Docker image starts, stores data, reports health, logs and shuts down, how to deploy the Slack bot, what Railway settings exist only in docs, and how to back up and restore the database and uploads.
