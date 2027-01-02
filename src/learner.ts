/** One signed-in learner: the deck, the saved choices and the practice days, as one store for the pages. */
import { useSyncExternalStore } from 'react';
import type { Catalog, Grade } from './library';
import { renewWith } from './links';
import { Practice, type Game, type Result } from './practice';
import { Progress, SIZES, validSenseId, type Size } from './progress';
import { finish, grades, library, practiced, sync, type User } from './session';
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
  conflicts: { id: string; word: string; known: boolean }[];
  /** Something is saved on this device only. */
  unsent: boolean;
  /** The open grade. An account without cards has none. */
  grade: Grade | undefined;
  grades: readonly Grade[];
  /** The saved grade is another one, so it was chosen on another device. */
  moved: boolean;
  /** Nobody has chosen a grade for this account yet. */
  fresh: boolean;
  offline: boolean;
}

/** A grade can open once it has words. */
const opens = (shelf: readonly Grade[], id: string | undefined) =>
  shelf.find((grade) => grade.id === id && grade.words > 0);

async function cards(user: User, grade: string): Promise<Catalog> {
  const catalog = await library(user, grade);
  const ids = catalog.deck.map((card) => card.id);
  if (!ids.every(validSenseId) || new Set(ids).size !== ids.length)
    throw Error('Invalid or duplicate sense ID');
  return catalog;
}

export class Learner {
  private listeners = new Set<() => void>();
  private view: View | null = null;
  private stop: (() => void)[] = [];
  /** Words sorted in this visit, newest last. */
  trail: string[] = [];
  private choice = 0;

  private constructor(
    readonly user: User,
    private readonly grades: readonly Grade[],
    private grade: Grade | undefined,
    public catalog: Catalog,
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
    let retry: ReturnType<typeof setTimeout> | undefined;
    let wait = 0;
    const mend = () => {
      for (const img of document.images) {
        const link = this.catalog.link(img.src);
        if (img.complete && !img.naturalWidth && link !== img.src) img.src = link;
      }
    };
    const check = () => {
      clearTimeout(retry);
      if (document.hidden) return;
      this.catalog.renew().then(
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
      await this.catalog.renew();
      return this.catalog.link(old);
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
      const [shelf] = await Promise.all([grades(user), progress.refresh(), practice.refresh()]);
      if (progress.error || practice.error) throw Error('Load failed');
      const grade = opens(shelf, progress.grade) ?? shelf.find((each) => each.words > 0);
      const catalog = await cards(user, grade?.id ?? 'K');
      return new Learner(user, shelf, grade, catalog, progress, practice);
    } catch (error) {
      progress.close();
      practice.close();
      throw error;
    }
  }

  close() {
    this.stay();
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
    const saved = opens(this.grades, this.progress.grade);
    return {
      deck,
      states,
      by,
      history,
      size,
      plan,
      rested: plan.done.length > 0 && !plan.left.length,
      conflicts: Object.entries(this.progress.conflicts).flatMap(([key, value]) => {
        if (!key.startsWith('known:') || typeof value !== 'boolean') return [];
        const id = key.slice(6);
        // The word can belong to a grade that is not open. Its ID starts with its name.
        const word = deck.find((card) => card.id === id)?.word ?? id.split('.')[0] ?? id;
        return [{ id, word, known: value }];
      }),
      grade: this.grade,
      grades: this.grades,
      moved: !!saved && saved !== this.grade,
      fresh: !this.progress.grade,
      unsent: this.progress.queue.length > 0 || this.practice.pending,
      offline: this.progress.error || this.practice.error,
    };
  }

  /** The only two ways to sort a card. */
  sort(card: Card, known: boolean) {
    this.progress.write({ ['known:' + card.id]: known });
  }
  /**
   * Open another grade and save the choice. Its cards load first, so a lost connection changes nothing.
   * Answers belong to the words, so every grade keeps its own progress. False means nothing changed.
   */
  async choose(id: string, show = (update: () => void) => update()): Promise<boolean> {
    const grade = opens(this.grades, id);
    if (!grade) return false;
    const choice = ++this.choice;
    // Another device may have changed the grade since the last look, and the server refuses a stale edit.
    const [catalog] = await Promise.all([
      grade === this.grade ? this.catalog : cards(this.user, id),
      this.progress.refresh(),
    ]);
    // A later choice or a sign-out wins.
    if (choice !== this.choice) return false;
    show(() => {
      if (grade !== this.grade) this.trail = [];
      this.catalog = catalog;
      this.grade = grade;
      this.progress.write({ grade: id });
      this.publish();
    });
    return true;
  }
  /** Forget a grade that is still loading. */
  stay() {
    this.choice++;
  }
  /** Open the grade that was chosen on another device. */
  follow() {
    return this.choose(this.progress.grade ?? '');
  }
  setSize(size: Size) {
    this.progress.write({ practice: size });
  }
  finish(game: Game, results: Result[]) {
    this.practice.finish(game, results, localDay());
  }
  resolve(id: string, known: boolean) {
    this.progress.resolve('known:' + id, known);
  }
  async retry() {
    await Promise.all([this.progress.refresh(), this.practice.refresh()]);
  }
}

export const useView = (learner: Learner): View =>
  useSyncExternalStore(learner.subscribe, learner.read);
