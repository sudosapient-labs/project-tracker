/* Which project a Slack channel is linked to. The tracker keeps the link (a project's slackChannel,
   set in the app's Project settings, the API, MCP, the CLI or `/sudo project`), and a channel is
   linked to at most one project, so a channel always means one project.

   Links made with `/sudo project` before the tracker kept them are in the bot's own `channels`
   table. moveOldLinks() copies them into the tracker when the bot starts; one the tracker refuses
   (the bot can't edit that project, say) stays in the table and keeps working, unless its project
   has been linked to another channel in the tracker since, which wins. */
import { SLACK_CHANNEL } from '@sudosapient/client/values';

const seg = ref => encodeURIComponent(String(ref).trim());

/* The key of the project `channel` is linked to, or null. */
export async function channelProject(dir, store, channel) {
  const projects = await dir.projects();
  const linked = projects.find(p => p.slackChannel === channel);
  if (linked) return linked.key;
  const old = store.channelProject(channel);
  return old && !projects.find(p => p.key === old)?.slackChannel ? old : null;
}

/* Link `channel` to `project` (an /api/v1 project; null unlinks it) in the tracker, with `api`.
   The project's link to another channel moves here, and whatever project the channel was linked to
   lets it go. Returns the channel the project was linked to before, if another. */
export async function linkChannel({ api, dir, store }, channel, project) {
  const projects = await dir.projects();
  const current = projects.find(p => p.slackChannel === channel);
  try {
    if (current && current.id !== project?.id) await api.patch(`/projects/${seg(current.key)}`, { slackChannel: null });
    if (project && project.slackChannel !== channel) await api.patch(`/projects/${seg(project.key)}`, { slackChannel: channel });
  } finally {
    dir.refresh();
  }
  store.setChannelProject(channel, null);
  return project?.slackChannel && project.slackChannel !== channel ? project.slackChannel : null;
}

/* Copy the links in the bot's `channels` table into the tracker, with the bot's own key. A channel
   whose alerts were off keeps them off (a link in the tracker turns them on). */
export async function moveOldLinks({ api, dir, store, log = console }) {
  for (const { channel, project: key } of store.channelLinks()) {
    // Not the terminal chat's stand-in channel (chat.js).
    if (!SLACK_CHANNEL.test(channel)) continue;
    try {
      const projects = await dir.projects();
      const p = projects.find(x => x.key === key);
      if (!p) continue;
      const other = projects.find(x => x.slackChannel === channel);
      if (p.slackChannel || other) {
        // The tracker has its own link for one of them now, and that's the one that counts.
        if (p.slackChannel !== channel) log.info(`Channel ${channel} was linked to ${key} with /sudo project; the tracker's links replace it.`);
        store.setChannelProject(channel, null);
        continue;
      }
      if (!store.alertsOf(channel)) store.setAlerts(channel, p.key, 'moved', Date.now(), { off: true });
      await linkChannel({ api, dir, store }, channel, p);
      log.info(`Moved the link from channel ${channel} to ${p.key} into the tracker.`);
    } catch (e) {
      log.warn(`Couldn't move the link from channel ${channel} to ${key} into the tracker; it keeps working from here.`, e?.message || e);
    }
  }
}
