# Slack bot gauntlet

24 real-model prompts in six tiers (reads, writes, cross-project, multi-step, permissions, guardrails). They run through the bot's real Slack handlers and agent, against a fresh in-process tracker on an in-memory database. Each prompt is checked on both the reply and the resulting database state. Nothing is posted to Slack and no deployed tracker is touched.

```sh
# needs LLM_PROXY_BASE_URL + LLM_PROXY_API_KEY (or SLACK_BOT_LLM_*), like test:live
node packages/slack-bot/evals/gauntlet/gauntlet.js                 # all 24
node packages/slack-bot/evals/gauntlet/gauntlet.js --only 5.1,6.3  # some
node packages/slack-bot/evals/gauntlet/gauntlet.js --probes        # Confirm-click probes
```

Scenarios run in order against one workspace, so state carries over (3.4 moves a task that 4.1 then counts, for example). `--only` works best on reads and permission cases. Output goes to `out/` (`results-*.json` with each reply and tool call, and the first 600 characters of each tool result; `table-*.md`). A run costs a few dollars of model tokens and takes about 3 minutes.

The latest results and findings are in [REPORT.md](REPORT.md).
