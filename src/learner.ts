/** One signed-in learner: the deck, the saved choices and the practice days, as one store for the pages. */
import { useSyncExternalStore } from 'react';
import type { Catalog } from './library';
import { renewWith } from './links';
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
    const renew = this.keepLinks();
    const refresh = () => {
      if (document.hidden) return;
      renew();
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
  }

  /**
   * Links last an hour, and a tablet can sleep longer. Returns a check to run when it wakes.
   * A picture or sound that was asked for with an old link tries again with the new one.
   */
  private keepLinks(): () => void {
    const { catalog } = this;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let wait = 0;
    const mend = () => {
      for (const img of document.images) {
        const link = catalog.link(img.src);
        if (img.complete && !img.naturalWidth && link !== img.src) img.src = link;
      }
    };
    const check = () => {
      clearTimeout(retry);
      if (document.hidden) return;
      catalog.renew().then(
        () => {
          wait = 0;
          mend();
        },
        // The network is often a few seconds behind the screen.
        () => {
          wait = Math.min(60000, wait * 2 || 2000);
          clearTimeout(retry);
          retry = setTimeout(check, wait);
        },
      );
    };
    const failed = (e: Event) => {
      if (e.target instanceof HTMLImageElement) check();
    };
    const minute = setInterval(() => {
      if (!wait) check();
    }, 60000);
    // A failed picture does not bubble, so listen on the way down.
    document.addEventListener('error', failed, true);
    const forget = renewWith(async (old) => {
      await catalog.renew();
      return catalog.link(old);
    });
    this.stop.push(() => {
      forget();
      clearTimeout(retry);
      clearInterval(minute);
      document.removeEventListener('error', failed, true);
    });
    return check;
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
