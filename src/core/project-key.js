// @ts-check
/* A new project's key, made the same way in the app and the API (so the MCP and CLI too): the
   initials of its name, up to three, or its first three letters when the name has fewer than two
   initials; then freeKey's. `taken(key)` says whether a project has it. */
const KEY_MAX = 8; // letters, as the project schemas allow

/**
 * `key`, or when it's taken the first free one made from it: an X added while there's room, then its
 * last letters counted through (…A to …Z, …AA to …ZZ).
 * @param {string} key
 * @param {(key: string) => boolean} taken
 */
export function freeKey(key, taken) {
  let k = key;
  while (k.length < KEY_MAX && taken(k)) k += 'X';
  const stem = k;
  for (let n = 1; taken(k); n++) {
    let end = '';
    for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) end = String.fromCharCode(65 + ((i - 1) % 26)) + end;
    k = stem.slice(0, KEY_MAX - end.length) + end;
  }
  return k;
}

/**
 * @param {string} name
 * @param {(key: string) => boolean} taken
 */
export function projectKey(name, taken) {
  let k = String(name)
    .split(/\s+/)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
  if (k.length < 2)
    k =
      String(name)
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'PRJ';
  return freeKey(k, taken);
}
