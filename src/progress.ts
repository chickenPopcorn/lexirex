/** Choices that follow the learner: the grade, words he knows, and the daily practice size. */

export interface Field {
  value: unknown;
  id: string;
}
export type Fields = Record<string, Field>;

export interface SyncRequest {
  learner: string;
  operation?: string;
  changes?: Record<string, { value: unknown; base: string | null }>;
}
export interface SyncReply {
  fields: Fields;
  conflicts: Record<string, unknown>;
}
export type Send = (request: SyncRequest) => Promise<SyncReply>;

interface Operation {
  learner: string;
  operation: string;
  changes: Record<string, { value: unknown; base: string | null }>;
  time: number;
}

export const SIZES = [5, 10, 15] as const;
export type Size = (typeof SIZES)[number];

/** Same contract as public.talesaurus_sync. */
export const validSenseId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9._-]{1,96}$/.test(id);

export function validChange(key: string, value: unknown): boolean {
  if (key === 'grade') return typeof value === 'string' && /^(K|[1-9]|1[0-2])$/.test(value);
  if (key === 'practice') return SIZES.some((n) => n === value);
  if (key === 'cursor') return validSenseId(value);
  return key.startsWith('known:') && validSenseId(key.slice(6)) && typeof value === 'boolean';
}

/** Old per-word selections no longer narrow the deck. */
const current = <T>(fields: Record<string, T>) =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => !key.startsWith('member:')));

/** Store each edit separately so another tab cannot overwrite an unsent update. */
export class Progress {
  readonly prefix: string;
  readonly conflictPrefix: string;
  confirmed: Fields = {};
  queue: Operation[] = [];
  error = false;
  closed = false;
  changed = () => {};
  private retry?: ReturnType<typeof setTimeout>;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    readonly id: string,
    private readonly send: Send,
    private readonly storage: Storage = localStorage,
  ) {
    this.prefix = `talesaurus.v0.${id}.`;
    this.conflictPrefix = this.prefix + 'conflict.';
    this.readCache();
  }

  /** A stale tab must never persist a snapshot of another tab's pending decisions. */
  get conflicts(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const key of this.keys(this.conflictPrefix)) {
      const raw = this.storage.getItem(key);
      if (raw !== null) result[key.slice(this.conflictPrefix.length)] = JSON.parse(raw);
    }
    return result;
  }
  private keys(prefix: string): string[] {
    const out: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(prefix)) out.push(key);
    }
    return out;
  }
  private readCache() {
    for (const key of this.keys(this.prefix + 'edit.')) {
      const op = JSON.parse(this.storage.getItem(key) ?? 'null') as Operation | null;
      if (!op) continue;
      // A single unsupported ID makes the RPC reject the entire operation.
      // Keep valid sibling edits with their original operation and base IDs.
      op.changes = Object.fromEntries(
        Object.entries(op.changes).filter(([field, edit]) => validChange(field, edit?.value)),
      );
      if (Object.keys(op.changes).length) this.queue.push(op);
      else this.storage.removeItem(key);
    }
    this.queue.sort((a, b) => a.time - b.time);
  }
  get fields(): Fields {
    const state = { ...this.confirmed };
    for (const op of this.queue)
      for (const [key, change] of Object.entries(op.changes))
        state[key] = { value: change.value, id: op.operation };
    return state;
  }
  get values(): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(this.fields).map(([key, field]) => [key, field.value]),
    );
  }
  known(id: string): boolean | undefined {
    const value = this.fields['known:' + id]?.value;
    return typeof value === 'boolean' ? value : undefined;
  }
  /** The chosen grade. Nothing is chosen before the first visit ends. */
  get grade(): string | undefined {
    const value = this.fields.grade?.value;
    return typeof value === 'string' ? value : undefined;
  }
  get size(): Size {
    const value = this.fields.practice?.value;
    return SIZES.find((n) => n === value) ?? 10;
  }
  write(delta: Record<string, unknown>) {
    if (this.closed) return;
    const base = this.fields;
    const changes: Operation['changes'] = {};
    for (const [key, value] of Object.entries(delta))
      if (validChange(key, value) && base[key]?.value !== value)
        changes[key] = { value, base: base[key]?.id ?? null };
    if (!Object.keys(changes).length) return;
    const op: Operation = {
      learner: this.id,
      operation: crypto.randomUUID(),
      changes,
      time: Math.max(Date.now(), (this.queue.at(-1)?.time ?? 0) + 1),
    };
    this.storage.setItem(this.prefix + 'edit.' + op.operation, JSON.stringify(op));
    this.queue.push(op);
    this.changed();
    void this.refresh();
  }
  resolve(key: string, value: unknown) {
    const pending = this.conflictPrefix + key;
    if (this.closed || this.storage.getItem(pending) === null) return;
    this.storage.removeItem(pending);
    this.write({ [key]: value });
    this.changed();
  }
  refresh(): Promise<void> {
    if (this.closed) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.flush().finally(() => {
      this.running = null;
      if (this.again && !this.closed) {
        this.again = false;
        void this.refresh();
      }
    });
    return this.running;
  }
  private async flush() {
    clearTimeout(this.retry);
    try {
      do {
        const op = this.queue[0];
        const result = await this.send(
          op
            ? { learner: this.id, operation: op.operation, changes: op.changes }
            : { learner: this.id },
        );
        if (this.closed) return;
        this.confirmed = current(result.fields);
        if (op) this.settle(op, current(result.conflicts));
        this.error = false;
      } while (this.queue.length);
    } catch {
      if (this.closed) return;
      this.error = true;
      this.retry = setTimeout(() => void this.refresh(), 10000);
    } finally {
      if (!this.closed) this.changed();
    }
  }
  private settle(op: Operation, conflicts: Record<string, unknown>) {
    const pending = this.prefix + 'edit.' + op.operation;
    // A second tab may have replayed the same offline edit and resolved it already.
    if (this.storage.getItem(pending) !== null) {
      for (const [key, value] of Object.entries(conflicts))
        this.storage.setItem(this.conflictPrefix + key, JSON.stringify(value));
      this.storage.removeItem(pending);
    }
    this.queue.shift();
    // Rebase dependent local changes if another client had already saved the same value.
    for (const later of this.queue)
      for (const [key, edit] of Object.entries(later.changes)) {
        const field = this.confirmed[key];
        if (field && edit.base === op.operation && field.value === op.changes[key]?.value) {
          edit.base = field.id;
          this.storage.setItem(this.prefix + 'edit.' + later.operation, JSON.stringify(later));
        }
      }
  }
  close() {
    this.closed = true;
    clearTimeout(this.retry);
  }
}
