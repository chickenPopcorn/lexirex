/** The small pieces every page shares. */
import { useRef, type ReactNode } from 'react';
import back from '../design/ui/icon-back.webp';
import bird from '../design/ui/icon-bird.webp';
import book from '../design/ui/icon-book.webp';
import home from '../design/ui/icon-home.webp';
import key from '../design/ui/icon-key.webp';
import leaf from '../design/ui/icon-leaf.webp';
import pencil from '../design/ui/icon-leaf-pencil.webp';
import moon from '../design/ui/icon-moon.webp';
import next from '../design/ui/icon-next.webp';
import sprout from '../design/ui/icon-sprout.webp';
import wordmark from '../design/ui/wordmark.webp';
import { useBend } from './bend';
import { go, type Route } from './route';
import { useSound } from './sound';
import { Sticker } from './Sticker';
import { headword, type Card, type WordState } from './words';

const ICONS = { back, bird, book, home, key, leaf, moon, next, pencil, sprout };
export type IconName = keyof typeof ICONS;

export const Icon = ({ name }: { name: IconName }) => (
  <img className="icon" src={ICONS[name]} alt="" draggable={false} />
);

/** A raised piece of paper with a painted sign on it. */
export function Sign(props: {
  icon: IconName;
  label: string;
  size?: 'big' | 'mid' | 'small';
  /** Print the label under the picture. Otherwise only screen readers get it. */
  shown?: boolean;
  className?: string;
  onClick: () => void;
}) {
  const { icon, label, size = 'mid', shown = false, className = '', onClick } = props;
  return (
    <button
      type="button"
      className={`paper sign ${size} ${shown ? 'named' : ''} ${className}`}
      aria-label={shown ? undefined : label}
      onClick={onClick}
    >
      <Icon name={icon} />
      {shown && <span>{label}</span>}
    </button>
  );
}

/** A leaf waits in pencil until the word has earned its paint. */
export const Leaves = ({ count, of = 3 }: { count: number; of?: number }) => (
  <span className="leaves" role="img" aria-label={count === 1 ? '1 leaf' : `${count} leaves`}>
    {Array.from({ length: of }, (_, i) => (
      <i key={i} className={i < count ? 'full' : ''}>
        <Icon name={i < count ? 'leaf' : 'pencil'} />
      </i>
    ))}
  </span>
);

/** A word in the album. Its sticker takes the place once he has started to learn it. */
export function Mini(props: {
  card: Card;
  state?: WordState | undefined;
  onClick: () => void;
  label?: string;
}) {
  const { card, state, onClick, label } = props;
  const growing = state?.status === 'learning' || state?.status === 'learned';
  return (
    <button type="button" className="mini" aria-label={label} onClick={onClick}>
      <Sticker card={card} waiting={state?.status === 'todo'} />
      <span>{card.word}</span>
      {growing && <Leaves count={state.leaves} />}
    </button>
  );
}

export function Headword({ card, onClick }: { card: Card; onClick: () => void }) {
  const { before, after, parts } = headword(card);
  const { playing } = useSound();
  return (
    <h1
      className="headword"
      style={{ '--letters': Math.max(7, card.word.length + parts.length / 2) }}
    >
      {before && <span className="context">{before} </span>}
      <button
        type="button"
        aria-label={card.word}
        className={playing === card.voice ? 'playing' : ''}
        onClick={onClick}
      >
        {parts.map((part, i) => (
          <span key={i}>
            {i > 0 && <i className="dot" />}
            {part}
          </span>
        ))}
      </button>
      {after && <span className="context"> {after}</span>}
    </h1>
  );
}

function NavLink({ to, icon, label }: { to: Route; icon: IconName; label: string }) {
  return (
    <button type="button" aria-label={label} onClick={() => go(to)}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}

/** The header, the open book and its two pages. */
export function Spread(props: {
  page: string;
  left: ReactNode;
  right: ReactNode;
  /** Pieces that lie across both pages. */
  over?: ReactNode;
  /** One leaf for each of today's words. */
  trail?: { done: number; now: number; total: number };
  nav?: boolean;
  /** Let print and painted buttons follow the curve of the pages. */
  bent?: boolean;
}) {
  const { page, left, right, over, trail, nav = true, bent = false } = props;
  const sheet = useRef<HTMLElement>(null);
  useBend(sheet, bent);
  return (
    <>
      <header className="top">
        <button
          type="button"
          className="brand"
          aria-label="Talesaurus, home"
          onClick={() => go({ page: 'home' })}
        >
          <img src={wordmark} alt="" draggable={false} />
        </button>
        {trail && (
          <span
            className="trail"
            role="img"
            aria-label={`${trail.done} of ${trail.total} words done today`}
          >
            {Array.from({ length: trail.total }, (_, i) => (
              <i
                key={i}
                className={i < trail.done ? 'full' : i < trail.done + trail.now ? 'now' : ''}
              >
                <Icon name="leaf" />
              </i>
            ))}
          </span>
        )}
        {nav && (
          <nav aria-label="Pages">
            {page !== 'home' && <NavLink to={{ page: 'home' }} icon="home" label="Home" />}
            <NavLink to={{ page: 'words' }} icon="book" label="My words" />
            <NavLink to={{ page: 'grown-ups' }} icon="key" label="Grown-ups" />
          </nav>
        )}
      </header>
      <main ref={sheet} className={`sheet p-${page}${bent ? ' bent' : ''}`}>
        <section className="page left">{left}</section>
        <section className="page right">{right}</section>
        {over}
      </main>
    </>
  );
}
