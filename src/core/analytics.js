/* Product analytics (PostHog, project "sudo-tracker"), on the live site only: page views, clicks,
   rage and dead clicks, errors and session replays, to find where the UI gets in people's way.
   Nothing the workspace holds leaves the browser: every text and input is masked in replays and
   clicks, and people are anonymous. The library loads as its own chunk, only on the live site, with
   everything bundled so it fetches no scripts from elsewhere (the CSP allows none). */

const HOST = 'tracker.sudosapient.dev';
const KEY = 'phc_ykBw5zrzn6ruuNKhJPkowanqZW6GaFrAsChGfWqSBgTk';
export const POSTHOG_API = 'https://us.i.posthog.com';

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
      // Task keys and ids in the hash are fine; nothing else in a URL is sent.
      sanitize_properties: p => {
        for (const k of ['$current_url', '$referrer', '$initial_current_url']) if (typeof p[k] === 'string') p[k] = p[k].split('?')[0];
        return p;
      },
    });
    // The app routes by hash, which PostHog doesn't count as a page view by itself.
    addEventListener('hashchange', () => posthog.capture('$pageview'));
    return posthog;
  } catch {
    return null;
  }
}
