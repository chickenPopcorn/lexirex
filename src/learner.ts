/** One signed-in learner: the deck, the saved choices and the practice days, as one store for the pages. */
import { useSyncExternalStore } from 'react';
import type { Catalog } from './library';
import { Practice, type Game, type Result } from './practice';
import { Progress, SIZES, validSenseId, type Size } from './progress';
import { finish, library, practiced, sync, type User } from './session';
import {
  STATUSES,
  localDay,
  planToday,
  wordState,
  type Card,
  type History,
  type Plan,
  type Status,
  type WordState,
} from './words';

export { SIZES };

export interface View {
  deck: Card[];
  states: ReadonlyMap<string, WordState>;
  by: Record<Status, Card[]>;
  history: History;
  plan: Plan;
  /** Today's practice is finished. */
  rested: boolean;
  size: Size;
  conflicts: { card: Card; known: boolean }[];
  /** Something is saved on this device only. */
  unsent: boolean;
  /** Nobody has chosen a level for this account yet. */
  fresh: boolean;
  offline: boolean;
}

export class Learner {
  private listeners = new Set<() => void>();
  private view: View | null = null;
  private stop: (() => void)[] = [];
  /** Words sorted in this visit, newest last. */
  trail: string[] = [];

  private constructor(
    readonly user: User,
    readonly catalog: Catalog,
    readonly progress: Progress,
    readonly practice: Practice,
  ) {
    progress.changed = practice.changed = () => this.publish();
    const refresh = () => {
      if (document.hidden) return;
      void progress.refresh();
      void practice.refresh();
    };
    const listen = (target: EventTarget, type: string, fn: (e: Event) => void) => {
      target.addEventListener(type, fn);
      this.stop.push(() => target.removeEventListener(type, fn));
    };
    listen(window, 'online', refresh);
    listen(window, 'focus', refresh);
    listen(document, 'visibilitychange', refresh);
    listen(window, 'storage', (e) => {
      if ((e as StorageEvent).key?.startsWith(progress.prefix)) refresh();
    });
    const renewal = setInterval(() => {
      if (!document.hidden) void catalog.renew().catch(() => {});
    }, 60000);
    this.stop.push(() => clearInterval(renewal));
  }

  static async open(user: User): Promise<Learner> {
    const progress = new Progress(user.id, sync(user));
    const practice = new Practice(user.id, finish(user), practiced(user));
    try {
      const [catalog] = await Promise.all([library(user), progress.refresh(), practice.refresh()]);
      if (progress.error || practice.error) throw Error('Load failed');
      const ids = catalog.deck.map((card) => card.id);
      if (!ids.every(validSenseId) || new Set(ids).size !== ids.length)
        throw Error('Invalid or duplicate sense ID');
      return new Learner(user, catalog, progress, practice);
    } catch (error) {
      progress.close();
      practice.close();
      throw error;
    }
  }

  close() {
    this.stop.forEach((fn) => fn());
    this.progress.close();
    this.practice.close();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private publish() {
    this.view = null;
    this.listeners.forEach((fn) => fn());
  }
  read = (): View => (this.view ??= this.compute());

  private compute(): View {
    const { deck } = this.catalog;
    const { history } = this.practice;
    const states = new Map(
      deck.map((card) => [card.id, wordState(this.progress.known(card.id), history[card.id])]),
    );
    const by = Object.fromEntries(
      STATUSES.map((s) => [s, deck.filter((card) => states.get(card.id)?.status === s)]),
    ) as Record<Status, Card[]>;
    const size = this.progress.size;
    const plan = planToday(deck, states, history, localDay(), size);
    return {
      deck,
      states,
      by,
      history,
      size,
      plan,
      rested: plan.done.length > 0 && !plan.left.length,
      conflicts: Object.entries(this.progress.conflicts).flatMap(([key, value]) => {
        const card = deck.find((c) => 'known:' + c.id === key);
        return card && typeof value === 'boolean' ? [{ card, known: value }] : [];
      }),
      fresh: !this.progress.fields.grade,
      unsent: this.progress.queue.length > 0 || this.practice.pending,
      offline: this.progress.error || this.practice.error,
    };
  }

  /** The only two ways to sort a card. */
  sort(card: Card, known: boolean) {
    this.progress.write({ ['known:' + card.id]: known });
  }
  /** Kindergarten is the only level with cards so far. */
  begin() {
    this.progress.write({ grade: 'K' });
  }
  setSize(size: Size) {
    this.progress.write({ practice: size });
  }
  finish(game: Game, results: Result[]) {
    this.practice.finish(game, results, localDay());
  }
  resolve(card: Card, known: boolean) {
    this.progress.resolve('known:' + card.id, known);
  }
  async retry() {
    await Promise.all([this.progress.refresh(), this.practice.refresh()]);
  }
}

export const useView = (learner: Learner): View =>
  useSyncExternalStore(learner.subscribe, learner.read);
