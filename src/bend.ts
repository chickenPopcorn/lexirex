/** Print and paint follow the curved pages of the book. Cards and tiles are objects that lie on it. */
import { useLayoutEffect, type RefObject } from 'react';

/**
 * The shape of the pages in book.webp, from the outer edge to the spine. Each row holds the share of the
 * open book's width, then how far the page has moved at its top and at its bottom, as a percentage of the
 * book's height. Up is negative.
 */
const CURVE = [
  [0, 0, 0],
  [0.07, -0.5, -0.3],
  [0.138, -1.2, -0.7],
  [0.2, -2.3, -1.1],
  [0.26, -3.3, -1.6],
  [0.337, -3.85, -2],
  [0.41, -3.1, -1.5],
  [0.44, -2.1, -0.7],
  [0.466, -0.8, 0.5],
  [0.485, 0.7, 1.3],
  [0.5, 1.8, 2],
] as const;
/** Straight letters on the full curve look like a mistake, so they follow part of it. */
const SHARE = 0.62;

const within = (value: number, most: number) => Math.max(0, Math.min(most, value));

/** How far print moves with the page at a point of the open book. All values are shares of the book. */
export function rise(x: number, y: number): number {
  const from = within(x > 0.5 ? 1 - x : x, 0.5);
  const down = within(y, 1);
  let moved = 0;
  CURVE.forEach((end, i) => {
    const start = CURVE[i - 1];
    if (!start || from < start[0] || from > end[0]) return;
    const at = (row: readonly [number, number, number]) => row[1] + (row[2] - row[1]) * down;
    moved = at(start) + ((at(end) - at(start)) * (from - start[0])) / (end[0] - start[0]);
  });
  return (moved * SHARE) / 100;
}

/** Groups are only layout, so each piece inside them finds its own slope. */
const GROUPS = '.stacks, .grid, .sizes, .grades, .pair, .account, .conflict';
const PRINTED = `.page > :not(${GROUPS}, img, .sign), .page > :is(${GROUPS}) > *`;

/** Tilt everything printed on the open book. A phone shows one flat sheet, so nothing tilts there. */
export function useBend(sheet: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const book = sheet.current;
    if (!on || !book) return;
    const printed = [...book.querySelectorAll<HTMLElement>(PRINTED)];
    const level = () => {
      for (const piece of printed) piece.style.transform = '';
    };
    const bend = () => {
      // Measure the pieces where the layout put them.
      level();
      if (innerWidth <= 900) return;
      const all = book.getBoundingClientRect();
      const poses = printed.map((piece) => {
        const box = piece.getBoundingClientRect();
        const x = (box.left + box.width / 2 - all.left) / all.width;
        const y = (box.top + box.height / 2 - all.top) / all.height;
        const half = Math.max(30, box.width / 2) / all.width;
        // The outer part of each page keeps its place, so the margins stay as they are set.
        const lift = rise(x, y) - rise(x < 0.5 ? 0.2 : 0.8, y);
        const slope = (rise(x + half, y) - rise(x - half, y)) / (2 * half);
        // Some groups are zoomed to fit a short window, and a transform is zoomed with them.
        const zoom = box.width / piece.offsetWidth || 1;
        return [(lift * all.height) / zoom, (slope * all.height) / all.width] as const;
      });
      printed.forEach((piece, i) => {
        const [lift, slope] = poses[i] ?? [0, 0];
        piece.style.transform = `translateY(${lift.toFixed(2)}px) skewY(${Math.atan(slope).toFixed(4)}rad)`;
      });
    };
    bend();
    const watch = new ResizeObserver(bend);
    for (const piece of [book, ...printed]) watch.observe(piece);
    return () => {
      watch.disconnect();
      level();
    };
  });
}
