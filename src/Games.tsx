import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import rexSleep from '../design/ui/rex-sleep.webp';
import ochre from '../design/ui/stroke-ochre.webp';
import sage from '../design/ui/stroke-sage.webp';
import wash from '../design/ui/wash-sage.webp';
import type { Learner, View } from './learner';
import { Painting } from './Painting';
import { Icon, Mini, Sign, Spread } from './parts';
import type { Game, Result } from './practice';
import { Rope, RopeColors, type Point } from './Rope';
import { go } from './route';
import { play, stop, useSound } from './sound';
import { settled, turnPage, usingKeyboard } from './turn';
import { canSpell, choices, groups, letters, localDay, pairs, shuffled, type Card } from './words';

const MISS = 1000;
/** Time to look at the answer after its word has been heard. */
const LOOK = 900;
/** A clip that never ends must not hold the page. */
const STUCK = 6000;

interface StepProps {
  deck: readonly Card[];
  record: (result: Result) => void;
  next: () => void;
  trail: { done: number; now: number; total: number };
}

type Stage = { game: Game; group: number; index: number };

/** Today's words in short rounds: hear and find, match, then spell. */
export function Practice({ learner, view }: { learner: Learner; view: View }) {
  // Today's words are chosen once, so finishing a round cannot reshuffle the ones ahead.
  const [today] = useState(() => view.plan.left);
  const [before] = useState(() => view.plan.done.length);
  const [stage, setStage] = useState<Stage>({ game: 'listen', group: 0, index: 0 });
  const results = useRef<Result[]>([]);
  const rounds = groups(today);
  const round = rounds[stage.group];
  const seed = localDay() + stage.group;

  useEffect(() => {
    if (!round) go({ page: view.rested ? 'done' : 'home' }, true);
  }, [round, view.rested]);
  if (!round) return null;

  const spelling = round.filter(canSpell);
  const steps: Record<Game, number> = {
    listen: round.length,
    match: 1,
    spell: spelling.length,
  };
  const card = (stage.game === 'spell' ? spelling : round)[stage.index];

  function next() {
    if (!settled()) return;
    stop();
    if (stage.index + 1 < steps[stage.game])
      return turnPage(() => setStage({ ...stage, index: stage.index + 1 }));
    const finished = results.current;
    results.current = [];
    const order: Game[] = ['listen', 'match', 'spell'];
    const after = order.slice(order.indexOf(stage.game) + 1).find((game) => steps[game] > 0);
    const more = after !== undefined || stage.group + 1 < rounds.length;
    learner.finish(stage.game, finished);
    if (!more) return go({ page: 'done' }, true);
    turnPage(() =>
      setStage(
        after
          ? { game: after, group: stage.group, index: 0 }
          : { game: 'listen', group: stage.group + 1, index: 0 },
      ),
    );
  }

  const passed = rounds.slice(0, stage.group).reduce((n, group) => n + group.length, 0);
  const shared: StepProps = {
    deck: view.deck,
    record: (result) => results.current.push(result),
    next,
    trail: { done: before + passed, now: round.length, total: before + today.length },
  };
  const key = `${stage.group}.${stage.game}.${stage.index}`;
  if (stage.game === 'match')
    return (
      <Match
        key={key}
        {...shared}
        round={round}
        cards={pairs(round, view.states, view.deck)}
        seed={seed}
      />
    );
  if (!card) return null;
  if (stage.game === 'listen') return <Listen key={key} {...shared} card={card} seed={seed} />;
  return <Spell key={key} {...shared} card={card} seed={seed} sheets={learner.catalog.sheets} />;
}

function useSay(card: Card | undefined) {
  useEffect(() => {
    if (!card) return;
    const timer = setTimeout(() => play(card.voice), 560);
    return () => clearTimeout(timer);
  }, [card]);
}

/** Once the answer is right and its word has been heard, the page turns by itself. */
function useTurn(done: boolean, next: () => void) {
  const { playing } = useSound();
  const turn = useEffectEvent(next);
  useEffect(() => {
    if (!done) return;
    // Hearing the word again starts the wait again. A hidden page waits until he is back.
    const go = () => {
      if (!document.hidden) return turn();
      document.addEventListener('visibilitychange', go, { once: true });
    };
    const timer = setTimeout(go, playing ? STUCK : LOOK);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', go);
    };
  }, [done, playing]);
}

