# The generated wiki (OpenWiki)

`openwiki/` is a wiki of this repository written by [OpenWiki](https://github.com/langchain-ai/openwiki) from the
source and tests: start at [openwiki/quickstart.md](../openwiki/quickstart.md). It explains how the code works
today. The hand-written docs in `docs/` stay the place for decisions and procedures, and the code is right when
either disagrees with it.

| File                                                         | What it is                                                                                            | Edit by hand? |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------- |
| `openwiki/INSTRUCTIONS.md`                                   | The brief: which pages exist and what each must cover                                                 | Yes           |
| `.openwikiignore`                                            | Paths OpenWiki must not read                                                                          | Yes           |
| `.openwiki.json`                                             | Where the wiki lives                                                                                  | No            |
| `openwiki/**/*.md`                                           | The pages                                                                                             | No            |
| `openwiki/.claims/`                                          | For each page, the facts it states and the source lines that support them, with a hash of those lines | No            |
| `openwiki/.page-manifest.json`, `openwiki/.last-update.json` | A hash of each page, and the commit it was last checked against                                       | No            |

Each page's hash is recorded, which is why Prettier skips the folder. To correct a page, fix the code or the brief
and run an update that says what's wrong.

## Update it

Nothing runs on a schedule: run it after a change that alters behaviour, the schema, a route or a setting, and put
the result in a pull request.

```bash
npm install -g openwiki@0.11.0
export OPENWIKI_PROVIDER=anthropic OPENWIKI_MODEL_ID=claude-opus-5-6
export ANTHROPIC_API_KEY=…      # and ANTHROPIC_BASE_URL when you go through a gateway
export OPENWIKI_PAGE_CONCURRENCY=4 OPENWIKI_TELEMETRY_DISABLED=1

openwiki --update -p            # pages whose source changed since the last run
openwiki --update -p "In openwiki/database/workspace-tables.md, …"   # or say what to correct
```

- `-p` prints the result and exits, which suits scripts and CI. Plain `openwiki` (the chat) needs a real terminal.
- Each run also keeps the `OPENWIKI` block in `AGENTS.md` up to date, so don't edit inside it.
- It compares the repository with the commit in `openwiki/.last-update.json` and rechecks every claim whose source
  lines changed, so an update with nothing to do costs nothing.
- An interrupted run leaves `openwiki/.run.json`. Run the same command again to carry on; don't commit that file.
- Don't use `openwiki --init` for this: it writes every page again from nothing, and adds a scheduled GitHub
  workflow (`.github/workflows/openwiki-update.yml`) that needs an API key secret this repository doesn't have.
- Review the result like code. For the database pages, compare with the files in `server/migrations/`.
