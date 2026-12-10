/* Each person reacts once per emoji (rules.js, comments.update). Reaction lists saved with someone
   listed more than once keep one of each. */
export default function migrate(db) {
  const put = db.prepare('UPDATE comments SET data = ? WHERE id = ?');
  for (const { id, data } of db.prepare("SELECT id, data FROM comments WHERE json_type(data, '$.re') = 'object'").all()) {
    const c = JSON.parse(data);
    const re = Object.fromEntries(Object.entries(c.re).map(([e, who]) => [e, Array.isArray(who) ? [...new Set(who)] : who]));
    if (JSON.stringify(re) !== JSON.stringify(c.re)) put.run(JSON.stringify({ ...c, re }), id);
  }
}
