import { useEffect, useMemo, useState, type ReactNode } from 'react';
import rexOpen from '../design/ui/rex-open.webp';
import rexRead from '../design/ui/rex-read.webp';
import rexSleep from '../design/ui/rex-sleep.webp';
import wash from '../design/ui/wash-sage.webp';
import { SIZES, type Learner, type View } from './learner';
import type { Grade } from './library';
import { Painting } from './Painting';
import { Icon, Leaves, Mini, Sign, Spread } from './parts';
import { go, type Listed, type Shelf as ShelfName } from './route';
import { WordText, count, useNarration } from './Sort';
import { turnPage } from './turn';
import type { Card, Status } from './words';

/** Two activities. Sorting has no limit, and practice takes a few words a day from the backlog. */
export function Home({ learner, view }: { learner: Learner; view: View }) {
  const { by, plan, rested, states } = view;
  const sorted = by.new.length === 0;
  const top = by.new[0] ?? by.know[0] ?? view.deck[0];
  return (
    <Spread
      page="home"
      left={
        <button
          type="button"
          className="gate"
          onClick={() => {
            learner.trail = [];
            go(sorted ? { page: 'words' } : { page: 'sort' });
          }}
        >
          <span
            className={'deck ' + (by.new.length > 5 ? 'tall' : by.new.length > 1 ? 'low' : 'last')}
          >
            <i className="paper" />
            <i className="paper" />
            <span className="paper">{top && <img src={top.src} alt="" draggable={false} />}</span>
          </span>
          <b>Sort cards</b>
          <small>{sorted ? 'All sorted' : 'As many as you like'}</small>
        </button>
      }
      right={
        plan.left.length ? (
          <button type="button" className="gate" onClick={() => go({ page: 'practice' })}>
            <span className="fan">
              {plan.left.slice(0, 3).map((card) => (
                <span key={card.id} className="paper">
                  <img src={card.src} alt="" draggable={false} />
                </span>
              ))}
            </span>
            <b>Practice</b>
            <small>{count(plan.left.length, 'word')} today</small>
          </button>
        ) : rested ? (
          <button type="button" className="gate" onClick={() => go({ page: 'done' })}>
            <span className="fan">
              <img className="asleep" src={rexSleep} alt="" draggable={false} />
            </span>
            <b>Practice</b>
            <small>
              {plan.done.some((card) => states.get(card.id)?.status === 'learning')
                ? 'Done for today'
                : 'All done'}
            </small>
          </button>
        ) : (
          <div className="gate idle">
            <span className="fan">
              <span className="blank">
                <Icon name="sprout" />
              </span>
            </span>
            <b>Practice</b>
            <small>Pick some cards to learn first</small>
          </div>
        )
      }
    />
  );
}

const NAMES: Record<Status, string> = {
  new: 'New',
  todo: 'To learn',
  learning: 'Learning',
  learned: 'Learned',
  know: 'I know',
};
/** The picture that stands for each state, on the stacks and in the full list. */
const FACE: Record<Status, ReactNode> = {
  new: null,
  todo: <Icon name="sprout" />,
  learning: <Icon name="leaf" />,
  learned: (
    <span className="three">
      <Icon name="leaf" />
      <Icon name="leaf" />
      <Icon name="leaf" />
    </span>
  ),
  know: <img src={rexOpen} alt="" draggable={false} />,
};
const EMPTY: Record<ShelfName, string> = {
  know: 'Swipe a card to Rex',
  learned: 'Three leaves bring a word here',
  learning: 'Nothing in practice yet',
  todo: 'Nothing waiting',
};

const open = (card: Card) => go({ page: 'word', id: card.id });

export function Words({ view }: { view: View }) {
  const group = (status: ShelfName) => {
    const cards = view.by[status];
    return (
      <div className="group">
        <h2>
          <button
            type="button"
            onClick={() => go({ page: 'shelf', shelf: status })}
            disabled={!cards.length}
          >
            {NAMES[status]} <em>{cards.length}</em>
          </button>
        </h2>
        {cards.length ? (
          <div className="grid">
            {cards.slice(-3).map((card) => (
              <Mini
                key={card.id}
                card={card}
                state={view.states.get(card.id)}
                onClick={() => open(card)}
              />
            ))}
          </div>
        ) : (
          <p>{EMPTY[status]}</p>
        )}
      </div>
    );
  };
  return (
    <Spread
      page="words"
      left={
        <>
          {group('know')}
          {group('learned')}
        </>
      }
      right={
        <>
          {group('learning')}
          {group('todo')}
        </>
      }
    />
  );
}

