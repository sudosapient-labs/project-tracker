# Sudo Tracker roadmap

Where the Slack agent is going, and how the current design leaves room for it. The aim is a
teammate in Slack that keeps work moving, like a good project manager. It files and updates work
when asked (today), follows up when work stalls, reports with charts, and notices work the team
has discussed but nobody has filed.

## Principles that carry through every phase

- **A separate service.** It talks to the tracker only through `/api/v1` (and MCP for other
  sources). Anything it needs from the tracker becomes a public API feature, not a back door.
- **The bot acts as the person who asked.** Every request someone makes runs in the tracker as them
  (Sudo-Acting-For), so the server checks their access; changes are theirs, "via Slack". Proactive
  work (alerts, reminders, follow-ups) is the bot's own, as its bot member.
- **Writes that change existing work wait for a human by default.** Proactive suggestions are
  always suggestions (buttons), never silent changes.
- **Other people's text is data.** Slack threads, task text and Sudopedia pages are fenced as
  untrusted in every prompt.
- **New abilities are new tools, skills and jobs.** A tool is a LangChain tool in `src/tools*.js`.
  A skill is a Markdown file in `src/skills/`. A job (phase 2 onward) is a scheduled LangGraph run.
  The Slack layer and the agent don't change shape.

## Phase 1: agent in Slack (done)

The [README](README.md) describes what it does today:

- `@mention` and DMs run the agent, which files, updates, links and answers.
- Changes to existing tasks wait for Confirm and Cancel buttons.
- Task cards come with action buttons.
- `/sudo` covers new, my, search, project, link and guidance.
- A "Create task" message shortcut opens a prefilled modal.
- Pasted task and project links get previews.
- Each Slack user is mapped to a tracker member.
- Guidance can be set for the workspace or a channel.
- Skills are Markdown files.
- Read-only MCP sources can be added, for Sudopedia.

## Phase 2: the rest of Linear's Slack integration

- **Synced threads.** For a task linked to a thread, new Slack replies become task comments, and
  tracker comments and status changes post back into the thread. Thread links are already
  stored (`threads` table). The tracker has webhooks (docs/api.md), but the bot runs without a public address, so the first version polls
  `GET /tasks?updatedSince=` and each linked task's comments every minute. Webhooks can replace polling
  once the bot has an address to receive them.
