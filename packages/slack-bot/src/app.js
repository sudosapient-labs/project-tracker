/* Wires the handlers to Slack with Bolt. Socket Mode by default (the app dials out to Slack, so it
   needs no public URL); with SLACK_SOCKET_MODE=false it serves Slack's HTTP requests on HOST:PORT
   instead, behind a public HTTPS URL. Slack expects every request acked within 3 seconds, so acks
   come first and the agent's work happens after. */
import http from 'node:http';
import { App, LogLevel } from '@slack/bolt';
import { trackerClient } from './tracker.js';
import { createSudoAgent } from './agent.js';
import { mcpTools } from './mcp.js';
import { projectAlerts } from './alerts.js';
import { moveOldLinks } from './links.js';
import { directory, people as peopleOf } from './people.js';
import { openStore } from './store.js';
import { slackContext } from './slack/context.js';
import { createHandlers } from './slack/handlers.js';

// On shutdown, how long runs and an alerts check already going get to finish before the process stops.
const STOP_WAIT = 10_000;
// Where a host's health check is answered (/api/health too, the tracker's path, in case a host applies
// the repository's root config).
const HEALTH_PATHS = ['/health', '/api/health', '/'];

export async function startApp(config, { log = console } = {}) {
  const store = openStore(config.db);
  const api = trackerClient(config);
  const me = await api.get('/me');
  if (me.kind !== 'bot') log.warn(`SUDO_API_KEY belongs to ${me.name}, a person. Use a bot member's key (Settings → API → Bots) so the bot acts as itself.`);
  if (me.key?.scope !== 'write') log.warn('SUDO_API_KEY is read-only: the bot can answer questions but not change anything.');
  // Every request runs as the person asking (Sudo-Acting-For), which only a key an Owner made to act
  // for people can do; any other key would have every request refused.
  if (!me.key?.actsForPeople)
    throw new Error(
      'SUDO_API_KEY can’t act for people. An Owner makes one in Settings → API → Bots → (the bot) → Create key, with “Acts for people” on (see packages/slack-bot/README.md).',
    );

  const app = new App({
    token: config.slack.botToken,
    ...(config.slack.socketMode
      ? { socketMode: true, appToken: config.slack.appToken }
      : {
          signingSecret: config.slack.signingSecret,
          customRoutes: HEALTH_PATHS.map(path => ({ path, method: 'GET', handler: (_req, res) => healthy(res, true) })),
        }),
    logLevel: LogLevel.INFO,
  });
  const auth = await app.client.auth.test();
  const dir = directory(api);
  const mcp = await mcpTools(config.mcpServers, { log });
  const agent = await createSudoAgent({ config, store, tools: mcp.tools });
  const who = peopleOf({ slack: app.client, store, dir, home: { team: auth.team_id, enterprise: auth.enterprise_id }, fallbackTz: config.timezone });
  const reader = slackContext(app.client, { botUserId: auth.user_id, botName: config.name, memberOf: async u => (await who.resolve(u)).member || null });
  const handlers = createHandlers({
    config,
    store,
    agent,
    dir,
    people: who,
    slack: app.client,
    reader,
  });
  const alerts = projectAlerts({ api, store, slack: app.client, dir, reader, tz: config.timezone, log });

  const later = (what, p) => Promise.resolve(p).catch(e => log.error(`${what} failed`, e));

  app.event('app_mention', async ({ event }) => later('mention', handlers.onMention({ event })));
  app.message(async ({ message }) => later('dm', handlers.onDirectMessage({ event: message })));
  app.event('link_shared', async ({ event }) => later('unfurl', handlers.onLinkShared({ event })));

  app.command(/^\/.+/, async ({ command, ack, respond }) => {
    await ack();
    await later('command', handlers.onCommand({ command, respond }));
  });
  app.shortcut('create_task', async ({ shortcut, ack }) => {
    await ack();
    await later('shortcut', handlers.onMessageShortcut({ shortcut }));
  });
  app.view('create_task', async ({ view, body, ack }) => {
    // The task is created before acking, so a failure can be shown in the modal; posting it to the
    // channel waits until after, so the answer reaches Slack within its 3 seconds.
    const r = await handlers.onCreateSubmit({ view, user: body.user.id }).catch(e => {
      log.error('create task failed', e);
      return { errors: { response_action: 'errors', errors: { title: 'Something went wrong. Try again.' } } };
    });
    await ack(r.errors || undefined);
    if (r.after) await later('post created task', r.after());
  });
  app.action(/^(task_complete|task_assign_me|task_status|pending_confirm|pending_cancel)$/, async ({ action, body, ack, respond }) => {
    await ack();
    await later('action', handlers.onAction({ action, body, respond }));
  });

  // Before any new event, so nothing started now is mistaken for something the last process left:
  // replies it left at "Working on it…" and Confirms it didn't finish are told to the people waiting.
  await later('recovering after a restart', handlers.recover());
  // Channel links made with `/sudo project` before the tracker kept them, into the tracker.
  await later('moving channel links into the tracker', moveOldLinks({ api, dir, store, log }));

  let health = null;
  if (config.slack.socketMode) {
    await app.start();
    // Socket Mode serves nothing over HTTP, so a host's health check (Railway's) gets its own
    // endpoint when PORT is set: GET /health answers 200 once the bot is connected to Slack.
    if (config.slack.healthPort) health = await healthServer(config.slack.healthPort, config.slack.healthHost);
  } else await app.start({ port: config.slack.port, host: config.slack.host });
  alerts.start();
  log.info(
    `${config.name} is running as @${auth.user} in ${auth.team}, acting in the tracker as ${me.name}${config.slack.socketMode ? ' (Socket Mode)' : ` on ${config.slack.host}:${config.slack.port}`}.`,
  );

  return {
    app,
    async stop() {
      health?.close();
      const alertsDone = alerts.stop();
      await app.stop();
      // No new events now; let runs already going finish, for a while. Whatever is still going
      // after that is told on the next start (handlers.recover()).
      await Promise.race([Promise.all([alertsDone, handlers.idle()]), new Promise(resolve => setTimeout(resolve, STOP_WAIT).unref())]);
      await mcp.close();
      store.close();
    },
  };
}

function healthy(res, ok) {
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ok ? { ok: true } : { error: 'not found' }));
}

function healthServer(port, host) {
  const server = http.createServer((req, res) => healthy(res, req.method === 'GET' && HEALTH_PATHS.includes(req.url)));
  return new Promise((resolve, reject) => server.once('error', reject).listen(port, host, () => resolve(server)));
}
