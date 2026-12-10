// @ts-check
/* Project templates, defined once for the app, the server, the CLI and the MCP server: what each
   one is called and the starter tasks a new project made from it gets. */
import { addDaysToDay } from './dates.js';

/* `icon`: the project icon it suggests ('file' is the blank one's tile; its projects get 'folder'). */
export const TEMPLATES = [
  { id: 'blank', name: 'Blank project', icon: 'file', desc: 'Start from scratch', tasks: [] },
  {
    id: 'product',
    name: 'Product Development',
    icon: 'target',
    desc: 'Discovery to launch',
    tasks: ['Define problem statement', 'User research plan', 'Write PRD', 'Design exploration', 'Build MVP', 'Beta launch'],
  },
  {
    id: 'web',
    name: 'Website',
    icon: 'globe',
    desc: 'IA, design, build, launch',
    tasks: ['Sitemap & information architecture', 'Wireframes', 'Visual design', 'Build page templates', 'Content migration', 'QA & launch'],
  },
  {
    id: 'mkt',
    name: 'Marketing Campaign',
    icon: 'megaphone',
    desc: 'Brief, assets, channels',
    tasks: ['Campaign brief', 'Audience research', 'Creative assets', 'Channel plan', 'Launch campaign', 'Performance report'],
  },
  {
    id: 'design',
    name: 'Design Project',
    icon: 'palette',
    desc: 'Discovery to handoff',
    tasks: ['Discovery workshop', 'Moodboard', 'Concept directions', 'Refinement', 'Developer handoff'],
  },
  {
    id: 'software',
    name: 'Software Development',
    icon: 'code',
    desc: 'Spec, build, ship',
    tasks: ['Technical spec', 'Set up repo & CI', 'Implement core API', 'Write tests', 'Code review', 'Deploy to staging'],
  },
  {
    id: 'personal',
    name: 'Personal Project',
    icon: 'heart',
    desc: 'Plan your own goals',
    tasks: ['Brain dump ideas', 'Pick top 3 priorities', 'Schedule focus time', 'Weekly review'],
  },
];
export const TEMPLATE_IDS = TEMPLATES.map(t => t.id);

/** @param {string | null | undefined} id */
export const templateOf = id => TEMPLATES.find(t => t.id === id);

/** The project icon a template suggests: its own, or 'folder' for a blank project.
 * @param {string | null | undefined} id */
export const templateIcon = id => {
  const t = templateOf(id);
  return !t || t.icon === 'file' ? 'folder' : t.icon;
};

/** The tasks a new project made from template `id` starts with. The first is To Do, high priority
 * and assigned to `me`; the rest are Backlog, medium and unassigned. Each starts 5 days after the
 * one before it and is due 5 days after it starts, counted from `today` ('YYYY-MM-DD', on the
 * creator's clock).
 * @param {string | null | undefined} id
 * @param {string} me member id of the person creating the project
 * @param {string} today */
export function starterTasks(id, me, today) {
  return (templateOf(id)?.tasks || []).map((title, i) => ({
    title,
    status: i === 0 ? 'todo' : 'backlog',
    assignee: i === 0 ? me : null,
    priority: i === 0 ? 'high' : 'medium',
    start: addDaysToDay(today, i * 5),
    due: addDaysToDay(today, 5 + i * 5),
  }));
}
