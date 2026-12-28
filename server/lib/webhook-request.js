// @ts-check
/* Sends one webhook. The address is typed by an admin but requested from inside our network, so only
   public addresses are allowed: the name is resolved once, every address it gives is checked, and the
   connection uses the checked address (so a name can't answer differently a moment later).
   Redirects aren't followed, and the reply's body is never read or kept. */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const TIMEOUT = 10_000;
const blocked = new net.BlockList();
for (const [a, n] of /** @type {[string, number][]} */ ([
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]))
  blocked.addSubnet(a, n, 'ipv4');
// Of IPv6 only global unicast (2000::/3) is public; these parts of it carry or tunnel other addresses.
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of /** @type {[string, number][]} */ ([
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
]))
  blocked.addSubnet(a, n, 'ipv6');

/** Whether an IP address is on the public internet. @param {string} ip */
export function isPublicIp(ip) {
  const v = net.isIP(ip);
  if (v === 4) return !blocked.check(ip, 'ipv4');
  return v === 6 && global6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

/** Why `url` can't be a webhook's address, or null. @param {string} url */
export function badUrl(url, { allowPrivate = false } = {}) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'Enter a full address, like https://example.com/hooks/sudo.';
  }
  if (u.protocol !== 'https:' && !(allowPrivate && u.protocol === 'http:')) return 'The address must start with https://.';
  if (u.username || u.password) return 'Leave the user name and password out of the address.';
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && ((net.isIP(host) && !isPublicIp(host)) || /(^|\.)(localhost|local|internal)\.?$/i.test(host)))
    return 'The address must be on the public internet.';
  return null;
}

/**
 * POST `body` to `url`; resolves to the response's status, rejects when there's none.
 * @param {string} url
 * @param {{ body: string, headers: Record<string, string>, allowPrivate?: boolean, lookup?: typeof dns.lookup, timeout?: number }} opts
 * @returns {Promise<number>}
 */
export function postWebhook(url, { body, headers, allowPrivate = false, lookup = dns.lookup, timeout = TIMEOUT }) {
  return new Promise((resolve, reject) => {
    const bad = badUrl(url, { allowPrivate });
    if (bad) return reject(new Error(bad));
    /** @type {any} */
    const checked = (host, opts, cb) =>
      lookup(host, { ...opts, all: true }, (/** @type {any} */ err, /** @type {any} */ list) => {
        if (err) return cb(err);
        if (!list.length || (!allowPrivate && list.some(a => !isPublicIp(a.address)))) return cb(new Error('The address isn’t on the public internet.'));
        return opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
      });
    const send = url.toLowerCase().startsWith('https:') ? https.request : http.request;
    const req = send(url, {
      method: 'POST',
      headers: { ...headers, 'content-length': String(Buffer.byteLength(body)) },
      lookup: checked,
      agent: false,
      signal: AbortSignal.timeout(timeout),
    });
    req.on('response', res => {
      resolve(res.statusCode || 0);
      res.destroy();
    });
    req.on('error', e => reject(e.name === 'AbortError' || e.name === 'TimeoutError' ? new Error(`No answer within ${timeout / 1000} seconds.`) : e));
    req.end(body);
  });
}
