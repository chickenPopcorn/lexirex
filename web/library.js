// Only metadata and expiring URLs are held in memory. The browser requests media on use.
export const mediaOrigin = 'https://talesaurus-media.rxie25.workers.dev';

export async function loadMedia(manifest, bucket, authorize) {
  const deck = manifest.deck.map((card) => ({ ...card }));
  const catalog = { deck, sounds: {}, relationArt: {}, sheets: {} };
  const refs = [];
  for (const card of deck) {
    for (const key of ['src', 'voice', 'meaningVoice']) {
      if (key === 'meaningVoice' && !card[key]) continue;
      refs.push([card, key, card[key]]);
    }
  }
  for (const [name, path] of Object.entries(manifest.extras)) {
    const [group, key] = name.split('.');
    if (group === 'illustrations') refs.push([catalog, group, path]);
    else refs.push([catalog[group], key, path]);
  }
  const paths = [...new Set(refs.map(([, , path]) => path))];
  let expires = 0;
  let pending;
  async function sign() {
    if (authorize) {
      const ticket = await authorize();
      if (ticket) {
        const { sig, exp, sheets } = ticket;
        if (!sig || !Number.isSafeInteger(exp) || !sheets) throw Error('Invalid media grant');
        const query = new URLSearchParams({exp, sig});
        function url(path) {
          if (!/^media\/K\/[a-f0-9]{64}\.(webp|mp3)$/.test(path)) throw Error('Invalid asset key');
          return mediaOrigin + '/' + path + '?' + query;
        }
        const updated = refs.map(([, , path]) => url(path));
        const motion = Object.entries(sheets).map(([key,path]) => [key,url(path)]);
        refs.forEach(([item,key], i) => { item[key] = updated[i]; });
        Object.assign(catalog.sheets, Object.fromEntries(motion));
        expires = Date.now() + 45 * 60 * 1000;
        return;
      }
    }
    // During the cutover an unavailable Worker can use the existing private
    // Storage policies for still cards. Never retry a denied grant here.
    const urls = new Map();
    const batches = [];
    for (let i = 0; i < paths.length; i += 100) batches.push(paths.slice(i, i + 100));
    await Promise.all(batches.map(async (batch) => {
      const { data, error } = await bucket.createSignedUrls(batch, 3600);
      if (error) throw error;
      for (const entry of data) {
        if (entry.error || !entry.signedUrl) throw Error('Private media unavailable');
        urls.set(entry.path, entry.signedUrl);
      }
    }));
    if (paths.some((path) => !urls.has(path))) throw Error('Missing private media');
    for (const [item, key, path] of refs) item[key] = urls.get(path);
    expires = Date.now() + (authorize ? 60 : 2700) * 1000;
  }
  catalog.renew = () => {
    if (Date.now() < expires) return Promise.resolve();
    pending ??= sign().finally(() => { pending = null; });
    return pending;
  };
  await catalog.renew();
  return catalog;
}

// A separate queue keeps a delayed result upload from blocking card edits.
export function completedRounds(account, send, storage = localStorage) {
  const prefix = 'talesaurus.round.' + account + '.';
  let running, retry, closed = false;
  const keys = () => Object.keys(storage).filter((key) => key.startsWith(prefix));
  const queue = {
    changed: () => {},
    error: false,
    get pending() { return keys().length > 0; },
    finish(game, results) {
      if (closed) return;
      const id = crypto.randomUUID();
      storage.setItem(prefix + id, JSON.stringify({ game, results }));
      queue.flush();
    },
    flush() {
      if (closed || running) return running;
      clearTimeout(retry);
      running = drain().finally(() => {
        running = null;
        if (!closed) queue.changed();
      });
      return running;
    },
    close() {
      closed = true;
      clearTimeout(retry);
    },
  };
  async function drain() {
    try {
      for (let key; !closed && (key = keys()[0]);) {
        const item = storage.getItem(key);
        if (!item) continue;
        const { game, results } = JSON.parse(item);
        await send({ learner: account, session_id: key.slice(prefix.length), game, results });
        storage.removeItem(key);
      }
      queue.error = false;
    } catch {
      queue.error = true;
      if (!closed) retry = setTimeout(queue.flush, 15000);
    }
  }
  return queue;
}
