/* What the agent reads from Slack: the thread (or DM) so far as a plain transcript with people's
   names, the channel, and a permalink to cite in tasks. Lookups of names are cached for the life of
   the process, of channels for CHANNEL_TTL: a private one can be made public. */

const MAX_MESSAGES = 60;
const MAX_CHARS = 2000;
const CHANNEL_TTL = 60_000;
// Slack sends a thread oldest first, so its latest messages are on the last page. 200 a page is what
// Slack recommends at most; past this many pages the rest is left out, and the transcript says so.
const PAGE = 200;
const MAX_PAGES = 20;

/* `memberOf(slackUser)`: the tracker member a Slack account is (people.js resolve: their verified
   Slack email, or a link an admin made), or null. With it, a mention reads as that member, so
   "assign this to @anson" names exactly who, without guessing from a display name. */
export function slackContext(slack, { botUserId, botName, memberOf = null }) {
  const names = new Map();
  const channels = new Map();

  async function nameOf(user) {
    if (!user) return 'someone';
    if (user === botUserId) return botName;
    if (!names.has(user))
      names.set(
        user,
        slack.users
          .info({ user })
          .then(r => r.user?.real_name || r.user?.profile?.display_name || r.user?.name || user)
          .catch(() => user),
      );
    return names.get(user);
  }

  /* A mention as the agent reads it: `@Ada Lovelace (member m123)` for someone matched to a tracker
     member, `@Ada (no tracker account)` for someone who isn't, plain `@Ada` without `memberOf`. */
  async function mentionOf(user) {
    if (!memberOf) return `@${await nameOf(user)}`;
    const m = await Promise.resolve(memberOf(user)).catch(() => null);
    return m ? `@${m.name} (member ${m.id})` : `@${await nameOf(user)} (no tracker account)`;
  }

  /* <@U123> → @Ada (mentionOf), <https://x|text> → text (https://x), and the bot's own mention
     dropped. `names`: for text people read (a form), mentions are plain names. */
  async function plain(text, { names: onlyNames = false } = {}) {
    let out = String(text || '');
    const ids = [...new Set([...out.matchAll(/<@([A-Z0-9]+)(?:\|[^>]*)?>/g)].map(m => m[1]))];
    for (const id of ids)
      out = out.replaceAll(new RegExp(`<@${id}(?:\\|[^>]*)?>`, 'g'), id === botUserId ? '' : onlyNames ? `@${await nameOf(id)}` : await mentionOf(id));
    return out
      .replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, '$2 ($1)')
      .replace(/<(https?:\/\/[^>]+)>/g, '$1')
      .replace(/<#[A-Z0-9]+\|([^>]+)>/g, '#$1')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim();
  }

  return {
    nameOf,
    plain,

    async channel(id) {
      if (!(Date.now() - channels.get(id)?.at < CHANNEL_TTL)) {
        const lookup = slack.conversations
          .info({ channel: id })
          .then(r => ({ id, name: r.channel?.name || '', private: !!r.channel?.is_private, dm: !!r.channel?.is_im }));
        channels.set(id, { at: Date.now(), lookup });
        // A failed lookup isn't remembered: treat the channel as public this time (the cautious
        // answer: a private project's work is only shown in a private channel, shownHere), and ask
        // again next time.
        lookup.catch(() => channels.delete(id));
      }
      return channels.get(id).lookup.catch(() => ({ id, name: '', private: false, dm: /^D/.test(id) }));
    },

    async permalink(channel, ts) {
      try {
        return (await slack.chat.getPermalink({ channel, message_ts: ts })).permalink || '';
      } catch {
        return '';
      }
    },

    /* The thread's messages after `since` (all when null), oldest first, except the messages in
       `except` (the request itself, which the agent gets separately, and the bot's placeholder):
       the latest MAX_MESSAGES of them. Returns { transcript }. */
    async thread(channel, threadTs, { since = null, except = [] } = {}) {
      const messages = [];
      let cursor;
      for (let i = 0; i < MAX_PAGES; i++) {
        try {
          const r = await slack.conversations.replies({
            channel,
            ts: threadTs,
            limit: PAGE,
            ...(since ? { oldest: since } : {}),
            ...(cursor ? { cursor } : {}),
          });
          messages.push(...(r.messages || []));
          cursor = r.response_metadata?.next_cursor;
        } catch {
          // What was read so far still helps: `cursor` still says there's more.
          break;
        }
        if (!cursor) break;
      }
      const fresh = messages.filter(
        m =>
          (!since || Number(m.ts) > Number(since)) && !except.includes(m.ts) && !(m.subtype && m.subtype !== 'bot_message' && m.subtype !== 'thread_broadcast'),
      );
      const lines = [];
      for (const m of fresh.slice(-MAX_MESSAGES)) {
        const who = m.bot_id && m.user !== botUserId ? m.username || m.bot_profile?.name || 'a bot' : await nameOf(m.user);
        let text = await plain(m.text);
        if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS) + '…';
        const files = (m.files || []).map(f => `[file: ${f.name || f.title || 'attachment'}]`).join(' ');
        lines.push(`${who}: ${[text, files].filter(Boolean).join(' ')}`);
      }
      if (fresh.length > MAX_MESSAGES) lines.unshift(`(${fresh.length - MAX_MESSAGES} earlier messages not shown)`);
      if (cursor) lines.push('(the thread goes on: its latest messages couldn’t be read)');
      return { transcript: lines.join('\n') };
    },
  };
}
