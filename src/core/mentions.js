// @ts-check
/* What an @ in a comment names, for the server (who is notified) and the app (what is highlighted). */

/**
 * The @mentions in `text`, in order. The longest name that follows an @ wins, so "@Samuel Lee" is
 * Samuel Lee and not also Sam; people and teams that share a name are all named. Pass everyone and
 * every team, also those a mention can't reach: their names still aren't someone else's.
 * @template {{ name: string }} T
 * @param {string} text
 * @param {T[]} named people and teams
 * @returns {{ start: number, end: number, who: T[] }[]} `start` is the @, `end` is after the name
 */
export function findMentions(text, named) {
  const longest = named.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
  const out = [];
  let end;
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', end)) {
    end = at + 1;
    const hit = longest.find(x => text.startsWith(x.name, at + 1));
    if (!hit) continue;
    end += hit.name.length;
    out.push({ start: at, end, who: longest.filter(x => x.name === hit.name) });
  }
  return out;
}
