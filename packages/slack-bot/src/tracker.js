/* Every tracker client the bot makes: the bot's key, a label for Activity ("Ada via Slack"), the
   person it acts for (`actingFor`, a member id, sent as Sudo-Acting-For: the tracker then runs the
   request as them, with their own access; left out, as the bot itself, for its own jobs), and
   the time zone of the person it's for (clock.js; config.timezone, the fallback, when none is
   given), which the tools, including the MCP ones, read dates and times on. useTimeZone also has the
   client send it as Sudo-Time-Zone, so what the tracker words itself (history, events) is on that
   clock too, not the bot member's. Its timed starts and dues name the zone ('2026-11-20 17:00
   GMT+4'), since what the model reads it may say in a channel, to people on other clocks. One
   client per request, so two people's requests running at once never share a clock. Dates follow
   @sudosapient/client/dates. Every call gives up after TRACKER_TIMEOUT, so a tracker that doesn't
   answer can't hold a conversation, the alerts or a shutdown. */
import { createClient } from '@sudosapient/client';
import { useTimeZone } from '@sudosapient/mcp/tools';

const TRACKER_TIMEOUT = 20_000;

export const trackerClient = (config, { client = 'Slack', fetch = globalThis.fetch, tz, actingFor = null } = {}) => {
  const timed = (url, init = {}) => fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(TRACKER_TIMEOUT) });
  return useTimeZone(createClient({ url: config.tracker.url, key: config.tracker.key, client, actingFor, fetch: timed }), tz || config.timezone, {
    zoneNames: true,
  });
};
