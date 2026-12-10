// @ts-check
/* Clerk (clerk.com) signs people in: passwords, email verification, resets and multi-factor are
   Clerk's. The app checks a Clerk session token here and opens its own session from it
   (routes/clerk.js), so everything that hangs off a session (live updates, push, re-checks inside
   writes) works the same whichever way someone signed in.

   `createClerk(config.clerk)` is null when Clerk isn't configured. */
import { createClerkClient, verifyToken } from '@clerk/backend';
import { verifyJwt } from '@clerk/backend/jwt';
import { verifyWebhook } from '@clerk/backend/webhooks';

/* Where Clerk sends its webhooks (Clerk → Webhooks → endpoint URL: APP_URL + this). */
export const CLERK_WEBHOOK = '/api/auth/clerk/webhook';

/* The `cat` header Clerk puts on session tokens. verifyToken also accepts its JWT-template tokens,
   which anyone signed in can mint with claims of their choosing, so only session tokens are taken. */
const SESSION_TOKEN = 'cl_B7d4PD111AAA';
const headerOf = (/** @type {string} */ token) => JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());

/**
 * `fva`: minutes since the person last verified their first and second factor ([first, second], -1
 * for never), or null when the token doesn't say.
 * @typedef {{ userId: string, sessionId: string, fva: [number, number] | null }} ClerkSession
 * @typedef {{ email: string | null, name: string }} ClerkPerson
 * @typedef {{ type: string, data: any }} ClerkEvent
 * @typedef {{ verify(token: string): Promise<ClerkSession>, person(userId: string): Promise<ClerkPerson>, event(request: Request): Promise<ClerkEvent | null> }} Clerk
 */

/**
 * @param {{ secretKey: string, jwtKey: string, authorizedParties: string[], webhookSecret: string } | null} cfg
 * @param {{ getUser?: (id: string) => Promise<any> }} [deps] the Clerk Backend API's user lookup (tests stand one in)
 * @returns {Clerk | null}
 */
export function createClerk(cfg, deps = {}) {
  if (!cfg) return null;
  const api = deps.getUser ? null : createClerkClient({ secretKey: cfg.secretKey });
  const getUser = deps.getUser || (id => /** @type {NonNullable<typeof api>} */ (api).users.getUser(id));
  return {
    /* A session token from Clerk's frontend: signed by this Clerk instance (offline with the JWT
       key, else its published keys), a session token (not a JWT template's), unexpired, made for
       this app's origin, and for a session that's fully signed in (not waiting on a task). Throws
       otherwise. */
    async verify(token) {
      // verifyJwt, not verifyToken's `jwtKey`: that one reads only 2048-bit PEM keys (it strips a
      // fixed DER prefix), and Clerk instances also use 3072-bit ones.
      const claims = cfg.jwtKey
        ? await verifyJwt(token, { key: cfg.jwtKey, authorizedParties: cfg.authorizedParties })
        : await verifyToken(token, { secretKey: cfg.secretKey, authorizedParties: cfg.authorizedParties });
      const sts = claims.sts;
      if (headerOf(token).cat !== SESSION_TOKEN) throw new Error('Not a Clerk session token.');
      if (typeof claims.sub !== 'string' || typeof claims.sid !== 'string' || (sts != null && sts !== 'active'))
        throw new Error('Not a signed-in Clerk session.');
      const fva =
        Array.isArray(claims.fva) && claims.fva.length === 2 && claims.fva.every(Number.isInteger) ? /** @type {[number, number]} */ (claims.fva) : null;
      return { userId: claims.sub, sessionId: claims.sid, fva };
    },
    /* The person's primary email, only once Clerk has verified it (that's what proves they own an
       invited address), and their name. */
    async person(userId) {
      const u = await getUser(userId);
      const primary = (u.emailAddresses || []).find(e => e.id === u.primaryEmailAddressId);
      const email = primary?.verification?.status === 'verified' ? String(primary.emailAddress).trim().toLowerCase() : null;
      const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.username || (email ? email.split('@')[0] : '');
      return { email, name: name.slice(0, 80) };
    },
    /* A webhook from Clerk (Svix-signed, recent), or null when it isn't one or webhooks aren't set
       up. */
    async event(request) {
      if (!cfg.webhookSecret) return null;
      try {
        return await verifyWebhook(request, { signingSecret: cfg.webhookSecret });
      } catch {
        return null;
      }
    },
  };
}
