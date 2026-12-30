const activities = [
  ['listen', 'Listen & Find', listen, 3, 1],
  ['match', 'Match the Pairs', match, 1, 0],
  ['spell', 'Spell the Word', spell, 3, 2],
  ['meaning', 'Match the Meanings', meaning, 1, 1],
  ['odd', 'Which Doesn’t Belong?', odd, 3, 2],
  ['relations', 'Synonyms & Antonyms', relations, 4, 0],
];
const $ = id => document.getElementById(id);
const root = $('round');
const bottom = document.querySelector('.bottom');
const go = $('advance');
const player = new Audio();
let scope, playback = 0, activeSpeaker;
function clearSpeaker() {
  activeSpeaker?.classList.remove('playing');
  activeSpeaker = null;
}
player.addEventListener('ended',clearSpeaker);
player.addEventListener('error',clearSpeaker);
function stop() {
  playback++;
  clearSpeaker();
  player.pause();
}
function play(url, control) {
  stop();
  const attempt = playback;
  $('soundStatus').textContent = '';
  player.src = url;
  player.play().then(() => {
    if (control && attempt === playback && !player.ended) {
      activeSpeaker = control;
      control.classList.add('playing');
    }
  }).catch(error => {
    if (attempt !== playback || error.name==='AbortError') return;
    if (error.name === 'NotAllowedError') {
      const replay = root.querySelector('.listen-btn');
      if (replay) replay.lastChild.textContent = 'Listen';
      return;
    }
    $('soundStatus').textContent = 'Sound unavailable. Please try again.';
  });
}
function shuffle(input) {
  const items = [...input];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function button(label, className, handler) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.className = className;
  node.onclick = handler;
  return node;
}
function render(round = 0, includeKnown = false) {
  stop();
  scope?.abort();
  scope = new AbortController();
  const { signal } = scope;
  const activity = activities.find(([id]) => location.hash === '#'+id);
  const [id,title,show,rounds,art] = activity || ['menu','Practice'];
  const usesDeck = ['listen','match','meaning','spell'].includes(id);
  const deck = usesDeck && !includeKnown ? content.deck.filter(c=>!remembered.has(c)) : content.deck;
  const total = ['listen','spell'].includes(id) ? deck.length : rounds;
  const short = usesDeck && deck.length < (id==='spell' ? 1 : 2);
  const done = activity && round === total;
  document.title = title + ' · Talesaurus';
  root.replaceChildren();
  $('soundStatus').textContent = '';
  $('heading').textContent = title;
  $('back').href = activity ? '#menu' : 'index.html';
  $('back').innerHTML = arrow + (activity ? 'All activities' : 'Word cards');
  $('progress').textContent = activity && !done ? (round+1)+' / '+total : '';
  $('feedback').textContent = '';
  go.hidden = true;
  bottom.hidden = !activity || done;
  document.querySelector('section').classList.toggle('menu',!activity);
  $('heading').focus({preventScroll:true});
  window.scrollTo(0,0);
  document.querySelector('.reader').hidden=!!activity;
  document.querySelector('.reader').src=content.logo;
  if (!activity) {
    for (const [key,name] of activities) {
      const link = document.createElement('a');
      link.href = '#'+key;
      link.textContent = name;
      link.insertAdjacentHTML('beforeend',arrow);
      root.append(link);
    }
    return;
  }
  if (short) {
    bottom.hidden=true;
    $('progress').textContent='';
    const note=document.createElement('div');
    note.className='finished';
    const message=document.createElement('p');
    message.textContent=deck.length ? 'This activity needs at least two words. You have one left.' : 'You’ve remembered all your words!';
    const link=document.createElement('a');
    link.href='index.html';
    link.textContent='Word cards';
    note.append(message,button('Practice all words','',()=>render(0,true)),link);
    root.append(note);
    return;
  }
  if (done) {
    const end = document.createElement('div');
    end.className = 'finished';
    const image = new Image();
    image.alt = '';
    image.src = content.deck[art].src;
    const heading = document.createElement('h2');
    heading.textContent = 'Well done!';
    const next = activities[activities.indexOf(activity)+1];
    const link = document.createElement('a');
    link.href = '#' + (next ? next[0] : 'menu');
    link.textContent = next ? next[1] : 'All activities';
    link.insertAdjacentHTML('beforeend',arrow);
    end.append(image,heading,button('Play again','',()=>render(0,includeKnown)),link);
    root.append(end);
    return;
  }
  function answer(correct,message) {
    if(signal.aborted || !go.hidden) return;
    $('feedback').textContent = message;
    $('feedback').classList.toggle('success',correct);
    if(correct) {
      go.hidden = false;
      go.innerHTML = (round + 1 === total ? 'Finish' : 'Next') + arrow;
      go.onclick = ()=>render(round + 1,includeKnown);
    }
  }
  // Clear on input start. A synthetic click after a drag must preserve its result.
  function clearHint() {
    if(go.hidden) $('feedback').textContent='';
  }
  root.addEventListener('pointerdown',clearHint,{signal});
  root.addEventListener('keydown',event=>{
    if(event.key==='Enter' || event.key===' ') clearHint();
  },{signal});
  function setProgress(count, maximum) {
    $('progress').textContent = count+' / '+maximum;
  }
  show({...content,deck,root,round,play,answer,clearHint,shuffle,button,speaker,signal,setProgress});
}
remembered.watch(()=>{if(['#listen','#match','#meaning','#spell'].includes(location.hash))render()});
window.addEventListener('hashchange',()=>render());
window.addEventListener('pagehide',stop);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
render();
