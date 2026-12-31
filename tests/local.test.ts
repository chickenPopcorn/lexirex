import { expect, test } from 'vitest';
import { connection } from '../build/connection';
import { isReviewer } from '../build/local';

test('the local library requires a verified matching Supabase identity', async () => {
  const getUser = async (token: string) =>
    token === 'invalid' ? null : { id: token, confirmed: token !== 'pending' };
  expect(await isReviewer(undefined, 'a', getUser)).toBe(false);
  expect(await isReviewer('Bearer a', undefined, getUser)).toBe(false);
  expect(await isReviewer('Bearer b', 'a', getUser)).toBe(false);
  expect(await isReviewer('Bearer pending', 'pending', getUser)).toBe(false);
  expect(await isReviewer('Bearer invalid', 'invalid', getUser)).toBe(false);
  expect(await isReviewer('Bearer a', 'a', getUser)).toBe(true);
});

test('only an HTTPS project and a publishable key can enter the bundle', () => {
  const url = 'https://sample.supabase.co';
  const set = (address: string, key: string) =>
    connection(
      { TALESAURUS_SUPABASE_URL: address, TALESAURUS_SUPABASE_PUBLISHABLE_KEY: key },
      false,
    );
  expect(set(url + '/', 'sb_publishable_x')).toEqual({
    __SUPABASE_URL__: JSON.stringify(url),
    __SUPABASE_KEY__: '"sb_publishable_x"',
  });
  expect(() => set(url, 'sb_secret_x')).toThrow(/never bundled/);
  expect(() => set('http://sample.supabase.co', 'sb_publishable_x')).toThrow();
  expect(() => set('', 'sb_publishable_x')).toThrow();
  expect(set('', '')).toEqual({ __SUPABASE_URL__: '""', __SUPABASE_KEY__: '""' });
  expect(() => connection({}, true)).toThrow();
});
