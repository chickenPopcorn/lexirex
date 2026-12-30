import { $, bar, button, link, node, picture, play, stop } from './ui.js';
import { arrow, bindCardArrows, bindSwipe, departure, speaker, printHeadword } from './widgets.js';
import { activeWords, nextCard } from './sync.js';
import { illustration } from './motion.js';

export function reader({ deck, sheets, progress, signal, review, home }) {
  const stage = node('div', 'stage');
  const article = node('article', 'stock');
  const nav = node('nav', 'turn');
  const hint = node('span');
  hint.id = 'swipe-hint';
  hint.hidden = true;
  const left = button('', 'back', null);
  const right = button('', '', null);
  left.innerHTML = right.innerHTML = arrow;
  nav.setAttribute('aria-label', review ? 'Word navigation' : 'Word actions');
  const count = node('span', 'count');
  const undo = button('Undo', 'text-link', restore);
  const status = node('span', 'result');
  status.setAttribute('role', 'status');
  const middle = node('div', 'middle');
  middle.append(count, status, undo);
  nav.append(left, middle, hint, right);
  function pronounce() {
    motion.show(current);
    play(current.voice, say);
  }
  const title = button('', 'headword', pronounce);
  const say = button('', 'ipa', pronounce);
  say.innerHTML = speaker;
  const phon = node('span');
  say.append(phon);
  const h = node('h1');
  h.setAttribute('aria-live', 'polite');
  h.append(title);
  const img = node('img', 'painting');
  img.draggable = false;
  const body = button('', 'definition', () =>
    play(current.example?.voice || current.meaningVoice, body),
  );
  const citation = node('cite');
  article.append(h, say, img, body, citation);
  const motion = illustration(img, sheets, signal);
  stage.append(article);
  const layout = node('div', 'reader-layout');
  const practice = link('Practice', 'practice');
  const top = bar('My words', 'home', review ? node('span', '', 'Review') : practice);
  const hintLine = node('div', 'gesture-guide');
  const feedHint = node('span', 'feed-hint');
  feedHint.append(picture('talesaurus-512.png', 'tiny-rex'), 'Swipe or tap left to feed Rex.');
  hintLine.append(feedHint, node('span', '', 'Swipe or tap right to keep practicing.'));
  layout.append(top, stage, nav, hintLine);
  $('app').append(layout);
  let previous = null,
    busy = false,
    current;
  const ids = deck.map((c) => c.id);
  function active() {
    return review ? deck : activeWords(deck, progress.values);
  }
  function display(card, auto = true) {
    current = card;
    const pool = active();
    if (!current) {
      home();
      return;
    }
    stop();
    document.title = card.word + ' · Talesaurus';
    printHeadword(title, card.word, card.wordBreaks, card.contextPhrase);
    title.style.setProperty('--letters', Math.max(7, card.word.length + title.querySelectorAll('.division-dot').length * 0.5));
    say.setAttribute('aria-label', 'Hear ' + card.word);
    phon.textContent = '/' + card.ipa + '/';
    img.src = card.src;
    img.alt = card.alt;
    motion.show(card);
    const x = card.example;
    body.disabled = !(x?.voice || card.meaningVoice);
    citation.hidden = !x;
    if (x) {
      body.replaceChildren(
        x.text.slice(0, x.start),
        node('mark', '', x.text.slice(x.start, x.end)),
        x.text.slice(x.end),
      );
      citation.textContent = x.title + ' · ' + x.location;
    } else body.textContent = card.meaning;
    practice.textContent = 'Practice (' + pool.length + ')';
    count.textContent = pool.indexOf(card) + 1 + ' / ' + pool.length;
    count.hidden = !!previous;
    undo.hidden = !previous;
    status.textContent = previous ? previous.word + ' · Known' : '';
    left.hidden = right.hidden = review && pool.length < 2;
    if (!review) progress.write({ cursor: card.id });
    if (auto) narrate();
  }
  function narrate() {
    const explanation = current.example?.voice || current.meaningVoice;
    play(current.voice, say, explanation ? [explanation, body] : null);
  }
  function browseReview(dx) {
    if (busy || swipe?.active()) return;
    const pool = active();
    if (pool.length < 2) return;
    previous = null;
    display(pool[(pool.indexOf(current) + dx + pool.length) % pool.length]);
  }
  function restore() {
    if (!previous || busy) return;
    const card = previous;
    previous = null;
    progress.write({ ['known:' + card.id]: false });
    display(card);
    title.focus({ preventScroll: true });
  }
  function decide(feed, peek) {
    if (busy || review || swipe?.active()) return;
    const old = current;
    stop();
    const layer = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? null
      : departure(article, feed, peek);
    article.style.removeProperty('transform');
    busy = true;
    previous = feed ? old : null;
    const pool = active().filter((c) => !feed || c !== old);
    const following = nextCard(deck, ids[(ids.indexOf(old.id) + 1) % ids.length], (c) =>
      pool.includes(c),
    );
    if (feed)
      progress.write({ ['known:' + old.id]: true, ...(following ? { cursor: following.id } : {}) });
    if (layer) stage.append(layer);
    if (following) display(following, false);
    else {
      motion.stop();
      article.inert = true;
      article.style.visibility = 'hidden';
      hintLine.hidden = nav.hidden = true;
    }
    const finish = () => {
      if (signal.aborted) return;
      layer?.remove();
      busy = false;
      if (!following) home(old);
      else if (!document.hidden) narrate();
    };
    if (layer)
      Promise.allSettled(layer.getAnimations({ subtree: true }).map((a) => a.finished)).then(finish);
    else finish();
  }
  const swipe = review ? null : bindSwipe(article, hint, decide, () => busy, signal);
  hintLine.hidden = review;
  bindCardArrows(
    left,
    right,
    (isLeft) => {
      if (review) browseReview(isLeft ? -1 : 1);
      else decide(isLeft);
    },
    signal,
    review,
  );
  const available = active();
  display(nextCard(deck, review ? null : progress.values.cursor, (c) => available.includes(c)));
}
