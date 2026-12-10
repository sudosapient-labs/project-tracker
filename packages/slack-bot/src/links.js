/* Which project a Slack channel is linked to. The tracker keeps the link (a project's slackChannel,
   set in the app's Project settings, the API, MCP, the CLI or `/sudo project`), and a channel is
   linked to at most one project, so a channel always means one project.

   Links made with `/sudo project` before the tracker kept them are in the bot's own `channels`
   table. moveOldLinks() offers each to the tracker once, when the bot starts. One the tracker can't
   take (the bot can't edit that project, or the project already has a channel there: the table
   let several channels share a project) stays in the table and keeps working, until the channel is
   linked in the tracker or `/sudo project` changes it there. */
import { SLACK_CHANNEL } from '@sudosapient/client/values';

const seg = ref => encodeURIComponent(String(ref).trim());

/* The key of the project `channel` is linked to, or null. */
export async function channelProject(dir, store, channel) {
  const linked = (await dir.projects()).find(p => p.slackChannel === channel);
  return linked ? linked.key : store.channelProject(channel);
}

/* Link `channel` to `project` (an /api/v1 project; null unlinks it) in the tracker, with `api`.
   The project's link to another channel moves here, and whatever project the channel was linked to
   lets it go (and gets it back if the new link fails). Returns the channel the project was linked
   to before, if another. */
export async function linkChannel({ api, dir, store }, channel, project) {
  const current = (await dir.projects()).find(p => p.slackChannel === channel);
  const released = current && current.id !== project?.id;
  try {
    if (released) await api.patch(`/projects/${seg(current.key)}`, { slackChannel: null });
    if (project && project.slackChannel !== channel) await api.patch(`/projects/${seg(project.key)}`, { slackChannel: channel });
  } catch (e) {
    if (released) await api.patch(`/projects/${seg(current.key)}`, { slackChannel: channel }).catch(() => {});
    throw e;
  } finally {
    dir.refresh();
  }
  store.setChannelProject(channel, null);
  return project?.slackChannel && project.slackChannel !== channel ? project.slackChannel : null;
}

/* Offer the links in the bot's `channels` table to the tracker, once each, with the bot's own key.
   A channel whose alerts were off keeps them off (a link in the tracker turns them on). */
export async function moveOldLinks({ api, dir, store, log = console }) {
  for (const { channel, project: key, kept } of store.channelLinks()) {
    // Not the terminal chat's stand-in channel (chat.js), nor one offered before.
    if (kept || !SLACK_CHANNEL.test(channel)) continue;
    try {
      const projects = await dir.projects();
      const p = projects.find(x => x.key === key);
      const taken = projects.find(x => x.slackChannel === channel);
      if (taken) {
        // Linked in the tracker since, which is the link that counts.
        store.setChannelProject(channel, null);
        continue;
      }
      if (!p) throw new Error(`the bot can't open ${key}`);
      if (p.slackChannel) throw new Error(`${key} is already linked to channel ${p.slackChannel}`);
      if (!store.alertsOf(channel)) store.setAlerts(channel, p.key, 'moved', Date.now(), { off: true });
      await linkChannel({ api, dir, store }, channel, p);
      log.info(`Moved the link from channel ${channel} to ${p.key} into the tracker.`);
    } catch (e) {
      store.keepChannelLink(channel);
      log.warn(`Kept the link from channel ${channel} to ${key} in the bot, not the tracker: ${e?.message || e}`);
    }
  }
}
