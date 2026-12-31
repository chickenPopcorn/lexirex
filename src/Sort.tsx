import { useEffect, useRef, useState } from 'react';
import rexOpen from '../design/ui/rex-open.webp';
import { Rex } from './bite';
import type { Learner, View } from './learner';
import { Painting } from './Painting';
import { Headword, Icon, Sign, Spread } from './parts';
import { go } from './route';
import { play, stop, useSound } from './sound';
import { calm, settled, turnPage } from './turn';
import type { Card } from './words';

const near = (width: number) => Math.min(120, width * 0.22);

/** The printed side of a word: its name, its sound and what it means. */
export function WordText({ card }: { card: Card }) {
  const { playing } = useSound();
  const { example } = card;
  const meaning = example?.voice ?? card.meaningVoice;
  return (
    <div className="word">
      <Headword card={card} onClick={() => play(card.voice)} />
      <button
        type="button"
        className="ipa"
        aria-label={'Hear ' + card.word}
        onClick={() => play(card.voice)}
      >
        <Icon name="bird" />
        <span>/{card.ipa}/</span>
      </button>
      <button
        type="button"
        className={'meaning' + (meaning && playing === meaning ? ' playing' : '')}
        disabled={!meaning}
        onClick={() => play(meaning)}
      >
        {example ? (
          <>
            {example.text.slice(0, example.start)}
            <mark>{example.text.slice(example.start, example.end)}</mark>
            {example.text.slice(example.end)}
          </>
        ) : (
          card.meaning
        )}
      </button>
      {example && (
        <cite>
          {example.title} · {example.location}
        </cite>
      )}
    </div>
  );
}

