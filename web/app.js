import * as session from './session.js';
import { Progress, nextCard, activeWords, validSenseId } from './sync.js';
import { $, node, button, link, picture, heading, bar, stop } from './ui.js';
import { arrow } from './widgets.js';
import { reader } from './reader.js';
import { practice } from './games.js';

const root = $('app');
let user,
  store,
  content,
  scope,
  version = 0,
  page = '',
  ready = false;
let renewal;
let loginIssue = new URLSearchParams(location.search).has('error') || location.hash.includes('error=');
function reset() {
  scope?.abort();
  scope = new AbortController();
  stop();
  root.replaceChildren();
  root.className = '';
  window.scrollTo(0, 0);
}
function panel(...children) {
  const card = node('section', 'stock panel');
  card.append(...children);
  root.append(card);
  return card;
}
function action(text, handler) {
  const control = button(text, 'forward', handler);
  control.insertAdjacentHTML('beforeend', arrow);
  return control;
}
const logo = () => picture('reader-256.png', 'logo');
const caption = (text) => node('p', 'small-copy', text);
const accountLink = () => link('Account', 'account');
function go(route, replace = false, undo = null) {
  history[replace ? 'replaceState' : 'pushState'](null, '', '#' + route);
  render(route, undo);
}
function showLogin() {
  reset();
  $('notice').replaceChildren();
  const card = panel(logo(), heading('LexiRex'));
  const error = node('p', 'issue', loginIssue ? 'Sign-in didn’t finish. Please try again.' : '');
  error.setAttribute('role', 'alert');
  if (session.preview) {
    card.append(
      caption('Kindergarten · 100 words'),
      action('Open local preview', () => enter(session.signInPreview(1))),
      button('Use second test account', 'text-link', () => enter(session.signInPreview(2))),
    );
    root.append(node('p', 'preview-note', 'Private preview · Google sign-in is off'));
  } else {
    const google = button('Continue with Google', 'google', async () => {
      google.disabled = true;
      try {
        await session.signInGoogle();
      } catch {
        error.textContent = 'Could not start sign-in. Try again.';
        google.disabled = false;
      }
    });
    google.disabled = !session.configured;
    card.append(caption('Keep your place on every device.'), google);
    if (!session.configured) error.textContent = 'Google sign-in needs a LexiRex connection.';
  }
  card.append(error);
}
async function enter(account, force = false) {
  if (user?.id === account?.id && !force && user !== undefined) return;
  const token = ++version;
  ready = false;
  store?.close();
  clearInterval(renewal);
  content?.rounds?.close();
  store = null;
  content = null;
  user = account;
  reset();
  $('notice').replaceChildren();
  if (!user) {
    history.replaceState(null, '', location.pathname);
    showLogin();
    return;
  }
  root.append(caption('Finding your place…'));
  try {
    const progress = new Progress(account, session.transport(account));
    store = progress;
    const [catalog] = await Promise.all([session.library(account), progress.refresh()]);
    if (token !== version) return;
    if (progress.error) throw Error('Load failed');
    const ids = catalog.deck.map((card) => card.id);
    if (!ids.every(validSenseId) || new Set(ids).size !== ids.length)
      throw Error('Invalid or duplicate sense ID');
    content = catalog;
    if (catalog.rounds) {
      catalog.rounds.changed = updateNotice;
      catalog.rounds.flush();
      renewal = setInterval(refreshMedia, 60000);
    }
    progress.status = updateNotice;
    progress.changed = () => {
      if (!ready || progress !== store) return;
      if (page !== 'logout') render(page);
    };
    ready = true;
    render(location.hash.slice(1) || 'home');
  } catch {
    if (token !== version) return;
    store?.close();
    reset();
    panel(
      logo(),
      heading('Couldn’t load your words'),
      caption('Check your connection and try again.'),
      action('Try again', () => enter(account, true)),
      button('Sign out', 'text-link', logout),
    );
  }
}

function refreshMedia() {
  if (document.hidden || !content?.renew) return;
  const current = content;
  current.renew().catch(() => {
    if (current === content) {
      $('notice').replaceChildren('Couldn’t refresh pictures and audio.',
        button('Try again', 'text-link', () => enter(user, true)));
    }
  });
}
function hasPending() {
  return store.queue.length || content?.rounds?.pending;
}
function updateNotice() {
  const notice = $('notice');
  notice.replaceChildren();
  if (!store || !ready) return;
  if (page === 'logout' && !hasPending()) {
    go('account', true);
    return;
  }
  if (store.error) {
    notice.append(
      store.queue.length ? 'Changes saved on this device only.' : 'Couldn’t refresh your words.',
      button('Try again', 'text-link', () => store.refresh()),
    );
  } else if (content?.rounds?.error) {
    notice.append('Practice saved on this device only.',
      button('Try again', 'text-link', content.rounds.flush));
  } else if (Object.keys(store.conflicts).length && page !== 'account') {
    notice.append('A parent can check changes in ', link('Account', 'account'));
  }
}
async function logout() {
  try {
    await session.signOut();
    loginIssue = false;
    enter(null);
  } catch {
    $('notice').replaceChildren('Sign-out failed.', button('Try again', 'text-link', logout));
  }
}
function account() {
  const card = panel(
    heading('Account'),
    caption(user.email || 'Google account'),
    caption('Kindergarten'),
  );
  for (const [key, value] of Object.entries(store.conflicts)) {
    const id = key.slice('known:'.length);
    const word = content.deck.find((c) => c.id === id)?.word;
    if (!word) continue;
    const choices = ['Keep practicing', 'Mark known'];
    const box = node('div', 'conflict');
    box.append(node('h2', '', word), caption('Changed on another device. Which should we keep?'));
    for (const choice of [value, !value])
      box.append(
        button(choices[Number(choice)], 'text-link', () => {
          store.resolve(key, choice);
          render('account');
        }),
      );
    card.append(box);
  }
  card.append(
    button('Sign out on this device', 'text-link', () => (hasPending() ? go('logout') : logout())),
    link('Back to My words', 'home', 'back'),
  );
}