const PER_PAGE = 9;

/** Every word in one state. With onPick, a tap acts on the word instead of opening it. */
function Shelf(props: {
  view: View;
  status: ShelfName;
  title: string;
  onPick?: (card: Card) => void;
  back: () => void;
  empty: string;
}) {
  const { view, status, title, onPick = open, back, empty } = props;
  const [spread, setSpread] = useState(0);
  const cards = view.by[status];
  const last = Math.max(0, Math.ceil(cards.length / (PER_PAGE * 2)) - 1);
  const at = Math.min(spread, last);
  const from = at * PER_PAGE * 2;
  const grid = (start: number) => (
    <div className="grid nine">
      {cards.slice(start, start + PER_PAGE).map((card) => (
        <Mini
          key={card.id}
          card={card}
          state={view.states.get(card.id)}
          label={onPick === open ? undefined : `Move ${card.word} to To learn`}
          onClick={() => onPick(card)}
        />
      ))}
    </div>
  );
  return (
    <Spread
      page="shelf"
      left={
        <>
          <h1>
            {title} <em>{cards.length}</em>
          </h1>
          {cards.length ? grid(from) : <p>{empty}</p>}
          <Sign
            icon="back"
            label={at ? 'Earlier words' : 'Back'}
            size="small"
            className="back-one"
            onClick={() => (at ? turnPage(() => setSpread(at - 1), true) : back())}
          />
        </>
      }
      right={
        <>
          {grid(from + PER_PAGE)}
          {at < last && (
            <Sign
              icon="next"
              label="More words"
              size="small"
              className="more"
              onClick={() => turnPage(() => setSpread(at + 1))}
            />
          )}
        </>
      }
    />
  );
}

export const WordShelf = ({ view, shelf }: { view: View; shelf: ShelfName }) => (
  <Shelf
    key={shelf}
    view={view}
    status={shelf}
    title={NAMES[shelf]}
    empty={EMPTY[shelf]}
    back={() => go({ page: 'words' })}
  />
);

/** For a parent: put a word he does not really know back in line. */
export const FixShelf = ({ learner, view }: { learner: Learner; view: View }) => (
  <Shelf
    view={view}
    status="know"
    title="Tap a word to learn it"
    empty="No known words yet"
    onPick={(card) => learner.sort(card, false)}
    back={() => go({ page: 'grown-ups' })}
  />
);

const ROWS = 9;

