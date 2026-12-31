/** Finished practice rounds. Each one waits on this device until the server has it. */
import type { Day, History } from './words';

export type Game = 'listen' | 'match' | 'spell';
export interface Result {
  sense: string | null;
  correct: boolean;
}
export interface Round {
  learner: string;
  session_id: string;
  game: Game;
  results: Result[];
  /** The learner's own calendar day. A round finished offline can arrive later. */
  day: string | null;
}
interface Saved {
  game: Game;
  results: Result[];
  day?: string;
}

/** Postgres codes: a day outside the accepted range, and a round that fails validation. */
const BAD_DAY = '22008';
const REFUSED = 'P0001';

/** Same grouping as public.talesaurus_practice, applied to rounds the server has not seen. */
export function addRounds(history: History, rounds: readonly Saved[]): History {
  const out: Record<string, Day[]> = Object.fromEntries(
    Object.entries(history).map(([id, days]) => [id, days.map((d) => ({ ...d }))]),
  );
  for (const { game, results, day } of rounds) {
    if (!day || game === 'spell') continue;
    for (const { sense, correct } of results) {
      if (!sense) continue;
      const days = (out[sense] ??= []);
      let entry = days.find((d) => d.day === day);
      if (!entry) {
        entry = { day, right: true, finished: false };
        days.push(entry);
        days.sort((a, b) => a.day.localeCompare(b.day));
      }
      entry.right &&= correct;
      entry.finished ||= game === 'match';
    }
  }
  return out;
}

export class Practice {
  error = false;
  changed = () => {};
  private server: History = {};
  private readonly prefix: string;
  private running: Promise<void> | null = null;
  private retry?: ReturnType<typeof setTimeout>;
  private closed = false;

  constructor(
    private readonly account: string,
    private readonly send: (round: Round) => Promise<void>,
    private readonly load: () => Promise<History>,
    private readonly storage: Storage = localStorage,
  ) {
    this.prefix = `talesaurus.round.${account}.`;
  }
  private keys(): string[] {
    const out: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(this.prefix)) out.push(key);
    }
    return out;
  }
  private read(key: string): Saved | null {
    try {
      return JSON.parse(this.storage.getItem(key) ?? 'null') as Saved | null;
    } catch {
      return null;
    }
  }
  get pending(): boolean {
    return this.keys().length > 0;
  }
  get history(): History {
    const waiting = this.keys().flatMap((key) => this.read(key) ?? []);
    return waiting.length ? addRounds(this.server, waiting) : this.server;
  }
  finish(game: Game, results: Result[], day: string) {
    if (this.closed || !results.length) return;
    const saved: Saved = { game, results, day };
    this.storage.setItem(this.prefix + crypto.randomUUID(), JSON.stringify(saved));
    this.changed();
    void this.refresh();
  }
  /** Send what is waiting, then read the days back. */
  refresh(): Promise<void> {
    if (this.closed) return Promise.resolve();
    this.running ??= this.exchange().finally(() => {
      this.running = null;
      if (this.closed) return;
      this.changed();
      if (!this.error && this.pending) void this.refresh();
    });
    return this.running;
  }
  private async exchange() {
    clearTimeout(this.retry);
    try {
      const sent: string[] = [];
      for (const key of this.keys()) {
        const saved = this.read(key);
        if (!saved) {
          this.storage.removeItem(key);
          continue;
        }
        const { game, results, day = null } = saved;
        const round = {
          learner: this.account,
          session_id: key.slice(this.prefix.length),
          game,
          results,
        };
        try {
          await this.send({ ...round, day });
        } catch (error) {
          // One round the server can never accept must not hold back the ones behind it.
          const code = (error as { code?: string } | null)?.code;
          if (code === BAD_DAY) await this.send({ ...round, day: null });
          else if (code !== REFUSED) throw error;
        }
        sent.push(key);
      }
      // Read before forgetting, so a word never loses a leaf between the two requests.
      const server = await this.load();
      if (this.closed) return;
      this.server = server;
      for (const key of sent) this.storage.removeItem(key);
      this.error = false;
    } catch {
      this.error = true;
      if (!this.closed) this.retry = setTimeout(() => void this.refresh(), 15000);
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.retry);
  }
}
