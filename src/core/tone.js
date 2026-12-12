/* How a colour someone picked is shown. The brand allows black, white and Sudo Blue only, so the
   colours stored on projects, teams, people and the workspace are drawn as one of eight brand tones
   (--tone-1 … --tone-8 in styles/tokens.css, which change with the theme). What is stored doesn't
   change: the API, CLI, MCP server and Slack bot still read and write the same names and hex values. */
import { PROJECT_COLORS } from '../../packages/client/values.js';

const BY_NAME = { indigo: 1, blue: 7, violet: 2, teal: 3, rose: 5, amber: 6, green: 4, slate: 8 };
const BY_HEX = {
  ...Object.fromEntries(Object.entries(PROJECT_COLORS).map(([k, v]) => [v.toLowerCase(), BY_NAME[k]])),
  // Team, avatar, workspace and file-type colours that aren't project colours.
  '#8a867e': 8,
  '#c4473a': 5,
  '#2f6cd4': 7,
  '#4b5bd6': 1,
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A CSS colour for a stored colour: a brand tone for a known one, the same lightness in gray for
    any other hex, and a CSS variable (already a theme token) as it is. */
export function tone(c) {
  const s = String(c ?? '').trim();
  if (/^var\(--[a-z0-9-]+\)$/i.test(s)) return s;
  if (s === '#2f2e2a' || s === '#2F2E2A') return 'var(--text)';
  const n = BY_NAME[s] || BY_HEX[s.toLowerCase()];
  if (n) return `var(--tone-${n})`;
  return HEX.test(s) ? `oklch(from ${s} l 0 0)` : 'var(--gray)';
}
