/* What the URL hash says to open.
   - A page (see hashFor in shell/render.js): `#project/web/list`, `#settings/sessions`, …
   - A page with a task open over it, as the app writes it while the task is open:
     `#project/web/list?task=WEB-12`. A reload, or a copied URL, opens both.
   - A link written by A.copyLink: `#task/WEB-12`, `#file/<id>`. These name no page.
   The hash comes from a URL anyone can send: a part that can't be decoded is dropped. */
const TASK = '?task=';

const decode = s => {
  try {
    return decodeURIComponent(s) || null;
  } catch {
    return null;
  }
};

/** @returns {{ page: string, task: string | null, file: string | null }} */
export function parseHash(h = '') {
  const s = String(h).replace(/^#/, '');
  const i = s.indexOf(TASK);
  if (i >= 0) return { page: s.slice(0, i), task: decode(s.slice(i + TASK.length)), file: null };
  const m = /^(task|file)\/(.*)$/.exec(s);
  if (m) return { page: '', task: m[1] === 'task' ? decode(m[2]) : null, file: m[1] === 'file' ? decode(m[2]) : null };
  return { page: s, task: null, file: null };
}

/* The hash for a page, with the task open over it (none: just the page). */
export const withTask = (page, key) => (key ? `${page}${TASK}${encodeURIComponent(key)}` : page);

/* The routes whose hash carries a one-time token (`#reset/<token>`), emailed or, for `setup`, printed
   to the log. The server builds its links with tokenHash, the app boots with the token
   (actions/session.js), and hideLinkTokens keeps it out of analytics (analytics.js). */
export const TOKEN_ROUTES = ['verify', 'reset', 'invite', 'join', 'setup', 'email'];
export function tokenHash(route, token) {
  if (!TOKEN_ROUTES.includes(route)) throw new Error(`Not a token route: ${route}`);
  return `#${route}/${token}`;
}
const TOKEN_HASH = new RegExp(`^#(?:${TOKEN_ROUTES.join('|')})/`);
export const isTokenHash = hash => TOKEN_HASH.test(hash);

/* `text` with the token of every such link in it hidden and its route kept (`#reset/hidden`), and of
   the API's addresses for them (`/api/auth/reset/<token>`). Also when a mail app encoded the link. */
const TOKEN_IN_TEXT = new RegExp(`((?:#|%23|/api/auth/)(?:${TOKEN_ROUTES.join('|')})(?:/|%2F))[^\\s"'<>?&#]+`, 'gi');
export const hideLinkTokens = text => text.replace(TOKEN_IN_TEXT, '$1hidden');
