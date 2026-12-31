import { useEffect, useRef, useState } from 'react';
import rexFull from '../design/ui/rex-full.webp';
import rexOpen from '../design/ui/rex-open.webp';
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
  // Turning back shows a sorted card again. Its saved answer stays until he gives a new one.
  const [again, setAgain] = useState<Card | null>(null);
  const card = again ?? view.by.new[0];
  const picture = useRef<HTMLDivElement>(null);
  const rex = useRef<HTMLButtonElement>(null);
  const seed = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const flying = useRef(false);
  const { trail } = learner;
  useNarration(card);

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
    if (!calm())
      node.style.transform = dx ? `translateX(${dx}px) rotate(${(dx / width) * 11}deg)` : '';
  };

  function decide(known: boolean) {
    const node = picture.current;
    const goal = (known ? rex : seed).current;
    if (!card || !node || !goal || flying.current || !settled()) return;
    flying.current = true;
    stop();
    const land = () => {
      flying.current = false;
      node.style.visibility = 'hidden';
      const last = view.by.new.length - (again ? 0 : 1) <= 0;
      const save = () => {
        learner.trail = [...trail.filter((id) => id !== card.id), card.id];
        setAgain(null);
        learner.sort(card, known);
      };
      if (last) {
        save();
        go({ page: 'sorted' }, true);
      } else turnPage(save);
    };
    if (calm()) return land();
    // The flight starts where the hand let go, but it is measured from the card's resting place.
    const start = getComputedStyle(node).transform;
    node.style.transform = '';
    const from = node.getBoundingClientRect();
    const to = goal.getBoundingClientRect();
    const x = to.left + to.width * (known ? 0.72 : 0.5) - (from.left + from.width / 2);
    const y = to.top + to.height * (known ? 0.42 : 0.35) - (from.top + from.height / 2);
    lean(known ? -1 : 1);
    goal.classList.add('taking');
    node
      .animate(
        [
          { transform: start === 'none' ? 'translate(0,0)' : start, opacity: 1 },
          { opacity: 1, offset: 0.85 },
          {
            transform: `translate(${x}px, ${y}px) rotate(${known ? -14 : 14}deg) scale(.08)`,
            opacity: 0,
          },
        ],
        { duration: known ? 420 : 380, easing: 'cubic-bezier(.45,.05,.75,.6)', fill: 'forwards' },
      )
      .finished.then(() => setTimeout(land, known ? 190 : 90))
      .catch(land);
  }

  function undo() {
    const id = trail.at(-1);
    const previous = view.deck.find((c) => c.id === id);
    if (!previous || flying.current || !settled()) return;
    turnPage(() => {
      learner.trail = trail.slice(0, -1);
      setAgain(previous);
    }, true);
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
    pull(0);
    if (pose && !calm())
      node.animate([{ transform: pose }, { transform: 'none' }], {
        duration: 220,
        easing: 'cubic-bezier(.22,.88,.36,1.12)',
      });
  }

  if (!card) return null;
  const first = trail.length < 2 && view.deck.length - view.by.new.length < 2;
  return (
    <div
      ref={stage}
      className={'swipe' + (first ? ' first' : '')}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (!e.isPrimary || e.button !== 0 || flying.current || !target.closest('.sheet')) return;
        if (target.closest('.corner, .back-one')) return;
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
            {trail.length > 0 && (
              <Sign
                icon="back"
                label="Go back one word"
                size="small"
                className="back-one"
                onClick={undo}
              />
            )}
          </>
        }
        right={<WordText card={card} />}
        over={
          <>
            <button
              ref={rex}
              type="button"
              className="corner rex"
              aria-label="I know it"
              onClick={() => decide(true)}
            >
              <img className="open" src={rexOpen} alt="" draggable={false} />
              <img className="full" src={rexFull} alt="" draggable={false} />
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