/** For a parent: every word from A to Z, or every word in one state. Looking never changes a word. */
export function WordList({ view, list, at }: { view: View; list: Listed; at: number }) {
  const all = list === 'all';
  const from = all ? view.deck : view.by[list];
  const cards = useMemo(() => [...from].sort((a, b) => a.word.localeCompare(b.word)), [from]);
  const openings = Math.max(1, Math.ceil(cards.length / (ROWS * 4)));
  const now = Math.min(at, openings - 1);
  const first = now * ROWS * 4;
  const column = (start: number) => (
    <ul>
      {cards.slice(start, start + ROWS).map((card) => {
        const state = view.states.get(card.id);
        const status = state?.status ?? 'new';
        return (
          <li key={card.id}>
            <button type="button" className="entry" onClick={() => open(card)}>
              <span className="paper">
                <img src={card.src} alt="" draggable={false} loading="lazy" />
              </span>
              <b>{card.word}</b>
              {all && <span className={'state ' + status}>{NAMES[status]}</span>}
              {status === 'learning' ? (
                <Leaves count={state?.leaves ?? 0} />
              ) : (
                all && <span className="mark">{FACE[status]}</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <Spread
      page="list"
      left={
        <>
          <h1>
            {all ? 'All words' : NAMES[list]} <em>{cards.length}</em>
          </h1>
          {cards.length ? (
            <div className="entries">
              {column(first)}
              {column(first + ROWS)}
            </div>
          ) : (
            <p>No words here right now.</p>
          )}
          <Sign
            icon="back"
            label={now ? 'Earlier words' : 'Back'}
            size="small"
            className="back-one"
            onClick={() => go(now ? { page: 'list', list, at: now - 1 } : { page: 'grown-ups' })}
          />
        </>
      }
      right={
        <>
          {all && (
            <ul className="legend" aria-hidden="true">
              {(['todo', 'learning', 'learned', 'know'] as const).map((status) => (
                <li key={status}>
                  <span className="mark">{FACE[status]}</span>
                  {NAMES[status]}
                </li>
              ))}
            </ul>
          )}
          <div className="entries">
            {column(first + ROWS * 2)}
            {column(first + ROWS * 3)}
          </div>
          {now < openings - 1 && (
            <Sign
              icon="next"
              label="More words"
              size="small"
              className="more"
              onClick={() => go({ page: 'list', list, at: now + 1 })}
            />
          )}
        </>
      }
    />
  );
}

/** Looking at a word never changes it. */
export function WordPage({ learner, card }: { learner: Learner; card: Card }) {
  useNarration(card);
  return (
    <Spread
      page="word"
      left={
        <div className="paper picture">
          <Painting card={card} sheets={learner.catalog.sheets} />
        </div>
      }
      right={
        <>
          <WordText card={card} />
          <Sign
            icon="back"
            label="Back"
            shown
            onClick={() => (history.length > 1 ? history.back() : go({ page: 'words' }))}
          />
        </>
      }
    />
  );
}

/** One stack of cards for each state. Each stripe is one card until the tallest stack gets too high.
    A tap lists the words in the stack. */
function Stacks({ view }: { view: View }) {
  const order: Status[] = ['new', 'todo', 'learning', 'learned', 'know'];
  const most = Math.max(1, ...order.map((status) => view.by[status].length));
  const thick = Math.min(14, 128 / most);
  return (
    <ul className="stacks">
      {order.map((status) => {
        const n = view.by[status].length;
        return (
          <li key={status} className={n ? '' : 'none'}>
            <button
              type="button"
              disabled={!n}
              onClick={() => go({ page: 'list', list: status, at: 0 })}
            >
              <strong>{n}</strong>
              <span className="stack" aria-hidden="true">
                <i className="paper">{FACE[status]}</i>
                <i
                  className="side"
                  style={{
                    height: n && Math.max(6, Math.round(n * thick)),
                    '--card': Math.max(4, thick) + 'px',
                  }}
                />
              </span>
              <b>{NAMES[status]}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Sizes({ learner, size }: { learner: Learner; size: number }) {
  return (
    <div className="sizes" role="group" aria-labelledby="size">
      {SIZES.map((n) => (
        <button
          key={n}
          type="button"
          className={'painted number' + (n === size ? ' on' : '')}
          aria-pressed={n === size}
          onClick={() => learner.setSize(n)}
        >
          <img src={wash} alt="" draggable={false} />
          <span>{n}</span>
        </button>
      ))}
    </div>
  );
}

/** One tile for each grade this account may read. A grade without words waits its turn. */
function Grades(props: {
  grades: readonly Grade[];
  chosen: string | undefined;
  busy?: boolean;
  onPick: (id: string) => void;
}) {
  const { grades, chosen, busy = false, onPick } = props;
  return (
    <div className="grades" role="group" aria-labelledby="grade" aria-busy={busy}>
      {grades.map(({ id, label, words }) => (
        <button
          key={id}
          type="button"
          className={'painted number' + (id === chosen ? ' on' : '')}
          aria-pressed={id === chosen}
          disabled={!words || busy}
          onClick={() => onPick(id)}
        >
          <img src={wash} alt="" draggable={false} />
          <b>{label}</b>
          <span>{words ? count(words, 'word') : 'No words yet'}</span>
        </button>
      ))}
    </div>
  );
}

/** Opening a grade needs a connection, so say what happens while it loads and when it fails. */
function useGrade(learner: Learner, show?: (update: () => void) => void, opened?: () => void) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');
  // Leaving the page while the cards load keeps the open grade.
  useEffect(() => () => learner.stay(), [learner]);
  const choose = (id: string) => {
    setState('busy');
    learner.choose(id, show).then(
      (done) => {
        setState('ready');
        if (done) opened?.();
      },
      () => setState('failed'),
    );
  };
  const note = {
    ready: '',
    busy: 'Opening the cards…',
    failed: 'Couldn’t open that grade. Check your connection and try again.',
  }[state];
  return { choose, busy: state === 'busy', note };
}

/** For a parent: open another grade. */
export function GradePage({ learner, view }: { learner: Learner; view: View }) {
  const back = () => go({ page: 'grown-ups' });
  const { choose, busy, note } = useGrade(learner, undefined, back);
  return (
    <Spread
      page="grades"
      bent
      left={
        <>
          <h1 id="grade">Choose a grade</h1>
          <p>Sorting, practice and My words use the cards of this grade.</p>
          <p>Words in the other grades keep their place.</p>
          <Sign icon="back" label="Back" size="small" className="back-one" onClick={back} />
        </>
      }
      right={
        <>
          <Grades grades={view.grades} chosen={view.grade?.id} busy={busy} onPick={choose} />
          <p role="status">{note}</p>
        </>
      }
    />
  );
}

/** The first visit: a grown-up picks the grade and the daily pace. Both stay in Grown-ups later. */
export function Setup({ learner, view }: { learner: Learner; view: View }) {
  const [picked, setPicked] = useState(view.grade?.id);
  // Saving the grade ends the setup, and this page with it.
  const { choose, busy, note } = useGrade(learner, turnPage);
  return (
    <Spread
      page="setup"
      bent
      nav={false}
      left={<img className="reading" src={rexRead} alt="Rex reading a book" draggable={false} />}
      right={
        <>
          <h1>Set up the book</h1>
          <h2 id="grade">Grade</h2>
          <Grades
            grades={view.grades.filter((grade) => grade.words > 0)}
            chosen={picked}
            busy={busy}
            onPick={setPicked}
          />
          <h2 id="size">Words to practice a day</h2>
          <Sizes learner={learner} size={view.size} />
          <p role="status">{note || 'Sorting cards has no limit.'}</p>
          <Sign
            icon="next"
            label="Start"
            shown
            onClick={() => {
              if (!busy) choose(picked ?? '');
            }}
          />
        </>
      }
    />
  );
}

export function GrownUps(props: { learner: Learner; view: View; onSignOut: () => void }) {
  const { learner, view, onSignOut } = props;
  const { by, deck, history, size, conflicts } = view;
  const [leaving, setLeaving] = useState(false);
  const missed = by.learning.filter((card) => history[card.id]?.some((day) => !day.right));
  const [conflict] = conflicts;
  return (
    <Spread
      page="grown-ups"
      bent
      left={
        <>
          <h1>
            {by.know.length + by.learned.length} of {deck.length} words finished
          </h1>
          <Stacks view={view} />
          <div className="pair">
            <button
              type="button"
              className="painted line"
              onClick={() => go({ page: 'list', list: 'all', at: 0 })}
            >
              See all {deck.length} words
            </button>
            <button type="button" className="painted line" onClick={() => go({ page: 'grades' })}>
              Grade {view.grade?.id} · Change
            </button>
          </div>
          <h2>In practice</h2>
          {by.learning.length ? (
            <div className="grid five">
              {by.learning.slice(0, 5).map((card) => (
                <Mini
                  key={card.id}
                  card={card}
                  state={view.states.get(card.id)}
                  onClick={() => open(card)}
                />
              ))}
            </div>
          ) : (
            <p>Words he picks to learn show up here.</p>
          )}
          {missed.length > 0 && (
            <p className="missed">
              Needs more help:{' '}
              {missed
                .slice(0, 5)
                .map((card) => card.word)
                .join(', ')}
            </p>
          )}
        </>
      }
      right={
        <>
          <h2 id="size">Words to practice a day</h2>
          <Sizes learner={learner} size={size} />
          <p>Words in progress come first. The rest wait in To learn.</p>
          <h2>What a leaf means</h2>
          <p>One leaf: right the first time that day. Three leaves on three days: learned.</p>
          <button
            type="button"
            className="painted line"
            disabled={!by.know.length}
            onClick={() => go({ page: 'fix' })}
          >
            Move a known word back
          </button>
          {conflict ? (
            <div className="conflict">
              <h2>{conflict.word}</h2>
              <p>Two devices disagree about this word.</p>
              <button
                type="button"
                className="painted line"
                onClick={() => learner.resolve(conflict.id, true)}
              >
                He knows it
              </button>
              <button
                type="button"
                className="painted line"
                onClick={() => learner.resolve(conflict.id, false)}
              >
                Learn it
              </button>
            </div>
          ) : (
            <div className="account">
              <p>{learner.user.email}</p>
              {leaving && view.unsent ? (
                <>
                  <p role="status">
                    Some changes are saved on this device only. They send when this account signs in
                    again.
                  </p>
                  <button
                    type="button"
                    className="painted line"
                    onClick={() => void learner.retry()}
                  >
                    Send now
                  </button>
                  <button type="button" className="painted line faint" onClick={onSignOut}>
                    Sign out anyway
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="painted line faint"
                  onClick={() => (view.unsent ? setLeaving(true) : onSignOut())}
                >
                  Sign out
                </button>
              )}
            </div>
          )}
        </>
      }
    />
  );
}

/** The book before anybody has opened it: sign-in, loading and trouble. */
export function Cover({ children }: { children: ReactNode }) {
  return (
    <Spread
      page="cover"
      bent
      nav={false}
      left={<img className="reading" src={rexRead} alt="Rex reading a book" draggable={false} />}
      right={children}
    />
  );
}
