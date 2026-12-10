// @ts-check
/* A new project's key, made the same way in the app and the API (so the MCP and CLI too): the
   initials of its name, up to three, or its first three letters when the name has fewer than two
   initials; then an X added until no project has it. `taken(key)` says whether one does. */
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
  while (taken(k)) k += 'X';
  return k;
}
