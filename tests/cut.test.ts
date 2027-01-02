import { expect, test } from 'vitest';
import { outline, type Point } from '../src/cut';

const SIZE = 120;
/** A square of white paper with paint wherever the test says so. */
function paint(on: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4).fill(255);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (on(x, y)) data.set([180, 60, 40], (y * SIZE + x) * 4);
  return { data, width: SIZE };
}
const disc = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  Math.hypot(x - cx, y - cy) < r;
const reach = (loop: Point[], axis: 0 | 1) => {
  const all = loop.map((point) => point[axis]);
  return [Math.min(...all), Math.max(...all)];
};

test('the cut follows the paint with an even white rim', () => {
  const [loop = [], ...rest] = outline(paint(disc(60, 60, 25)), 6);
  expect(rest).toEqual([]);
  for (const [x, y] of loop) {
    const far = Math.hypot(x - 60, y - 60);
    expect(far).toBeGreaterThan(29);
    expect(far).toBeLessThan(33);
  }
});

test('a hole in the picture is not cut out', () => {
  const ring = (x: number, y: number) => disc(60, 60, 35)(x, y) && !disc(60, 60, 18)(x, y);
  expect(outline(paint(ring), 5)).toHaveLength(1);
});

test('close parts share one sticker and distant parts get their own', () => {
  const pair = (gap: number) =>
    paint((x, y) => disc(40, 60, 12)(x, y) || disc(64 + gap, 60, 12)(x, y));
  expect(outline(pair(4), 5)).toHaveLength(1);
  expect(outline(pair(24), 5)).toHaveLength(2);
});

test('the grain of the paper is not paint', () => {
  expect(
    outline(
      paint((x, y) => x % 30 === 7 && y % 30 === 7),
      5,
    ),
  ).toEqual([]);
  expect(
    outline(
      paint(() => false),
      5,
    ),
  ).toEqual([]);
});

test('a picture that fills its paper is still cut inside it', () => {
  const [loop = []] = outline(
    paint(() => true),
    5,
  );
  for (const axis of [0, 1] as const) {
    const [low = -1, high = SIZE] = reach(loop, axis);
    expect(low).toBeGreaterThanOrEqual(0);
    expect(high).toBeLessThanOrEqual(SIZE - 1);
  }
});
