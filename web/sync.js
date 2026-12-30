// Use the entire eligible grade catalog. Old per-word selections no longer narrow it.
export function activeWords(deck, state) {
  return deck.filter((card) => !state['known:' + card.id]);
}

function currentFields(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !key.startsWith('member:')));
}

// Same contract as lexirex_sync in 001_progress.sql.
export function validSenseId(id) {
  return typeof id === 'string' && /^[a-z0-9._-]{1,96}$/.test(id);
}

function validChange(key, value) {
  if (key === 'grade') return value === 'K';
  if (key === 'cursor') return validSenseId(value);
  return key.startsWith('known:') && validSenseId(key.slice(6)) && typeof value === 'boolean';
}

// Store each edit separately so another tab cannot overwrite an unsent update.
export class Progress {
  constructor(user, send, storage = localStorage) {
    this.id = user.id;
    this.send = send;
    this.storage = storage;
    this.prefix = 'lexirex.v0.' + user.id + '.';
    this.confirmed = {};
    this.conflictPrefix = this.prefix + 'conflict.';
    this.queue = [];
    this.error = false;
    this.changed = () => {};
    this.status = () => {};
    this.closed = false;
    this.readCache();
  }
  // A stale tab must never persist a snapshot of another tab's pending decisions.
  get conflicts() {
    const result = {};
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(this.conflictPrefix)) continue;
      const raw = this.storage.getItem(key);
      if (raw !== null) result[key.slice(this.conflictPrefix.length)] = JSON.parse(raw);
    }
    return result;
  }
  readCache() {
    const legacy = this.prefix + 'conflicts';
    const saved = this.storage.getItem(legacy);
    if (saved) {
      for (const [key, value] of Object.entries(JSON.parse(saved))) {
        const dest = this.conflictPrefix + key;
        if (validChange(key, value) && this.storage.getItem(dest) === null)
          this.storage.setItem(dest, JSON.stringify(value));
      }
      this.storage.removeItem(legacy);
    }
    const ops = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(this.prefix + 'edit.')) {
        const op = this.storage.getItem(key);
        if (op) ops.push(JSON.parse(op));
      }
    }
    for (const op of ops) {
      // A single unsupported ID makes the RPC reject the entire operation.
      // Keep valid sibling edits with their original operation and base IDs.
      op.changes = Object.fromEntries(
        Object.entries(op.changes).filter(([key, edit]) => validChange(key, edit?.value)),
      );
      if (!Object.keys(op.changes).length) this.storage.removeItem(this.prefix + 'edit.' + op.operation);
      else this.queue.push(op);
    }
    this.queue.sort((a, b) => a.time - b.time);
  }
  get fields() {
    const state = { ...this.confirmed };
    for (const op of this.queue) {
      for (const [k, change] of Object.entries(op.changes)) {
        state[k] = { value: change.value, id: op.operation };
      }
    }
    return state;
  }
  get values() {
    return Object.fromEntries(Object.entries(this.fields).map(([k, x]) => [k, x.value]));
  }
  write(delta, base = this.fields) {
    if (this.closed) return;
    const changes = {};
    for (const [k, value] of Object.entries(delta)) {
      if (validChange(k, value) && base[k]?.value !== value) changes[k] = { value, base: base[k]?.id ?? null };
    }
    if (!Object.keys(changes).length) return;
    const operation = crypto.randomUUID();
    const op = {
      learner: this.id,
      operation,
      changes,
      time: Math.max(Date.now(), (this.queue.at(-1)?.time || 0) + 1),
    };
    this.storage.setItem(this.prefix + 'edit.' + operation, JSON.stringify(op));
    this.queue.push(op);
    this.status();
    this.refresh();
  }
  resolve(key, value) {
    const pending = this.conflictPrefix + key;
    if (this.closed || this.storage.getItem(pending) === null) return;
    this.write({ [key]: value });
    this.storage.removeItem(pending);
    this.status();
  }
  refresh() {
    if (this.closed) return;
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.flush().finally(() => {
      this.running = null;
      if (this.again && !this.closed) {
        this.again = false;
        this.refresh();
      }
    });
    return this.running;
  }
  async flush() {
    clearTimeout(this.retry);
    try {
      do {
        const op = this.queue[0];
        const request = op
          ? { learner: this.id, operation: op.operation, changes: op.changes }
          : { learner: this.id };
        const result = await this.send(request);
        if (this.closed) return;
        const before = this.values;
        this.confirmed = currentFields(result.fields);
        if (op) {
          const pending = this.prefix + 'edit.' + op.operation;
          // A second tab may have replayed the same offline edit and resolved it already.
          if (this.storage.getItem(pending) !== null) {
            for (const [key, value] of Object.entries(currentFields(result.conflicts))) {
              this.storage.setItem(this.conflictPrefix + key, JSON.stringify(value));
            }
            this.storage.removeItem(pending);
          }
          this.queue.shift();
          // Rebase dependent local changes if another client had already saved the same value.
          for (const later of this.queue) {
            for (const [key, edit] of Object.entries(later.changes)) {
              const field = this.confirmed[key];
              if (edit.base === op.operation && field?.value === op.changes[key]?.value) {
                edit.base = field.id;
                this.storage.setItem(this.prefix + 'edit.' + later.operation, JSON.stringify(later));
              }
            }
          }
        }
        this.error = false;
        const after = this.values;
        if (
          [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
            (k) => before[k] !== after[k],
          )
        )
          this.changed();
      } while (this.queue.length);
    } catch {
      if (this.closed) return;
      this.error = true;
      this.retry = setTimeout(() => this.refresh(), 10000);
    } finally {
      if (!this.closed) this.status();
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.retry);
  }
}

export function nextCard(deck, id, eligible) {
  const start = Math.max(
    0,
    deck.findIndex((c) => c.id === id),
  );
  return deck.slice(start).concat(deck.slice(0, start)).find(eligible);
}
