const el=id=>document.getElementById(id);
const poster=el('poster'), field=el('jump'), statusLine=document.querySelector('.status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const lively=typeof accents!=='undefined';
const animated=words.filter(w=>lively?accents.has(w.sense_id):plan[w.sense_id]);
if(lively && (animated.length!==accents.size || !words.every(w=>plan[w.sense_id]))){
  throw Error('The motion plan and the review batch differ');
}
const params=new URLSearchParams(location.search);
const linkedWord=()=>words.find(w=>w.spelling===location.hash.slice(1));
const initial=linkedWord();
let list=params.has('all')||(initial&&!animated.includes(initial)) ? words : animated;
let card=initial||list[0], activeClip, request, clock, revision=0;
const loopPauseMs=3000;
let loopTimer=null,autoPlay=false;
const tabs=[el('motion'),el('all')];
el('motion').textContent=(lively?'Details (':'Stories (')+animated.length+')';
el('all').textContent='All '+words.length;
if(lively){
  const link=document.querySelector('footer a');
  link.textContent='Original 34';
  link.href='k-story.html';
  document.title='LexiRex · 100 moving pictures';
}
const files=new Map();
function source(name){
  if(!files.has(name)){
    const img=new Image();
    img.src=media[name];
    const layers=name==='porch'?['rocking']:[];
    const load=layers.map(async key=>{images[key]=await source(key)});
    files.set(name,Promise.all([img.decode(),...load]).then(()=>img));
  }
  return files.get(name);
}
function silence(){
  activeClip?.pause();
  activeClip=null;
  for(const n of document.querySelectorAll('.playing'))n.classList.remove('playing');
}
function halt(){
  revision++;
  clearTimeout(loopTimer);
  loopTimer=null;autoPlay=false;
  cancelAnimationFrame(request);
  clock?.cancel();clock=null;
}
function stop(){
  halt();silence();
  poster.hidden=false;
  canvas.hidden=true;
}
function say(meaning=false){
  silence();
  const audio=new Audio(meaning?card.gloss_audio:card.word_audio);
  activeClip=audio;
  audio.onplaying=()=>{
    if(activeClip!==audio)return;
    for(const id of (meaning?['gloss']:['word','hear']))el(id).classList.add('playing');
  };
  audio.onended=()=>{if(activeClip===audio)silence()};
  audio.play().catch(e=>{
    if(activeClip!==audio||e.name==='AbortError')return;
    if(e.name!=='NotAllowedError')el('error').textContent='Audio unavailable.';
    silence();
  });
}
function recipe(){
  return reduced.matches||!pen?null:plan[card.sense_id];
}
async function replay(still=false){
  halt();
  const desc=recipe(), rev=revision;
  autoPlay=!!desc && !still;
  if(!desc||document.hidden)return;
  const [name,duration]=desc;
  const sheet=name==='leap'?'hare-poses':sheetOf[name];
  try{
    const [_,asset]=await Promise.all([poster.decode(),sheet?source(sheet):null]);
    if(rev!==revision)return;
    if(sheet)images[sheet]=asset;
    images.art=poster;
    if(name==='leap')images.log=poster;
    if(name==='wobbly')images.blocks=poster;
    if(name==='leaky')images.can=poster;
    const render=stories[name];
    paintScene(render,0,'story');
    canvas.hidden=false;poster.hidden=true;
    if(still)return;
    clock=canvas.animate([{},{}],{duration,fill:'both'});
    const frame=()=>{
      if(rev!==revision)return;
      const t=clamp(clock.currentTime/duration);
      paintScene(render,t,'story');
      if(t<1)request=requestAnimationFrame(frame);
      else {
        clock.cancel();clock=null;
        // Hold the painted ending without redrawing it or restarting narration.
        loopTimer=setTimeout(()=>replay(),loopPauseMs);
      }
    };
    request=requestAnimationFrame(frame);
  }catch{
    if(rev===revision){
      autoPlay=false;canvas.hidden=true;poster.hidden=false;
      el('error').textContent='Showing the still illustration.';
    }
  }
}
function present(speak=true,run=true){
  stop();el('error').textContent='';
  field.value=card.spelling;
  const item=recipe();
  el('count').textContent=(list.indexOf(card)+1)+' / '+list.length;
  el('word').textContent=card.spelling;
  el('ipa').textContent='/'+card.ipa+'/';
  el('hear').setAttribute('aria-label','Hear '+card.spelling);
  el('gloss').textContent=card.gloss;
  poster.src=card.illustration;
  poster.alt=card.spelling;
  el('picture').disabled=!item;
  el('picture').setAttribute('aria-label',item?item[2]+' Replay illustration.':card.spelling);
  statusLine.hidden=!!item;
  statusLine.textContent=reduced.matches?'Reduced motion':'Still illustration';
  if(speak)say();
  if(item)replay(!run);
  else if(pen && card.sense_id==='hopscotch.n.01')showLanding();
}
// A court alone omits the one-foot landing. Keep it as the fallback
// while the stationary landing is rendered, without creating a timeline.
async function showLanding(){
  const ticket=revision;
  try{
    const [img]=await Promise.all([source('play'),poster.decode()]);
    if(ticket!==revision)return;
    images.play=img;images.art=poster;
    paintScene(hop,1,'story');
    canvas.hidden=false;poster.hidden=true;
    el('picture').setAttribute('aria-label','A child balancing on one foot on the hopscotch court.');
  }catch{/* The original illustration remains visible. */}
}
function choose(w,speak=true,run=true){
  card=w;
  if(!list.includes(w))list=words;
  const only=list===animated;
  tabs[0].setAttribute('aria-pressed',only);tabs[1].setAttribute('aria-pressed',!only);
  if(field.options.length!==list.length){
    field.replaceChildren(...list.slice().sort((a,b)=>a.spelling.localeCompare(b.spelling))
      .map(w=>new Option(w.spelling,w.spelling)));
  }
  if(location.protocol.startsWith('http')){
    const url=new URL(location);
    url.hash=w.spelling;
    if(only)url.searchParams.delete('all');else url.searchParams.set('all','1');
    history.replaceState(null,'',url);
  }
  present(speak,run);
}
function step(delta){choose(list[(list.indexOf(card)+delta+list.length)%list.length])}
tabs[0].onclick=()=>{list=animated;choose(list.includes(card)?card:list[0])};
tabs[1].onclick=()=>{list=words;choose(card)};
field.onchange=()=>choose(list.find(w=>w.spelling===field.value));
el('prev').onclick=()=>step(-1);el('next').onclick=()=>step(1);
el('gloss').onclick=()=>say(true);
el('word').onclick=el('hear').onclick=()=>{say();replay()};
el('picture').onclick=()=>{silence();replay()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')stop();
  if(e.altKey||e.ctrlKey||e.metaKey||e.target===field)return;
  if(e.key==='ArrowRight')step(1);
  if(e.key==='ArrowLeft')step(-1);
});
let startTouch=null,swiped=false;
const page=document.querySelector('article');
page.addEventListener('pointerdown',e=>{
  swiped=false;
  if(e.isPrimary&&e.button===0)startTouch={id:e.pointerId,x:e.clientX,y:e.clientY};
});
page.addEventListener('pointercancel',()=>startTouch=null);
window.addEventListener('pointerup',e=>{
  if(startTouch?.id!==e.pointerId)return;
  const x=e.clientX-startTouch.x,y=e.clientY-startTouch.y;
  startTouch=null;
  if(Math.abs(x)>65&&Math.abs(x)>Math.abs(y)*1.5){swiped=true;step(x<0?1:-1)}
});
page.addEventListener('click',e=>{if(swiped&&e.detail)e.stopPropagation()},true);
window.addEventListener('hashchange',()=>{
  const target=linkedWord();
  if(target)choose(target,false);
});
function suspend(){
  const resume=autoPlay;
  stop();
  autoPlay=resume;
}
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',e=>{if(e.persisted && autoPlay)replay()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)suspend();
  else if(autoPlay)replay();
});
reduced.addEventListener('change',()=>present(false,!params.has('hold')));
choose(card,false,!params.has('hold'));
