const article=document.querySelector('.stage article');
const stage=article.parentElement;
const library=el('library');
const params=new URLSearchParams(location.search);
const demo=['rex','keep'].includes(params.get('demo')) ? params.get('demo') : null;
if(demo) document.body.classList.add('demo');
let previous=null;
let animating=false;

function activeCards() {
  return deck.map((card,index)=>!demo && remembered.has(card) ? -1 : index).filter(n=>n>=0);
}
function updateMemory(card,known) {
  if (!remembered.set(card,known)) {
    el('storage-note').textContent='Changes last only until this page closes.';
  }
}
function display(index,autoplay) {
  story?.reset();
  stopAudio();
  const active=activeCards();
  const finished=!active.length;
  const count=deck.length-active.length;
  el('saved').hidden=count===0 || finished;
  el('saved').textContent='Remembered ('+count+')';
  el('finished').hidden=!finished;
  article.inert=finished;
  article.classList.toggle('complete',finished);
  el('count').hidden=!!previous || finished;
  el('notice').hidden=!previous;
  el('confirmation').textContent=previous ? previous.word+' ✓' : '';
  el('prev').hidden=el('next').hidden=finished;
  if(finished) {
    // Keep the same paper dimensions even when returning to an empty deck.
    if(!el('word').textContent)showCard();
    return;
  }
  i=active.find(n=>n>=index) ?? active[0];
  el('count').textContent=(active.indexOf(i)+1)+' / '+active.length;
  showCard();
  if(autoplay)playClip('full');
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function decide(feed,peek) {
  if(animating || library.open || article.inert || (!demo && remembered.has(deck[i])))return;
  stopAudio();
  const effect=reducedMotion.matches ? null : departure(article,feed,peek);
  article.style.removeProperty('transform');
  animating=true;
  if(effect)stage.append(effect);
  previous=null;
  if(feed && !demo) {
    previous=deck[i];
    updateMemory(previous,true);
  }
  display(i+1,false);
  const next=i;
  function finish(){
    effect?.remove();
    animating=false;
    if(!el('finished').hidden) {
      el('finished').querySelector('h2').focus({preventScroll:true});
    } else if(!demo && next===i && !current && !library.open && !document.hidden) {
      playClip('full');
    }
  }
  if(!effect)finish();
  else Promise.allSettled(effect.getAnimations({subtree:true}).map(a=>a.finished)).then(finish);
}

const controls = new AbortController();
const swipe = bindSwipe(article, el('swipe-hint'), decide,
  () => animating || library.open, controls.signal, demo);
bindCardArrows(el('prev'), el('next'), feed => {
  if (!swipe.active() && !library.open) decide(feed);
}, controls.signal);
function restore(card){
  if(animating)return;
  if(library.open)library.close();
  updateMemory(card,false);
  previous=null;
  display(deck.indexOf(card),true);
  el('word').focus({preventScroll:true});
}
el('undo').onclick=()=>{if(previous)restore(previous)};
function listWords(){
  const entries=deck.filter(remembered.has);
  if(!entries.length){
    library.close();
    return;
  }
  el('saved-words').replaceChildren(...entries.map(card=>{
    const row=document.createElement('li');
    const word=document.createElement('span');
    word.textContent=card.word;
    const back=document.createElement('button');
    back.textContent='Restore';
    back.setAttribute('aria-label','Restore '+card.word);
    back.onclick=()=>restore(card);
    row.append(word,back);
    return row;
  }));
}
el('see-all').onclick=el('saved').onclick=()=>{
  if(animating)return;
  stopAudio();
  story?.stop();
  listWords();
  if(el('saved-words').childElementCount)library.showModal();
};
el('close').onclick=()=>library.close();
if(!demo)remembered.watch(()=>{
  swipe.cancel();
  previous=null;
  display(i,false);
  if(library.open)listWords();
});
