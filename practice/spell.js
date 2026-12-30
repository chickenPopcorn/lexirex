function spell(ctx) {
  const {root, deck, round, play, answer, clearHint, shuffle, button, speaker, signal} = ctx;
  const card = deck[(round + 2) % deck.length];
  const target = card.word.toLowerCase();
  const letters = shuffle(Array.from(target));
  if (letters.join('') === target) letters.push(letters.shift());

  const game = document.createElement('div');
  game.className = 'sp-game paper-table';
  game.style.setProperty('--sp-count', letters.length);
  if(letters.length>=8){
    game.classList.add('long');
    game.style.setProperty('--half',Math.ceil(letters.length/2));
  }
  game.innerHTML = `
    <p class="prompt">Drag or tap the letters to spell the word.</p>
    <img class="sp-picture" alt="">
    <div class="sp-row sp-slots paper-deck" role="group" aria-label="Spelling positions"></div>
    <div class="sp-row sp-bank paper-deck" role="group" aria-label="Available letters"></div>
  `;
  const picture = game.querySelector('.sp-picture');
  picture.src = card.src;
  const replay = button('Listen again','listen-btn sp-replay',()=>play(card.voice, replay));
  replay.insertAdjacentHTML('afterbegin',speaker);
  picture.before(replay);

  const row = game.querySelector('.sp-slots');
  const bank = game.querySelector('.sp-bank');
  function cell(parent,name) {
    const node = document.createElement('div');
    node.className = name;
    parent.append(node);
    return node;
  }
  // Index by physical card, not by character. Either "l" can fill either "l" slot.
  const slots = letters.map(()=>cell(row,'sp-slot'));
  row.setAttribute('aria-live','polite');
  const homes = letters.map(()=>cell(bank,'sp-home'));
  const placed = Array(letters.length).fill(null);
  const history = [];
  const firstOpen = () => placed.indexOf(null);
  const available = letter => letters.findIndex((c,i)=>c===letter && !placed.includes(i));
  let drag = null;
  let ignoreClick = false;
  const tiles = letters.map((word,i)=>{
    const tile = paperCard(button('', 'choice sp-tile', event=>{
      if (drag || (ignoreClick && event.detail)) return;
      choose(i, firstOpen());
    }), {word}, 'word');
    homes[i].append(tile);
    return tile;
  });

  function refresh() {
    tiles.forEach((tile,i)=>{
      tile.classList.remove('wrong');
      tile.disabled = placed.includes(i);
      tile.setAttribute('aria-label', tile.disabled
        ? 'Position '+(placed.indexOf(i)+1)+': '+letters[i] : letters[i]);
    });
    slots.forEach((slot,i)=>slot.classList.toggle('sp-current',i===firstOpen()));
    if (firstOpen()===-1) answer(true,'You spelled ' + target + '!');
    else clearHint();
  }

  // Keep the same element, dimensions and grab point. Move the button between
  // equal-sized cells, then animate only its displacement to the final location.
  function move(tile,destination) {
    const before = tile.getBoundingClientRect();
    tile.getAnimations().forEach(a=>a.cancel());
    tile.style.removeProperty('transform');
    tile.classList.remove('sp-drag');
    if (tile.parentNode !== destination) destination.append(tile);
    const after = tile.getBoundingClientRect();
    const dx = before.left-after.left, dy = before.top-after.top;
    if ((dx || dy) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      tile.animate([
        {transform:'translate('+dx+'px,'+dy+'px)',zIndex:3},
        {transform:'translate(0,0)',zIndex:3}
      ],{duration:190,easing:'cubic-bezier(.18,.8,.25,1)'});
    }
  }
  function choose(i,slot) {
    if (firstOpen()===-1 || placed.includes(i)) return;
    if (slot<0 || placed[slot]!==null) return;
    if (letters[i]!==target[slot]) {
      if (tiles[i]) {
        move(tiles[i],homes[i]);
        retryPaperCard(tiles[i]);
      }
      answer(false,'Try another letter.');
      return;
    }
    placed[slot]=i;
    history.push(slot);
    move(tiles[i],slots[slot]);
    refresh();
  }

  // Use the nearest slot, including the small gap between two cards.
  function hit(x,y) {
    const box = row.getBoundingClientRect();
    if (x<box.left-8 || x>box.right+8 || y<box.top-12 || y>box.bottom+12) return -1;
    let distance=Infinity, nearest=-1;
    slots.forEach((slot,i)=>{
      const r=slot.getBoundingClientRect();
      const d=Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2);
      if (d<distance) {distance=d; nearest=i;}
    });
    return nearest;
  }
  bank.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0 || drag) return;
    ignoreClick=false;
    const tile=event.target.closest('.sp-tile:enabled');
    if (!tile) return;
    const i=tiles.indexOf(tile);
    tile.getAnimations().forEach(a=>a.cancel());
    tiles.forEach(t=>t.classList.remove('wrong'));
    drag={i,tile,x:event.clientX,y:event.clientY,id:event.pointerId};
    tile.setPointerCapture(event.pointerId);
  });
  bank.addEventListener('pointermove',event=>{
    if (!drag || drag.id!==event.pointerId) return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<6) return;
    drag.moved=ignoreClick=true;
    drag.tile.classList.add('sp-drag');
    drag.tile.style.transform='translate('+dx+'px,'+dy+'px)';
    const position=hit(event.clientX,event.clientY);
    slots.forEach((slot,i)=>slot.classList.toggle('sp-target',i===position && placed[i]===null));
  });
  function release(event) {
    if (!drag || (event?.pointerId!=null && event.pointerId!==drag.id)) return;
    const {tile,i,id,moved}=drag;
    drag=null;
    if (tile.hasPointerCapture(id)) tile.releasePointerCapture(id);
    slots.forEach(slot=>slot.classList.remove('sp-target'));
    if (!moved) return;
    const slot=event?.type==='pointerup' ? hit(event.clientX,event.clientY) : -1;
    if (slot===-1 || placed[slot]!==null) move(tile,homes[i]);
    else choose(i,slot);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) bank.addEventListener(type,release);
  window.addEventListener('blur',release,{signal});
  signal.addEventListener('abort',()=>release(),{once:true});
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape') release();
    if (drag || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing ||
        firstOpen()===-1 || event.target.closest('input,textarea,[contenteditable]')) return;
    if (event.key==='Backspace') {
      event.preventDefault();
      if (!history.length) return;
      const slot = history.pop();
      const i = placed[slot];
      placed[slot] = null;
      move(tiles[i],homes[i]);
      refresh();
    } else if (/^[a-z]$/i.test(event.key)) {
      event.preventDefault();
      choose(available(event.key.toLowerCase()),firstOpen());
    }
  },{signal});
  root.append(game);
  refresh();
  play(card.voice, replay);
}
