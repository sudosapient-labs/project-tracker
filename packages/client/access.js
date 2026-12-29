// @ts-check
/* Project permissions: the one definition the server (which enforces them), the web app (which hides
   what the server would refuse) and the Slack bot (which checks the person asking) all use. Levels
   match the share dialog's choices. */
import { PERMS } from './values.js';

export { PERMS };
export const VIEW = 1;
export const COMMENT = 2;
export const EDIT = 3;
export const FULL = 4;
const RANK = { Owner: 4, Admin: 3, Member: 2, Guest: 1 };
export const isAdminRole = m => RANK[m?.role] >= RANK.Admin;
/* What Members may do in the workspace, which Owners and Admins can turn off (Settings →
   Permissions). `ws` is the workspace, as the app or /api/v1 has it; a switch it doesn't carry is on.
   Owners and Admins always may, Guests never. Inviting covers every role: a Member who couldn't
   invite someone as a Guest could otherwise invite them as a Member. */
export const MEMBER_SWITCHES = /** @type {const} */ (['membersCreateProjects', 'membersInvite']);
const memberMay = (m, on) => isAdminRole(m) || (m?.role === 'Member' && on !== false);
export const canCreateProjects = (ws, m) => memberMay(m, ws?.membersCreateProjects);
export const canInvite = (ws, m) => memberMay(m, ws?.membersInvite);

/* 0 (no access) to FULL for person `m` in project `p`. The lead has full access; listed people get
   their share-dialog permission (by default Guests comment and everyone else edits); on a project
   open to the workspace every non-Guest can edit. Private projects are for listed people only.
   `perms` maps member ids to PERMS: the app's projects carry it as `perms`, /api/v1's as
   `permissions`, so API clients pass `p.permissions`. */
export function projectLevel(p, m, perms = p?.perms) {
  if (!p || !m) return 0;
  if (p.lead && p.lead === m.id) return FULL;
  if ((p.members || []).includes(m.id)) return PERMS.indexOf(perms?.[m.id]) + 1 || (m.role === 'Guest' ? COMMENT : EDIT);
  return !p.private && m.role !== 'Guest' ? EDIT : 0;
}
export const canSeeProject = (p, m) => projectLevel(p, m) >= VIEW;
/* Settings (members, privacy, permissions, lead, archive, delete) need full access. Owners and
   Admins always hold them, even on a private project whose work they can't open. */
export const canManageProject = (p, m) => !!p && !!m && (isAdminRole(m) || projectLevel(p, m) === FULL);
