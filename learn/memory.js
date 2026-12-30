// Separate self-reported familiarity from answers and spelling scores.
// Store one key per sense so two tabs updating different words never overwrite each other.
const remembered = (() => {
  const prefix = 'talesaurus.known.v1.';
  const fallback = new Map();
  function has(card) {
    if (fallback.has(card.id)) return fallback.get(card.id);
    try { return localStorage.getItem(prefix + card.id) !== null; }
    catch { return false; }
  }
  function set(card, known) {
    try {
      if (known) localStorage.setItem(prefix + card.id, String(Date.now()));
      else localStorage.removeItem(prefix + card.id);
      fallback.delete(card.id);
      return true;
    } catch {
      fallback.set(card.id, known);
      return false;
    }
  }
  function watch(update) {
    window.addEventListener('storage', event => {
      if (event.key === null || event.key.startsWith(prefix)) update();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  }
  return {has, set, watch};
})();
