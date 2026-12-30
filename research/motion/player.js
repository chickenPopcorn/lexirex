const cards=[
  ['flutter','ˈflʌtər',flutter,2450,['The owl holds its wings open.','The whole painting moves together.','Four wingbeats carry the owl forward. A loose feather follows.']],
  ['leap','liːp',leap,2150,['The hare is already in the air.','A single pose follows the jump.','The hare crouches, springs over the log and lands.']],
  ['balloon','bəˈluːn',balloon,3180,['A rabbit peers out of the basket.','The balloon and birds move as one.','The balloon rises. The basket swings and a rabbit peeks out.']],
  ['honey','ˈhʌni',honey,2850,['Honey runs from a wooden dipper.','Only the bees move.','A bead slides down the honey and sends out a little ripple.']],
  ['leaky','ˈliːki',leaky,2280,['Water escapes through a hole.','The whole can rocks.','Follow the water from the hole to the rings in the puddle.']],
  ['wobbly','ˈwɑbli',wobbly,2410,['The blocks lean to one side.','The tower rocks like one solid piece.','The base stays put. Each block tips a little later than the one below.']]
];
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const modes=['still','simple','story'];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let current=Math.max(0,cards.findIndex(c=>c[0]===location.hash.slice(1)));
let mode=modes.includes(query.get('mode'))?query.get('mode'):'story';
let playhead=null,voice=null,raf;
const tabs=Array.from(document.querySelectorAll('nav button'));
function draw(t){
  pen.setTransform(1.5,0,0,1.5,0,0);
  pen.fillStyle='#fff';pen.fillRect(0,0,768,512);
  pen.save();pen.globalCompositeOperation='multiply';
  cards[current][2](t,reduce.matches?'still':mode);
  pen.restore();
}
function stop(){
  cancelAnimationFrame(raf);
  playhead?.cancel();playhead=null;
  voice?.pause();voice=null;
  $('voice').classList.remove('playing');
}
function pronounce(){
  const clip=new Audio(media[cards[current][0]+'Voice']);
  voice=clip;
  clip.onplaying=()=>{if(voice===clip)$('voice').classList.add('playing')};
  clip.onended=()=>{if(voice===clip)$('voice').classList.remove('playing')};
  clip.play().catch(()=>{if(voice===clip)$('note').textContent='Tap the word to hear it.'});
}
function play(speak=false){
  stop();
  if(speak)pronounce();
  const duration=cards[current][3];
  draw(0);
  if(reduce.matches||mode==='still')return;
  // Use the browser timeline so every illustration can be scrubbed and
  // captured deterministically, independent of display refresh rate.
  playhead=canvas.animate([{},{}],{duration,fill:'both'});
  function frame(){
    if(!playhead)return;
    const t=clamp(playhead.currentTime/duration);
    draw(t);
    if(t<1)raf=requestAnimationFrame(frame);
    else{playhead.cancel();playhead=null}
  }
  raf=requestAnimationFrame(frame);
}
function display(speak=false){
  const [word,ipa,,,descriptions]=cards[current];
  const still=reduce.matches || mode==='still';
  $('word').textContent=word;
  $('ipa').textContent='/'+ipa+'/';
  $('voice').setAttribute('aria-label','Hear '+word);
  $('step').textContent=(current+1)+' / '+cards.length;
  $('note').textContent=reduce.matches?'Reduced motion is on. Tap the word to hear it.':descriptions[modes.indexOf(mode)];
  $('stage').setAttribute('aria-label',descriptions[0]+(still?'':' Replay animation.'));
  $('replay').hidden=still;
  $('stage').disabled=still;
  $('stage').style.cursor=still?'default':'pointer';
  for(const tab of tabs){
    tab.disabled=reduce.matches && tab.dataset.mode!=='still';
    tab.setAttribute('aria-pressed',tab.dataset.mode===(reduce.matches?'still':mode));
  }
  if(query.has('hold') && !speak){stop();draw(0)}else play(speak);
}
function step(n){
  current=(current+n+cards.length)%cards.length;
  display(true);
}
async function init(){
  await Promise.all(Object.entries(media).filter(([,v])=>v.startsWith('data:image/')).map(async([key,src])=>{
    const image=new Image();image.src=src;await image.decode();images[key]=image;
  }));
  $('prev').onclick=()=>step(-1);
  $('next').onclick=()=>step(1);
  $('replay').onclick=$('stage').onclick=()=>play(false);
  $('word').onclick=$('voice').onclick=()=>play(true);
  for(const tab of tabs)tab.onclick=()=>{mode=tab.dataset.mode;display(true)};
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='ArrowLeft')step(-1);
    if(e.key==='ArrowRight')step(1);
    if(e.key==='Escape'){stop();draw(0)}
  });
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();draw(0)}});
  reduce.addEventListener('change',()=>display(false));
  document.body.dataset.ready='yes';
  display();
}
init().catch(()=>{$('note').textContent='Could not open this illustration.'});
