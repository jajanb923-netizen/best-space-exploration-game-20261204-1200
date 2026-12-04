// The discovery log: the record of what was found, newest first, capped so the panel
// never grows past the screen. The judge reads this panel; it is the game's memory.
export function createLog(maxEntries = 7) {
  const entries = [];

  function add(text) {
    entries.unshift(text);
    if (entries.length > maxEntries) entries.length = maxEntries;
  }

  function list() {
    return entries;
  }

  return { add, list };
}
