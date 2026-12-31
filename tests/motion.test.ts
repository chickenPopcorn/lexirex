import { expect, test } from 'vitest';
import { biteEdge } from '../src/bite';
import { lay } from '../src/Rope';

const spots = (twists: string[]) =>
  twists.map((twist) => {
    const [, x = '', y = ''] = /translate\((\S+) (\S+)\)/.exec(twist) ?? [];
    return { x: Number(x), y: Number(y) };
  });

test('a cord sags, and its wraps are evenly spaced from end to end', () => {
  const [a, b] = [
    { x: 100, y: 50 },
    { x: 400, y: 250 },
  ];
  const at = spots(lay(a, b).twists);
  const gaps = at.slice(1).map((p, i) => Math.hypot(p.x - (at[i]?.x ?? 0), p.y - (at[i]?.y ?? 0)));
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.2);
  expect(Math.hypot((at[0]?.x ?? 0) - a.x, (at[0]?.y ?? 0) - a.y)).toBeLessThan(6);
  expect(Math.hypot((at.at(-1)?.x ?? 0) - b.x, (at.at(-1)?.y ?? 0) - b.y)).toBeLessThan(6);
  const middle = at[Math.floor(at.length / 2)];
  expect(middle?.y).toBeGreaterThan(155);
});

test('a cord with no length has no wraps', () => {
  expect(lay({ x: 5, y: 5 }, { x: 5, y: 5 }).twists).toEqual([]);
});

test('the tooth marks scale with the short side and sit at mid height', () => {
  const { paper, fibers } = biteEdge(500, 400);
  expect(paper).toContain('H500 V400 H0');
  expect(fibers.startsWith('M0.00 246.00')).toBe(true);
  expect(fibers.endsWith('0.00 144.00')).toBe(true);
});
