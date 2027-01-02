import { useEffect, useState } from 'react';
import { Learner, useView } from './learner';
import {
  Cover,
  FixShelf,
  GradePage,
  GrownUps,
  Home,
  Setup,
  WordList,
  WordPage,
  WordShelf,
  Words,
} from './pages';
import { Done, Practice } from './Games';
import { go, useRoute } from './route';
import { configured, signIn, signOut, watchUser, type User } from './session';
import { Sort, Sorted } from './Sort';
import { stop, useSound } from './sound';

type Gate =
  | { at: 'starting' }
  | { at: 'signed-out'; problem: string }
  | { at: 'loading' }
  | { at: 'failed'; user: User }
  | { at: 'open'; learner: Learner };

const returnedWithError = () =>
  new URLSearchParams(location.search).has('error') || location.hash.includes('error=');

export function App() {
  const [gate, setGate] = useState<Gate>({ at: 'starting' });
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const id = user?.id;

  useEffect(() => {
    const failed = returnedWithError() ? 'Sign-in didn’t finish. Please try again.' : '';
    return watchUser((next) => {
      // Token refreshes report the same person again. Keep the book open.
      setUser((now) => (now?.id === next?.id && now !== undefined ? now : next));
      if (!next) setGate({ at: 'signed-out', problem: failed });
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    let learner: Learner | null = null;
    let current = true;
    setGate({ at: 'loading' });
    Learner.open(user).then(
      (opened) => {
        if (!current) return opened.close();
        learner = opened;
        setGate({ at: 'open', learner: opened });
      },
      () => {
        if (current) setGate({ at: 'failed', user });
      },
    );
    return () => {
      current = false;
      learner?.close();
      stop();
    };
    // The account decides what to load. A new object for the same account does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  async function leave() {
    stop();
    try {
      await signOut();
      history.replaceState(null, '', location.pathname);
    } catch {
      setGate({ at: 'signed-out', problem: 'Sign-out failed. Please try again.' });
    }
  }

  switch (gate.at) {
    case 'starting':
    case 'loading':
      return (
        <Cover>
          <p role="status">Finding your place…</p>
        </Cover>
      );
    case 'signed-out':
      return <SignIn problem={gate.problem} />;
    case 'failed':
      return (
        <Cover>
          <h1>Couldn’t open your words</h1>
          <p>Check your connection and try again.</p>
          <button type="button" className="painted line" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
          <button type="button" className="painted line faint" onClick={() => void leave()}>
            Sign out
          </button>
        </Cover>
      );
    case 'open':
      return <Book learner={gate.learner} onSignOut={() => void leave()} />;
  }
}

function SignIn({ problem }: { problem: string }) {
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  return (
    <Cover>
      <h1>Open your book</h1>
      <p>Your words wait for you on every device.</p>
      <button
        type="button"
        className="painted line google"
        disabled={busy || !configured}
        onClick={() => {
          setBusy(true);
          setError('');
          signIn().catch(() => {
            setBusy(false);
            setError('Could not start sign-in. Please try again.');
          });
        }}
      >
        Continue with Google
      </button>
      <p className="problem" role="alert">
        {configured ? error : 'Sign-in is not set up for this copy.'}
      </p>
    </Cover>
  );
}

function Book({ learner, onSignOut }: { learner: Learner; onSignOut: () => void }) {
  const view = useView(learner);
  const route = useRoute();
  const { problem } = useSound();
  const word = route.page === 'word' ? view.deck.find((card) => card.id === route.id) : undefined;
  // An old link to a word or an empty day has nothing to show.
  const lost =
    (route.page === 'word' && !word) || (route.page === 'done' && !view.plan.done.length);
  useEffect(() => {
    if (lost) go({ page: 'home' }, true);
  }, [lost]);
  // A grade chosen on another device opens between activities, never in the middle of one.
  const between = route.page === 'home' || route.page === 'grown-ups';
  const follow = view.moved && between;
  useEffect(() => {
    // Without a connection the open grade stays. The next visit to either page tries again.
    if (!follow) return;
    learner.follow().catch(() => {});
    return () => learner.stay();
  }, [learner, follow]);

  const page = () => {
    if (!view.deck.length)
      return (
        <Cover>
          <h1>Words are on their way</h1>
          <p>This account has no cards yet.</p>
          <button type="button" className="painted line faint" onClick={onSignOut}>
            Sign out
          </button>
        </Cover>
      );
    if (view.fresh) return <Setup learner={learner} view={view} />;
    switch (route.page) {
      case 'sort':
        return <Sort learner={learner} view={view} />;
      case 'sorted':
        return <Sorted learner={learner} view={view} />;
      case 'practice':
        return <Practice learner={learner} view={view} />;
      case 'words':
        return <Words view={view} />;
      case 'shelf':
        return <WordShelf view={view} shelf={route.shelf} />;
      case 'grades':
        return <GradePage learner={learner} view={view} />;
      case 'fix':
        return <FixShelf learner={learner} view={view} />;
      case 'list':
        return <WordList view={view} list={route.list} at={route.at} />;
      case 'grown-ups':
        return <GrownUps learner={learner} view={view} onSignOut={onSignOut} />;
      case 'done':
        return view.plan.done.length ? (
          <Done view={view} />
        ) : (
          <Home learner={learner} view={view} />
        );
      case 'word':
        return word ? (
          <WordPage learner={learner} card={word} />
        ) : (
          <Home learner={learner} view={view} />
        );
      case 'home':
        return <Home learner={learner} view={view} />;
    }
  };
  return (
    <>
      {page()}
      <footer className="notices">
        {problem && (
          <p role="status">
            {problem.text}{' '}
            <button type="button" onClick={problem.retry}>
              Play
            </button>
          </p>
        )}
        {view.offline && (
          <p role="status">
            {view.unsent ? 'Saved on this device only for now. ' : 'Couldn’t refresh your words. '}
            <button type="button" onClick={() => void learner.retry()}>
              Try again
            </button>
          </p>
        )}
      </footer>
    </>
  );
}