- **Personal notifications as DMs.** Assignments, mentions and due-date reminders go to the
  person's Slack, following their notification preferences, as a "Slack" channel next to Email and
  Push. This needs a notifications feed or webhooks from the tracker (#6).
- **Project channels.** `/sudo project WEB` links a channel to a project, and `/sudo alerts on`
  posts each new task and change there (read from the project's activity every 30 seconds). Next:
  a per-channel choice of events, and posting at once when the tracker has webhooks (#6).
- **Issue keys in messages.** `WEB-12` mentioned anywhere in a channel the bot is in gets a
  compact card, at most once an hour per task per channel, like Linear. This is opt-in per
  channel, because it means reading every message (`channels:history`).
- **App Home.** "My work" (due soon, overdue, in progress) with the same card buttons.
- **Intake (like Linear Asks).** A 🎫 reaction or a DM files a request into a project's backlog
  for people without tracker accounts. The requester gets updates in their thread.
- **Templates** per channel, for title prefixes, labels and description sections.
- **Files.** Slack attachments become task attachments once the API takes files (#6).

## Phase 3: a manager in Slack

- **Daily work reminder.** Each morning, in each person's time zone, they get a DM with what's
  due today, what's overdue and what's in progress, plus a prompt: "Anything to update?". Their
  reply is read by the agent and turned into comments and status changes on the right tasks, with
  Confirm as usual. It can also post to `#daily-work` as that day's thread, the team's existing
  convention.
- **Follow-ups.**
  - When a task has gone quiet (no activity for N days, past due, or stuck in review), the bot
    asks the assignee in the task's Slack thread or a DM.
  - It records that it asked as a comment on the task ("Asked Ada for an update on 8 Nov"), so
    the tracker shows the chase.
  - If nothing changes after a second nudge, it tells the project lead.
- **Weekly project digest** in each project channel: what was done, what slipped, what's next.
- **Design.**
  - A scheduler (`src/jobs/`) runs each job as a LangGraph graph with its own checkpoints. Jobs
    use the same tools as the agent, as the bot, with no requester.
  - Nudges are stored (`nudges` table) to enforce quiet hours, per-person opt-out (`/sudo
reminders off`) and limits ("never nudge the same task twice in 2 days").
  - Admins set cadence and thresholds with `/sudo guidance` or settings.

## Phase 4: charts

- **Native charts (started).** The agent's `show_card` tool draws Slack's own
  `data_visualization` charts (pie, bar, line, area) and `data_table` tables in a card under the
  reply, through json-render (see the README's "Cards"). That covers status breakdown and workload
  per person today, with no image rendering, uploads or `files:write`. Slack's limits are 2 charts
  per message, 20 points, 12 series or segments, 20-character labels and 50-character titles.
- **What's left:** the data for the time-based charts: burn-down for a project or milestone,
  overdue trend, and throughput per week (from `completedAt`). Each needs a tool that returns
  counts per day or week, plus a charts skill covering when to use which chart.
- **Images only if needed.** The earlier plan (a `make_chart` tool rendering Vega-Lite to PNG with
  `vega` + `@resvg/resvg-js`, uploaded with `files.uploadV2`) is only worth it for charts Slack's
  block can't draw, such as more than 20 points or annotations.
- Charts in the weekly digest (phase 3), as cards.

## Phase 5: Sudopedia, the team's memory

- **Grounded answers (works today).** Set `SLACK_BOT_MCP_SERVERS` to Sudopedia's MCP
  endpoint (`uv run sudopedia mcp --http`, port 8765 on the tailnet), allow `get_context`, `search`
  and `read`, and the agent can answer "what did the client say about the launch date" with
  citations. It can also enrich new tasks with project context. Sudopedia has no authentication
  yet, so the bot must run inside the tailnet.
- **A skill** for when to consult Sudopedia (client and project questions, before filing work
  for a client), and how to cite it ("per the 3 Nov call with Audesy").
- **Issue suggestions.**
  - A job reads what Sudopedia learned per project since its last run (new or changed claims),
    asks the agent whether any of it implies untracked work, and searches the tracker for
    duplicates.
  - It posts suggestions to the project's channel with **Create task** and **Dismiss** buttons.
    Dismissals are remembered so the same claim isn't suggested twice.
  - Sudopedia never posts anywhere by design, so the bot is the one that speaks.
  - This needs a "changes since" query on Sudopedia's API or MCP, which it doesn't have yet.

## Platform work along the way

- **Delegated access.**
  - The bot checks the requester's access itself (the app's `projectLevel` on `/api/v1`'s
    projects, share-dialog levels included), while the tracker enforces only the bot's own key.
  - An OAuth app or an "act for member" grant on the bot's key (#6) would have the tracker enforce
    the requester's access too, with Activity showing "Sudo Tracker for Ada".
- **Webhooks** (#6) replace polling for synced threads, notifications and project channels.
- **Evals.**
  - A set of real (anonymised) threads with the tasks a good PM would file, run on every prompt
    or skill change, scored for project, title, assignee and dates, and for not filing
    duplicates.
  - Turn on LangSmith tracing (`LANGSMITH_TRACING=true`) to inspect runs.
- **More than one instance.** Move the store and checkpoints to Postgres (LangGraph has a
  Postgres checkpointer) so the bot can run highly available.
- **Pruning.** Drop checkpoints, cursors and confirmations of conversations idle for weeks.
- **Context size.** Add LangChain's summarization middleware for long DM conversations and very
  long threads.
