/* Product analytics (PostHog, project "sudo-tracker"), on the live site only: page views, clicks,
   rage and dead clicks, errors and session replays, to find where the UI gets in people's way.
   Nothing the workspace holds leaves the browser: every text and input is masked in replays and
   clicks, and people are anonymous. The library loads as its own chunk, only on the live site, with
   everything bundled so it fetches no scripts from elsewhere (the CSP allows none). */

import { hideLinkTokens } from './links.js';

const HOST = 'tracker.sudosapient.dev';
const KEY = 'phc_ykBw5zrzn6ruuNKhJPkowanqZW6GaFrAsChGfWqSBgTk';
export const POSTHOG_API = 'https://us.i.posthog.com';

let ph = null;
let lastPage = '';
// Errors already reported, so a page that fails on every redraw is one report, not one per redraw.
const reported = new Set();

/* A page view for each page the app shows. The app routes by the URL's hash, set by pushState, which
   neither PostHog nor 'hashchange' sees, so the router calls this after each change. */
export function pageView() {
  const page = location.hash;
  if (!ph || page === lastPage) return;
  lastPage = page;
  ph.capture('$pageview');
}

/* An error the app caught and recovered from (a page that failed to draw), which PostHog's own error
   capture never sees because nothing is left uncaught. */
export function reportError(e) {
  const key = String(e?.stack || e);
  if (!ph || reported.has(key)) return;
  reported.add(key);
  try {
    ph.captureException(e);
  } catch {
    /* Reporting must never break the app. */
  }
}

/* `v` with the one-time tokens of links hidden in every string in it, keys too (a heatmap's points are
   keyed by URL). */
function hideTokens(v) {
  if (typeof v === 'string') return hideLinkTokens(v);
  if (Array.isArray(v)) return v.map(hideTokens);
  if (v && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [hideLinkTokens(k), hideTokens(x)]));
  return v;
}

/* The URLs PostHog keeps in the browser: the first one a person opened, which /flags sends without
   passing before_send, and the session's. Runs before its first request; the first URL is written
   only once, so setting it here is final (and cleans one kept by an earlier version). */
function cleanKept(posthog) {
  posthog.persistence?.set_initial_person_info();
  for (const k of ['$initial_person_info', '$client_session_props']) {
    const kept = posthog.get_property(k);
    if (kept) posthog.register({ [k]: hideTokens(kept) });
  }
}

export async function startAnalytics(where = location) {
  if (where.hostname !== HOST) return null;
  try {
    const { default: posthog } = await import('posthog-js/dist/module.full.no-external.js');
    posthog.init(KEY, {
      api_host: POSTHOG_API,
      defaults: '2025-05-24',
      persistence: 'localStorage',
      person_profiles: 'never',
      disable_surveys: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      capture_exceptions: true,
      session_recording: { maskAllInputs: true, maskTextSelector: '*', blockSelector: 'img, video, canvas' },
      // The one-time token in a link (#reset/<token>) isn't sent: every event, heatmap and replay
      // passes before_send (a replay's page and request URLs aren't compressed yet there), and
      // cleanKept covers /flags, which doesn't.
      loaded: cleanKept,
      before_send: hideTokens,
      // Task keys and ids in the hash are fine; nothing else in a URL is sent.
      sanitize_properties: p => {
        for (const k of ['$current_url', '$referrer', '$initial_current_url']) if (typeof p[k] === 'string') p[k] = p[k].split('?')[0];
        return p;
      },
    });
    ph = posthog;
    lastPage = location.hash;
    addEventListener('hashchange', pageView);
    return posthog;
  } catch {
    return null;
  }
}
