// Use the entire eligible grade catalog. Old per-word selections no longer narrow it.
export function activeWords(deck, state) {
  return deck.filter((card) => !state['known:' + card.id]);
}

function currentFields(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !key.startsWith('member:')));
}

// Store each edit separately so another tab cannot overwrite an unsent update.
export class Progress {
  constructor(user, send, storage = localStorage) {
    this.id = user.id;
    this.send = send;
    this.storage = storage;
    this.prefix = 'lexirex.v0.' + user.id + '.';
    this.confirmed = {};
    this.conflicts = {};
    this.queue = [];
    this.error = false;
    this.changed = () => {};
    this.status = () => {};
    this.closed = false;
    this.readCache();
  }
  readCache() {
    const saved = this.storage.getItem(this.prefix + 'conflicts');
    this.conflicts = saved ? currentFields(JSON.parse(saved)) : {};
    const ops = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(this.prefix + 'edit.')) {
        const op = this.storage.getItem(key);
        if (op) ops.push(JSON.parse(op));
      }
    }
    for (const op of ops) {
      op.changes = currentFields(op.changes);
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
      if (base[k]?.value !== value) changes[k] = { value, base: base[k]?.id ?? null };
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
    this.write({ [key]: value });
    delete this.conflicts[key];
    this.storage.setItem(this.prefix + 'conflicts', JSON.stringify(this.conflicts));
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
          this.queue.shift();
          Object.assign(this.conflicts, currentFields(result.conflicts));
          this.storage.setItem(this.prefix + 'conflicts', JSON.stringify(this.conflicts));
          this.storage.removeItem(this.prefix + 'edit.' + op.operation);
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
