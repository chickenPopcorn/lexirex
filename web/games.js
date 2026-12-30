import { $, bar, button, heading, link, node, picture, play, shuffle, stop } from './ui.js';
import { arrow, speaker, listen, match, spell, meaning, odd, relations } from './widgets.js';

const activities = [
  ['listen', 'Listen & Find', listen],
  ['match', 'Match the Pairs', match],
  ['spell', 'Spell the Word', spell],
  ['meaning', 'Match the Meanings', meaning],
  ['odd', 'Which Doesn’t Belong?', odd],
  ['relations', 'Synonyms & Antonyms', relations],
];
export function choices(deck, content) {
  const sounds = content.sounds || {};
  const media = deck.filter((c) => c.src && c.voice);
  return {
    listen: media,
    match: media,
    spell: media.filter((c) => /^[a-z]+$/.test(c.word)),
    meaning: media.filter((c) => c.meaning && c.meaningVoice),
    odd: !!(content.illustrations && sounds.odd),
    relations: !!(
      content.relationArt?.things &&
      content.relationArt?.animals &&
      'similar opposite big large tiny cold hot warm tall quick fast slow soft happy sad glad long'
        .split(' ')
        .every((w) => sounds[w])
    ),
  };
}

export function practice({ deck, content, route, signal }) {
  const eligible = choices(deck, content);
  const activeIds = new Set(deck.map((c) => c.id));
  const known = new Set(content.deck.filter((c) => !activeIds.has(c.id)).map((c) => c.word));
  const extraRounds = new Map();
  for (const [key, , game] of activities) {
    if (!game.roundWords) continue;
    const rounds = game.roundWords.flatMap((words, index) =>
      words.some((word) => known.has(word)) ? [] : [index],
    );
    extraRounds.set(key, rounds);
  }
  const can = ([key]) =>
    Array.isArray(eligible[key])
      ? eligible[key].length >= (key === 'spell' ? 1 : 2)
      : eligible[key] && extraRounds.get(key).length > 0;
  const available = activities.filter(can);
  const activity = available.find((a) => a[0] === route);
  const progress = node('span');
  progress.id = 'progress';
  $('app').append(
    bar(activity ? 'All activities' : 'My words', activity ? 'practice' : 'home', progress),
  );
  const section = node('section', activity ? 'activity' : 'menu');
  $('app').append(section);
  if (!activity) {
    section.append(picture('reader-256.png', 'reader'), heading('Practice'));
    for (const [i, label] of ['My words (' + deck.length + ')', 'More word games'].entries()) {
      const group = available.filter((a) => Array.isArray(eligible[a[0]]) === (i === 0));
      if (!group.length && i === 1) continue;
      section.append(node('h2', 'group-name', label));
      for (const [key, name] of group) section.append(link(name, key, 'forward'));
      if (i === 0 && deck.length < 2) {
        section.append(
          node('p', 'small-copy', deck.length ? 'One word left to practice.' : 'No active words.'),
        );
        if (deck.length) section.append(link('Review ' + deck[0].word, 'learn', 'forward'));
        if (!deck.length) section.append(link('Review words', 'review', 'forward'));
      }
    }
    return;
  }
  const [id, name, show] = activity;
  section.append(heading(name));
  let scope;
  let results = [];
  const root = node('div');
  root.id = 'round';
  const bottom = node('div', 'bottom'),
    feedback = node('p'),
    go = button('', '', null);
  feedback.id = 'feedback';
  feedback.setAttribute('role', 'status');
  go.id = 'advance';
  bottom.append(feedback, go);
  section.append(root, bottom);
  let pool = Array.isArray(eligible[id]) ? shuffle(eligible[id]) : [];
  const total =
    extraRounds.get(id)?.length ?? (['spell', 'listen'].includes(id) ? Math.min(5, pool.length) : 1);
  signal.addEventListener('abort', () => scope?.abort(), { once: true });
  function render(round) {
    scope?.abort();
    scope = new AbortController();
    stop();
    root.replaceChildren();
    progress.textContent = round + 1 + ' / ' + total;
    feedback.textContent = '';
    go.hidden = true;
    bottom.hidden = false;
    if (round === total) {
      content.rounds?.finish(id, results);
      results = [];
      bottom.hidden = true;
      progress.textContent = '';
      const end = node('div', 'finished stock');
      end.append(
        picture(pool[0]?.src || 'reader-256.png', 'portrait'),
        node('h2', '', 'Round complete'),
        button('Practice again', 'text-link', () => {
          pool = shuffle(pool);
          render(0);
        }),
        link('Back to My words', 'home'),
      );
      root.append(end);
      end.querySelector('button').focus();
      return;
    }
    const clearHint = () => {
      if (go.hidden) feedback.textContent = '';
    };
    const answer = (correct, message) => {
      if (!go.hidden) return;
      // Matching reports each completed pair separately. Never retain guessed input.
      if (!correct || !['match', 'meaning'].includes(id)) {
        const sense = ['listen', 'spell'].includes(id) ? pool[round].id : null;
        results.push({ sense, correct });
      }
      feedback.textContent = message;
      feedback.classList.toggle('success', correct);
      if (correct) {
        go.hidden = false;
        go.innerHTML = (round + 1 === total ? 'Finish' : 'Next') + arrow;
        go.onclick = () => render(round + 1);
      }
    };
    const setProgress = (current, max) => {
      progress.textContent = current + ' / ' + max;
    };
    let cards = pool.slice(0, 3);
    if (id === 'listen') {
      cards = shuffle(pool.filter((c) => c !== pool[round])).slice(0, 2);
      cards.splice(1, 0, pool[round]);
    } else if (id === 'spell') cards = [pool[round]];
    root.addEventListener('pointerdown', clearHint, { signal: scope.signal });
    show({
      ...content,
      root,
      deck: cards,
      round: extraRounds.get(id)?.[round] ?? 0,
      answer,
      clearHint,
      setProgress,
      matched: (sense) => results.push({ sense, correct: true }),
      play,
      signal: scope.signal,
      shuffle,
      button,
      speaker,
    });
    if (round > 0) section.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  render(0);
}
