/* The parts CI runs the e2e suite in, side by side (E2E_SHARD=<name>, read by playwright.config.js).
   Each part has its own server and empty workspace, so it starts with the journeys its specs build on
   (`first`): 01-auth makes the owner and workspace, 02-work the Analytical Engine project, 05-settings
   the owner's last password. Those run again in several parts; every other spec runs in one.
   `rest` takes every spec no other part names, so a new spec always runs. Without E2E_SHARD the whole
   suite runs in one workspace, in order. */
export const SHARDS = {
  journeys: { first: ['01-auth', '02-work', '05-settings'], specs: ['03-team', '04-files', '07-access', '08-xss', '09-api', '10-bots', '13-edit-conflicts'] },
  offline: { first: ['01-auth', '05-settings'], specs: ['06-pwa', '11-audit'] },
  audit: { first: ['01-auth', '05-settings'], specs: ['12-audit-low', '13-unsaved', '14-time-zones', '15-reader-clock', '16-reader-days'] },
  phone: { first: ['01-auth', '02-work'], specs: [], phone: true },
  rest: { first: ['01-auth', '02-work', '05-settings'], specs: null },
};

const file = name => `**/${name}.spec.js`;

/* What a part runs: Playwright's testMatch and testIgnore for the desktop journeys, and whether the
   phone checks follow them. */
export function shardConfig(name) {
  if (!name) return { phone: true };
  const shard = Object.hasOwn(SHARDS, name) ? SHARDS[name] : null;
  if (!shard) throw new Error(`Unknown E2E_SHARD "${name}": use one of ${Object.keys(SHARDS).join(', ')}`);
  if (shard.specs) return { testMatch: [...shard.first, ...shard.specs].map(file), phone: !!shard.phone };
  const elsewhere = Object.values(SHARDS).flatMap(s => [...s.first, ...(s.specs || [])]);
  return { testIgnore: elsewhere.filter(n => !shard.first.includes(n)).map(file), phone: false };
}