function remembered(deck, values) {
  const list = node('div', 'rows');
  for (const c of deck.filter((c) => values['known:' + c.id])) {
    const row = node('div', 'memory-row');
    const restore = button('Restore', 'text-link', () => {
      store.write({ ['known:' + c.id]: false });
      render('remembered');
    });
    restore.setAttribute('aria-label', 'Restore ' + c.word);
    row.append(picture(c.src, 'thumb'), node('span', '', c.word), restore);
    list.append(row);
  }
  panel(
    heading('Known words'),
    list.childElementCount ? list : caption('No known words yet.'),
    link('Back to My words', 'home', 'back'),
  );
}
function home(deck, state, active, undo) {
  const top = node('div', 'panel-top');
  top.append(node('span', '', 'Kindergarten'), accountLink());
  const known = deck.length - active.length;
  let card;
  if (!deck.length) {
    panel(
      top,
      logo(),
      heading('Words coming soon'),
      caption('No Kindergarten words are available yet.'),
      action('Check again', () => enter(user, true)),
    );
    return;
  }
  if (!active.length) {
    card = panel(
      top,
      logo(),
      heading('All caught up!'),
      caption('You know every word in this level!'),
      link('Review words', 'review', 'forward'),
    );
    if (undo)
      card.append(
        button('Undo', 'text-link', () => {
          store.write({ ['known:' + undo.id]: false, cursor: undo.id });
          go('learn', true);
        }),
      );
  } else {
    const next = nextCard(deck, state.cursor, (c) => active.includes(c));
    const label = state.cursor ? 'Continue with ' + next.word : 'Start learning';
    card = panel(
      top,
      heading('My words'),
      caption(active.length + (active.length === 1 ? ' word to practice' : ' words to practice')),
      picture(next.src, 'portrait', next.alt),
      link(label, 'learn', 'forward'),
      link('Practice', 'practice'),
    );
  }
  const links = node('div', 'links');
  if (known) links.append(link('Known words (' + known + ')', 'remembered'));
  if (links.childElementCount) card.append(links);
}

function render(want, undo = null) {
  if (!ready) return;
  reset();
  const state = store.values;
  const { deck } = content;
  const active = activeWords(deck, state);
  const games = ['practice', 'listen', 'match', 'meaning', 'spell', 'odd', 'relations'];
  const routes = ['home', 'account', 'logout', 'learn', 'review', 'remembered', ...games];
  page = routes.includes(want) ? want : 'home';
  if (page === 'logout' && !hasPending()) page = 'account';
  if (!state.grade && page !== 'account' && page !== 'logout') page = 'grade';
  else if (!deck.length && !['account', 'logout'].includes(page)) page = 'home';
  else if (page === 'learn' && !active.length) page = 'home';
  if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
  if (page === 'grade') {
    const card = panel(
      heading('Choose your grade'),
      deck.length ? picture(deck[0].src) : logo(),
      action('Kindergarten', () => {
        store.write({ grade: 'K' });
        go(active.length ? 'learn' : 'home', true);
      }),
      caption(deck.length + ' ' + (deck.length === 1 ? 'word' : 'words')),
    );
    card.append(accountLink());
  } else if (page === 'home') home(deck, state, active, undo);
  else if (page === 'account') account();
  else if (page === 'logout') {
    panel(
      heading('Still saving'),
      caption('Unsent changes stay on this device until you sign in again with the same account.'),
      action('Try again', async () => {
        await Promise.all([store.refresh(), content?.rounds?.flush()]);
        if (ready && !hasPending()) go('account', true);
      }),
      button('Sign out on this device', 'text-link', logout),
      link('Cancel', 'account'),
    );
  } else if (page === 'remembered') remembered(deck, state);
  else if (page === 'learn' || page === 'review') {
    reader({
      deck,
      sheets: content.sheets,
      progress: store,
      signal: scope.signal,
      review: page === 'review',
      home: (old) => go('home', true, old),
    });
  } else practice({ deck: active, content, route: page, signal: scope.signal });
  root.querySelector('h1[tabindex]')?.focus({ preventScroll: true });
  updateNotice();
}

window.addEventListener('hashchange', () => render(location.hash.slice(1)));
window.addEventListener('online', () => {
  store?.refresh();
  content?.rounds?.flush();
  refreshMedia();
});
window.addEventListener('focus', () => {
  if (ready) store.refresh();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && ready) {
    store.refresh();
    refreshMedia();
  }
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
window.addEventListener('storage', (event) => {
  if (ready && event.key?.startsWith(store.prefix)) {
    if (event.key.startsWith(store.conflictPrefix)) {
      if (page === 'account') render(page);
      else updateNotice();
    }
    store.refresh();
  }
});
session.watchAccount(enter);
