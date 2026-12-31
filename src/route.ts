/** Pages have real addresses, so the browser's back button turns the page back. */
import { useEffect, useState } from 'react';
import { stop } from './sound';
import { turnPage } from './turn';
import type { Status } from './words';

export type Shelf = Exclude<Status, 'new'>;
export type Route =
  | { page: 'home' | 'sort' | 'sorted' | 'practice' | 'done' | 'words' | 'grown-ups' | 'fix' }
  | { page: 'shelf'; shelf: Shelf }
  | { page: 'word'; id: string };

const PLAIN = ['home', 'sort', 'sorted', 'practice', 'done', 'words', 'grown-ups', 'fix'] as const;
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
  'word',
  'grown-ups',
  'fix',
];

export function parse(hash: string): Route {
  const [page = '', rest = ''] = hash.replace(/^#/, '').split('/');
  const plain = PLAIN.find((name) => name === page);
  if (plain) return { page: plain };
  const shelf = SHELVES.find((name) => name === rest);
  if (page === 'shelf' && shelf) return { page: 'shelf', shelf };
  if (page === 'word' && rest) return { page: 'word', id: decodeURIComponent(rest) };
  return { page: 'home' };
}

export const href = (route: Route): string => {
  if (route.page === 'shelf') return '#shelf/' + route.shelf;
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
      const back = ORDER.indexOf(next.page) < ORDER.indexOf(current.page);
      current = next;
      stop();
      turnPage(() => setRoute(next), back);
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return route;
}
