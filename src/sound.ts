/** One player, so two sounds can never overlap. */
import { useSyncExternalStore } from 'react';
import { currentLink } from './links';

interface State {
  /** The clip that is playing, for highlighting its button. */
  playing: string;
  /** Shown when the browser blocks sound or a clip fails. */
  problem: { text: string; retry: () => void } | null;
}
let state: State = { playing: '', problem: null };
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((fn) => fn());
};

const player = new Audio();
let turn = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function stop() {
  turn++;
  clearTimeout(timer);
  player.pause();
  if (state.playing || state.problem) set({ playing: '', problem: null });
}

/** Play clips one after another. Missing clips are skipped. */
export function play(...clips: (string | undefined)[]) {
  const [src, ...rest] = clips.filter((clip): clip is string => !!clip);
  stop();
  if (!src) return;
  const mine = turn;
  player.src = src;
  player.onended = () => {
    if (mine !== turn) return;
    set({ playing: '', problem: null });
    if (rest.length) timer = setTimeout(() => play(...rest), 250);
  };
  player.play().then(
    () => {
      if (mine === turn && !player.ended) set({ playing: src, problem: null });
    },
    async (error: unknown) => {
      const name = error instanceof Error ? error.name : '';
      if (mine !== turn || name === 'AbortError') return;
      if (name !== 'NotAllowedError') {
        const link = await currentLink(src);
        if (mine !== turn) return;
        if (link !== src) return play(link, ...rest);
      }
      const text = name === 'NotAllowedError' ? 'Tap to hear the sound.' : 'Sound unavailable.';
      set({ playing: '', problem: { text, retry: () => play(src, ...rest) } });
    },
  );
}

export const useSound = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
addEventListener('pagehide', stop);