/** Say the word and then its meaning, once the page has finished turning. */
export function useNarration(card: Card | undefined) {
  useEffect(() => {
    if (!card) return;
    const timer = setTimeout(
      () => play(card.voice, card.example?.voice ?? card.meaningVoice),
      calm() ? 100 : 520,
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [card]);
}

/** One spread for each word. Swipe the picture left to Rex or right to the seedling. */
export function Sort({ learner, view }: { learner: Learner; view: View }) {
  const card = view.by.new[0];
  const picture = useRef<HTMLDivElement>(null);
  const [rex] = useState(() => new Rex());
  const seed = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const flying = useRef(false);
  const { trail } = learner;
  useNarration(card);
  useEffect(() => () => rex.close(), [rex]);

  useEffect(() => {
    if (!card) go({ page: trail.length ? 'sorted' : 'home' }, true);
  }, [card, trail]);

  /** Rex or the seedling grows as the picture gets closer. */
  const lean = (share: number) =>
    stage.current?.querySelector<HTMLElement>('.sheet')?.style.setProperty('--pull', String(share));
  const pull = (dx: number) => {
    const node = picture.current;
    if (!node) return;
    const width = node.offsetWidth;
    lean(Math.max(-1, Math.min(1, dx / near(width))));
    if (calm()) return;
    rex.pull(node, -dx / near(width));
    node.style.transform = dx ? `translateX(${dx}px) rotate(${(dx / width) * 11}deg)` : '';
  };

  function decide(known: boolean) {
    const node = picture.current;
    const goal = seed.current;
    if (!card || !node || !goal || flying.current || !settled()) return;
    flying.current = true;
    stop();
    const land = () => {
      flying.current = false;
      node.style.visibility = 'hidden';
      const last = view.by.new.length <= 1;
      const save = () => {
        learner.trail = [...trail, card.id];
        learner.sort(card, known);
      };
      // He may have left for another page during the bite. The answer still counts.
      if (!node.isConnected) return save();
      if (last) {
        save();
        go({ page: 'sorted' }, true);
      } else turnPage(save);
    };
    if (calm()) return land();
    lean(known ? -1 : 1);
    if (known) return void rex.eat(node).then(land);
    // The flight starts where the hand let go, but it is measured from the card's resting place.
    const start = getComputedStyle(node).transform;
    node.style.transform = '';
    const from = node.getBoundingClientRect();
    const to = goal.getBoundingClientRect();
    const x = to.left + to.width * 0.5 - (from.left + from.width / 2);
    const y = to.top + to.height * 0.35 - (from.top + from.height / 2);
    goal.classList.add('taking');
    node
      .animate(
        [
          { transform: start === 'none' ? 'translate(0,0)' : start, opacity: 1 },
          { opacity: 1, offset: 0.85 },
          {
            transform: `translate(${x}px, ${y}px) rotate(14deg) scale(.08)`,
            opacity: 0,
          },
        ],
        { duration: 380, easing: 'cubic-bezier(.45,.05,.75,.6)', fill: 'forwards' },
      )
      .finished.then(() => setTimeout(land, 90))
      .catch(land);
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') decide(true);
      else if (e.key === 'ArrowRight') decide(false);
      else if (e.key === 'Escape') cancel();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  function cancel() {
    const node = picture.current;
    if (!drag.current || !node) return;
    drag.current = null;
    const pose = node.style.transform;
    rex.leave();
    pull(0);
    if (pose && !calm())
      node.animate([{ transform: pose }, { transform: 'none' }], {
        duration: 220,
        easing: 'cubic-bezier(.22,.88,.36,1.12)',
      });
  }

  if (!card) return null;
  const first = view.deck.length - view.by.new.length < 2;
  return (
    <div
      ref={stage}
      className={'swipe' + (first ? ' first' : '')}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (!e.isPrimary || e.button !== 0 || flying.current || !target.closest('.sheet')) return;
        if (target.closest('.corner')) return;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const now = drag.current;
        if (now?.id !== e.pointerId) return;
        const dx = e.clientX - now.x;
        if (!now.moved) {
          // Let a tap reach the sound buttons, and let a vertical drag scroll.
          if (Math.hypot(dx, e.clientY - now.y) < 9) return;
          if (Math.abs(dx) < Math.abs(e.clientY - now.y)) {
            drag.current = null;
            return;
          }
          now.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        pull(dx);
      }}
      onPointerUp={(e) => {
        const now = drag.current;
        if (now?.id !== e.pointerId) return;
        const dx = e.clientX - now.x;
        if (!now.moved || Math.abs(dx) < near(picture.current?.offsetWidth ?? 0)) return cancel();
        drag.current = null;
        decide(dx < 0);
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        // A finger is captured by the picture first. Handing it over to this wrapper is not a cancel.
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <Spread
        key={card.id}
        page="sort"
        left={
          <>
            <div ref={picture} className="paper picture">
              <Painting card={card} sheets={learner.catalog.sheets} />
            </div>
          </>
        }
        right={<WordText card={card} />}
        over={
          <>
            <button
              type="button"
              className="corner rex"
              aria-label="I know it"
              onClick={() => decide(true)}
            >
              <img src={rexOpen} alt="" draggable={false} />
              <span aria-hidden="true">I know it</span>
            </button>
            <button
              ref={seed}
              type="button"
              className="corner seed"
              aria-label="Learn it"
              onClick={() => decide(false)}
            >
              <Icon name="sprout" />
              <span aria-hidden="true">Learn it</span>
            </button>
          </>
        }
      />
    </div>
  );
}

const NUMBERS = [
  'No',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];
export const count = (n: number, one: string, many = one + 's') =>
  `${NUMBERS[n] ?? n} ${n === 1 ? one : many}`;

/** What he just sorted, in two piles. */
export function Sorted({ learner, view }: { learner: Learner; view: View }) {
  const recent = learner.trail
    .toReversed()
    .flatMap((id) => view.deck.find((card) => card.id === id) ?? []);
  const known = recent.filter((card) => view.states.get(card.id)?.status === 'know');
  const chosen = recent.filter((card) => view.states.get(card.id)?.status !== 'know');
  const pile = (cards: Card[]) => (
    <div className="pile">
      {cards.slice(0, 6).map((card) => (
        <button key={card.id} type="button" className="chip" onClick={() => play(card.voice)}>
          <span className="paper">
            <img src={card.src} alt="" draggable={false} />
          </span>
          {card.word}
        </button>
      ))}
    </div>
  );
  return (
    <Spread
      page="sorted"
      left={
        <>
          <h1>I know</h1>
          {pile(known)}
        </>
      }
      right={
        <>
          <h2>
            {chosen.length ? count(chosen.length, 'word') + ' to learn' : 'You know them all'}
          </h2>
          {pile(chosen)}
          {view.plan.left.length ? (
            <Sign icon="next" label="Practice" shown onClick={() => go({ page: 'practice' })} />
          ) : (
            <Sign icon="home" label="Home" shown onClick={() => go({ page: 'home' })} />
          )}
        </>
      }
    />
  );
}