function Listen({
  card,
  deck,
  seed,
  record,
  next,
  trail,
}: StepProps & { card: Card; seed: string }) {
  const [options] = useState(() => choices(card, deck, seed));
  const [wrong, setWrong] = useState<Card[]>([]);
  const [found, setFound] = useState(false);
  useSay(card);
  useTurn(found, next);
  const last = wrong.at(-1);
  function choose(option: Card) {
    if (!settled() || found || wrong.includes(option)) return;
    const correct = option === card;
    record({ sense: card.id, correct });
    if (correct) setFound(true);
    else setWrong([...wrong, option]);
    play(card.voice);
  }
  return (
    <Spread
      page="listen"
      trail={trail}
      left={
        <div className="ask">
          <Sign
            icon="bird"
            label="Hear the word again"
            size="big"
            onClick={() => play(card.voice)}
          />
          <h1>Which one is it?</h1>
          <p className="say" role="status">
            {found ? `Yes, ${card.word}.` : last ? `That one is ${last.word}. Listen again.` : ''}
          </p>
        </div>
      }
      right={options.map((option) => {
        const right = found && option === card;
        const missed = wrong.includes(option);
        const hint = !found && wrong.length > 1 && option === card;
        return (
          <button
            key={option.id}
            type="button"
            className={`paper row ${right ? 'right' : ''} ${missed ? 'wrong' : ''} ${hint ? 'hint' : ''}`}
            aria-label={option.alt}
            aria-disabled={found || missed}
            onClick={() => choose(option)}
          >
            <span className="art">
              <img className="halo" src={wash} alt="" draggable={false} />
              <img src={option.src} alt="" draggable={false} />
            </span>
            {(right || missed) && <b>{option.word}</b>}
          </button>
        );
      })}
    />
  );
}

type Side = 'picture' | 'name';
interface Pick {
  side: Side;
  card: Card;
}

