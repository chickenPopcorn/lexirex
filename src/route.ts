/** Pages have real addresses, so the browser's back button turns the page back. */
import { useEffect, useState } from 'react';
import { stop } from './sound';
import { turnPage } from './turn';
import { STATUSES, type Status } from './words';

export type Shelf = Exclude<Status, 'new'>;
/** The words a grown-up can list. */
export type Listed = Status | 'all';
export type Route =
  | {
      page:
        'home' | 'sort' | 'sorted' | 'practice' | 'done' | 'words' | 'grown-ups' | 'grades' | 'fix';
    }
  | { page: 'shelf'; shelf: Shelf }
  /** One opening of a long list. The first is 0. */
  | { page: 'list'; list: Listed; at: number }
  | { page: 'word'; id: string };

const PLAIN = [
  'home',
  'sort',
  'sorted',
  'practice',
  'done',
  'words',
  'grown-ups',
  'grades',
  'fix',
] as const;
const SHELVES: readonly Shelf[] = ['know', 'learned', 'learning', 'todo'];
/** Reading order. Moving to an earlier page turns the leaf the other way. */
const ORDER = [
  'home',
  'sort',
  'sorted',
  'practice',
  'done',
  'words',
  'shelf',
  'grown-ups',
  'grades',
  'fix',
  'list',
  'word',
];
const place = (route: Route) =>
  ORDER.indexOf(route.page) + (route.page === 'list' ? 1 - 1 / (route.at + 1) : 0);

export function parse(hash: string): Route {
  const [page = '', rest = '', opening = ''] = hash.replace(/^#/, '').split('/');
  const plain = PLAIN.find((name) => name === page);
  if (plain) return { page: plain };
  const shelf = SHELVES.find((name) => name === rest);
  if (page === 'shelf' && shelf) return { page: 'shelf', shelf };
  const list = (['all', ...STATUSES] as const).find((name) => name === rest);
  if (page === 'list' && list)
    return { page: 'list', list, at: /^[1-9]\d{0,3}$/.test(opening) ? Number(opening) - 1 : 0 };
  if (page === 'word' && rest) return { page: 'word', id: decodeURIComponent(rest) };
  return { page: 'home' };
}

export const href = (route: Route): string => {
  if (route.page === 'shelf') return '#shelf/' + route.shelf;
  if (route.page === 'list') return '#list/' + route.list + (route.at ? '/' + (route.at + 1) : '');
  if (route.page === 'word') return '#word/' + encodeURIComponent(route.id);
  return '#' + route.page;
};

export function go(route: Route, replace = false) {
  if (replace) {
    history.replaceState(null, '', href(route));
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = href(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    let current = parse(location.hash);
    const change = () => {
      const next = parse(location.hash);
      if (href(next) === href(current)) return;
      const back = place(next) < place(current);
      current = next;
      stop();
      turnPage(() => setRoute(next), back);
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return route;
}
