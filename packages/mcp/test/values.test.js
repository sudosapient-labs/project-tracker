/* What the MCP tools tell a model a field can hold is what the API accepts: every choice list a tool
   shares with the API request it makes (statuses, priorities, repeats, permission levels, roles, view
   types, filters) is the same list, read from the app's own OpenAPI document. */
import { describe, expect, it } from 'vitest';
import { setup } from '../../../test/server/helpers.js';
import { TOOLS } from '../src/tools.js';

/* Every `enum` in a JSON schema by its path: `status`, `members[].permission`. */
function enums(schema, path = '', out = {}) {
  if (!schema) return out;
  if (schema.enum) out[path] = schema.enum;
  for (const s of schema.anyOf || []) enums(s, path, out);
  for (const [k, v] of Object.entries(schema.properties || {})) enums(v, path ? `${path}.${k}` : k, out);
  if (schema.items) enums(schema.items, `${path}[]`, out);
  return out;
}

const PAIRS = [
  ['createTask', 'create_task'],
  ['updateTask', 'update_task'],
  ['createProject', 'create_project'],
  ['updateProject', 'update_project'],
  ['createView', 'manage_view'],
  ['updateMember', 'manage_member'],
  ['createBot', 'manage_bot'],
];

describe('MCP tool choices match the API', () => {
  it('offers exactly the values the API takes, for every field they share', async () => {
    const t = setup();
    const spec = await (await t.app.request('/api/v1/openapi.json')).json();
    const body = id =>
      Object.values(spec.paths)
        .flatMap(p => Object.values(p))
        .find(o => o.operationId === id).requestBody.content['application/json'].schema;
    let compared = 0;
    for (const [op, tool] of PAIRS) {
      const api = enums(body(op));
      const mcp = enums(TOOLS[tool].inputSchema);
      for (const [path, values] of Object.entries(mcp)) {
        if (!api[path]) continue;
        // A tool takes "none" for no repeat, which it sends to the API as null.
        const sent = path === 'recurrence' ? values.filter(v => v !== 'none') : values;
        expect(sent, `${tool}.${path} vs ${op}`).toEqual(api[path]);
        compared++;
      }
    }
    // Status, priority and repeat on both task tools, project status on both project tools, the
    // permission of people listed on a new project, view type and filters, and both role lists.
    expect(compared).toBeGreaterThanOrEqual(12);
  });

  it('manage_member says which of its roles an invite refuses', async () => {
    const t = setup();
    const spec = await (await t.app.request('/api/v1/openapi.json')).json();
    const invite = spec.paths['/members'].post.requestBody.content['application/json'].schema.properties.role.enum;
    const { role } = TOOLS.manage_member.inputSchema.properties;
    expect(role.description).toBe(`Not ${role.enum.filter(r => !invite.includes(r)).join(', ')} for invite`);
  });

  it('share_project offers the share route’s permission levels', async () => {
    const t = setup();
    const spec = await (await t.app.request('/api/v1/openapi.json')).json();
    const share = spec.paths['/projects/{ref}/members/{member}'].put.requestBody.content['application/json'].schema;
    expect(TOOLS.share_project.inputSchema.properties.add.items.properties.permission.enum).toEqual(share.properties.permission.enum);
  });
});