function Match(props: StepProps & { round: Card[]; cards: Card[]; seed: string }) {
  const { round, cards, seed, record, next, trail } = props;
  const [columns] = useState(() => {
    const pictures = shuffled(cards, seed + 'p');
    let names = shuffled(cards, seed + 'n');
    // Never line every word up with its own picture.
    if (names.every((card, i) => card === pictures[i]))
      names = [...names.slice(1), ...names.slice(0, 1)];
    return { pictures, names };
  });
  const [picked, setPicked] = useState<Pick | null>(null);
  const [joined, setJoined] = useState<{ card: Card; back: boolean }[]>([]);
  const [wrong, setWrong] = useState<Pick[]>([]);
  const board = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ends, setEnds] = useState<[Point, Point][]>([]);
  const [hand, setHand] = useState<{ pick: Pick; from: Point; to: Point } | null>(null);
  const from = useRef<{ pick: Pick; x: number; y: number; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const same = (a: Pick, b: Pick) => a.side === b.side && a.card === b.card;
  const isJoined = (card: Card) => joined.some((pair) => pair.card === card);

  /** The eyelet of a card at rest: just inside the edge that faces the other column. */
  const eyelet = ({ side, card }: Pick): Point => {
    const node = board.current?.querySelector<HTMLElement>(
      `[data-side="${side}"][data-card="${card.id}"]`,
    );
    if (!node) return { x: 0, y: 0 };
    const inset = Math.min(10, node.offsetWidth * 0.045);
    return {
      x: node.offsetLeft + (side === 'picture' ? node.offsetWidth - inset : inset),
      y: node.offsetTop + node.offsetHeight / 2,
    };
  };
  useEffect(() => {
    if (!board.current) return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    watch.observe(board.current);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    setEnds(
      joined.map(({ card }) => [eyelet({ side: 'picture', card }), eyelet({ side: 'name', card })]),
    );
  }, [joined, size]);

  function join(a: Pick, b: Pick) {
    setPicked(null);
    clearTimeout(timer.current);
    if (a.card === b.card) {
      setJoined([...joined, { card: a.card, back: a.side === 'name' }]);
      setWrong([]);
      if (round.includes(a.card)) record({ sense: a.card.id, correct: true });
      play(a.card.voice);
      return;
    }
    const [picture, name] = a.side === 'picture' ? [a.card, b.card] : [b.card, a.card];
    const slipped = round.includes(picture) ? picture : name;
    if (round.includes(slipped)) record({ sense: slipped.id, correct: false });
    setWrong([a, b]);
    play(picture.voice);
    timer.current = setTimeout(() => setWrong([]), MISS);
  }
  function tap(pick: Pick) {
    if (!settled() || isJoined(pick.card)) return;
    if (picked && picked.side !== pick.side) return join(picked, pick);
    setPicked(pick);
    if (pick.side === 'picture') play(pick.card.voice);
  }

  const release = (node: HTMLElement) => {
    from.current = null;
    node.style.transform = '';
    setHand(null);
  };
  /** The free card in the other column under the pointer. */
  const under = (e: PointerEvent, side: Side) => {
    const node = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((hit) => hit.closest<HTMLElement>('#root [data-card]'))
      .find((hit) => hit && hit.dataset.side !== side);
    const card = cards.find((other) => other.id === node?.dataset.card);
    return card && !isJoined(card) ? card : undefined;
  };
  const other = (side: Side): Side => (side === 'picture' ? 'name' : 'picture');
  const drag = (pick: Pick) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      swallow.current = false;
      if (e.button !== 0 || !e.isPrimary || isJoined(pick.card) || !settled()) return;
      from.current = { pick, x: e.clientX, y: e.clientY, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const start = from.current;
      const box = board.current?.getBoundingClientRect();
      if (!start || !box) return;
      const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
      if (!start.moved && Math.hypot(dx, dy) < 12) return;
      if (!start.moved) {
        start.moved = true;
        setPicked(pick);
      }
      // The whole card follows the hand and the cord runs from its empty place.
      e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`;
      const over = under(e, pick.side);
      const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value));
      setHand({
        pick,
        from: eyelet(pick),
        to: over
          ? eyelet({ side: other(pick.side), card: over })
          : {
              x: clamp(e.clientX - box.left, box.width),
              y: clamp(e.clientY - box.top, box.height),
            },
      });
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      const start = from.current;
      const card = start?.moved ? under(e, pick.side) : undefined;
      release(e.currentTarget);
      if (!start?.moved) return;
      swallow.current = true;
      if (card) join(pick, { side: other(pick.side), card });
      else setPicked(null);
    },
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => release(e.currentTarget),
    onClick: () => {
      if (swallow.current) swallow.current = false;
      else tap(pick);
    },
  });

  const tile = (side: Side, card: Card, body: ReactNode) => {
    const pick = { side, card };
    const done = isJoined(card);
    const on = picked !== null && same(picked, pick);
    const miss = wrong.some((w) => same(w, pick));
    return (
      <button
        key={card.id}
        type="button"
        data-card={card.id}
        data-side={side}
        className={`paper tile of-${side} ${done ? 'right' : ''} ${on ? 'picked' : ''} ${hand && same(hand.pick, pick) ? 'held' : ''} ${miss ? 'wrong' : ''}`}
        aria-label={side === 'picture' ? card.alt : card.word}
        aria-pressed={on || done}
        {...drag(pick)}
      >
        <img className="brush" src={side === 'picture' ? sage : ochre} alt="" draggable={false} />
        {body}
      </button>
    );
  };
  // A wider board gets a thicker cord.
  const weight = Math.max(1, Math.min(1.6, size.width / 660));
  useTurn(joined.length === cards.length, next);
  return (
    <Spread
      page="match"
      trail={trail}
      left={null}
      right={null}
      over={
        <div ref={board} className="board">
          <h1 className="unseen">Match each picture to its word</h1>
          <div className="column">
            {columns.pictures.map((card) =>
              tile('picture', card, <img src={card.src} alt="" draggable={false} />),
            )}
          </div>
          <svg aria-hidden="true">
            <RopeColors />
            {joined.map(({ card, back }, i) => {
              const pair = ends[i];
              return (
                pair && (
                  <Rope
                    key={card.id}
                    from={pair[0]}
                    to={pair[1]}
                    color={i}
                    weight={weight}
                    back={back}
                  />
                )
              );
            })}
            {hand && (
              <Rope from={hand.from} to={hand.to} color={joined.length} weight={weight} loose />
            )}
          </svg>
          <div className="column">
            {columns.names.map((card) =>
              tile('name', card, <b style={{ '--letters': card.word.length }}>{card.word}</b>),
            )}
          </div>
          <p className="unseen" role="status">
            {wrong.length
              ? 'Not a pair. Try again.'
              : joined.length
                ? `${joined.at(-1)?.card.word} matched.`
                : ''}
          </p>
        </div>
      }
    />
  );
}

function Spell(props: StepProps & { card: Card; seed: string; sheets: Record<string, string> }) {
  const { card, seed, record, next, trail, sheets } = props;
  const { word } = card;
  const [tiles] = useState(() => letters(word, seed + card.id));
  const [used, setUsed] = useState<number[]>([]);
  const [bad, setBad] = useState<number | null>(null);
  const slots = useRef<HTMLDivElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = used.length === word.length;
  useSay(card);
  useTurn(done, next);
  useEffect(() => () => clearTimeout(timer.current), []);

  function place(index: number) {
    if (!settled() || done || used.includes(index)) return;
    if (tiles[index] !== word[used.length]) {
      record({ sense: card.id, correct: false });
      setBad(null);
      // Clear first, so a second miss on the same letter shows again.
      requestAnimationFrame(() => setBad(index));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setBad(null), MISS);
      return;
    }
    const all = [...used, index];
    setUsed(all);
    setBad(null);
    if (all.length === word.length) {
      record({ sense: card.id, correct: true });
      play(card.voice);
    }
    if (usingKeyboard())
      requestAnimationFrame(() =>
        shelf.current?.querySelector<HTMLElement>('button:not(.used)')?.focus(),
      );
  }
  useEffect(() => {
    const type = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !/^[a-z]$/i.test(e.key)) return;
      const letter = e.key.toLowerCase();
      const right = letter === word[used.length];
      const index = tiles.findIndex((ch, i) => ch === letter && !used.includes(i));
      if (index >= 0) place(index);
      else if (!right && !done) record({ sense: card.id, correct: false });
    };
    addEventListener('keydown', type);
    return () => removeEventListener('keydown', type);
  });

  return (
    <Spread
      page="spell"
      trail={trail}
      left={
        <button
          type="button"
          className="paper picture"
          aria-label="Hear the word"
          onClick={() => play(card.voice)}
        >
          <Painting card={card} sheets={sheets} />
        </button>
      }
      right={
        <div
          className={'work' + (word.length > 5 ? ' long' : '')}
          style={{ '--count': word.length }}
        >
          <h1 className="unseen">Spell the word you hear</h1>
          <div className="slots" ref={slots}>
            {[...word].map((ch, i) => (
              <span key={i} className={i < used.length ? 'full' : i === used.length ? 'next' : ''}>
                {i < used.length ? ch : ''}
              </span>
            ))}
          </div>
          <div className="letters" ref={shelf}>
            {tiles.map((ch, i) => (
              <button
                key={i}
                type="button"
                className={`paper letter ${used.includes(i) ? 'used' : ''} ${bad === i ? 'wrong' : ''}`}
                onPointerDown={(e) => {
                  swallow.current = false;
                  if (e.button !== 0 || !e.isPrimary) return;
                  drag.current = { x: e.clientX, y: e.clientY, moved: false };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const start = drag.current;
                  if (!start) return;
                  const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
                  if (!start.moved && Math.hypot(dx, dy) < 9) return;
                  start.moved = true;
                  e.currentTarget.style.transform = `translate(${dx}px, ${dy}px) rotate(3deg)`;
                  e.currentTarget.classList.add('held');
                }}
                onPointerUp={(e) => {
                  const start = drag.current;
                  drag.current = null;
                  e.currentTarget.style.transform = '';
                  e.currentTarget.classList.remove('held');
                  if (!start?.moved) return;
                  swallow.current = true;
                  const box = slots.current?.getBoundingClientRect();
                  if (box && e.clientY < box.bottom + 24 && e.clientY > box.top - 60) place(i);
                }}
                onPointerCancel={(e) => {
                  drag.current = null;
                  e.currentTarget.style.transform = '';
                  e.currentTarget.classList.remove('held');
                }}
                onClick={() => {
                  if (swallow.current) swallow.current = false;
                  else place(i);
                }}
              >
                {ch}
              </button>
            ))}
          </div>
          <p className="unseen" role="status">
            {done ? word + ' is spelled.' : bad !== null ? 'Try another letter.' : ''}
          </p>
        </div>
      }
    />
  );
}

/** The end of the day's practice, with the leaves each word has earned. */
export function Done({ view }: { view: View }) {
  const words = view.plan.done;
  const learned = words.filter((card) => view.states.get(card.id)?.status === 'learned').length;
  const evening = new Date().getHours() >= 17;
  return (
    <Spread
      page="done"
      left={<img className="asleep" src={rexSleep} alt="Rex is asleep" draggable={false} />}
      right={
        <>
          <Icon name="moon" />
          <h1>{evening ? 'Good night' : 'See you tomorrow'}</h1>
          <p>
            {learned
              ? `You learned ${learned === 1 ? 'a word' : learned + ' words'}.`
              : 'Three leaves and a word is yours.'}
          </p>
          <div className={'today' + (words.length > 3 ? ' many' : '')}>
            {words.map((card) => (
              <Mini
                key={card.id}
                card={card}
                state={view.states.get(card.id)}
                onClick={() => play(card.voice)}
              />
            ))}
          </div>
        </>
      }
    />
  );
}
