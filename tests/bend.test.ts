import { expect, test } from 'vitest';
import { rise } from '../src/bend';

test('the page rises toward its middle and drops into the spine', () => {
  expect(rise(0, 0)).toBeCloseTo(0);
  expect(rise(0.337, 0)).toBeLessThan(rise(0.2, 0));
  expect(rise(0.337, 0)).toBeLessThan(rise(0.337, 1));
  expect(rise(0.5, 0)).toBeGreaterThan(0);
});

test('both pages have the same shape, and nothing outside the book moves further', () => {
  for (const x of [0.05, 0.2, 0.33, 0.45]) expect(rise(1 - x, 0.4)).toBeCloseTo(rise(x, 0.4));
  expect(rise(-0.2, 0.5)).toBeCloseTo(rise(0, 0.5));
  expect(rise(0.3, 2)).toBeCloseTo(rise(0.3, 1));
});
