function match(ctx) {
  matchingBoard(ctx, {
    left: 'picture',
    right: 'word',
    instruction: 'Tap or drag a picture to its word.',
    makeFace(node, card, side) {
      return paperCard(node, card, side);
    }
  });
}

// Shared by picture–word and word–meaning matching. Pair by card identity
// so different senses of the same spelling can be kept distinct.
function matchingBoard(ctx, {left, right, instruction, makeFace, boardClass = '', onProgress}) {
  const { root, deck, shuffle, play, answer, button, signal } = ctx;
  const firstColumn = shuffle(deck).slice(0, 3);
  // Rotating a shuffled column keeps every answer out of its own row.
  const offset = firstColumn.length === 2 ? 1 : shuffle([1, 2])[0];
  const secondColumn = firstColumn.slice(offset).concat(firstColumn.slice(0, offset));
  const style = document.createElement('style');
  style.textContent = `
    .mp-board.paper-deck {
      position:relative; isolation:isolate;
      grid-template-columns:repeat(2,minmax(0,1fr));
      width:min(100%,686px); margin:clamp(20px,3.5svh,34px) auto 0;
      gap:clamp(18px,2.9svh,29px) clamp(64px,22%,166px);
    }
    .mp-board .mp-cords {
      position:absolute; inset:0; width:100%; height:100%;
      z-index:1; pointer-events:none; overflow:visible;
    }
    .mp-cords .mp-cord, .mp-cords .mp-loose {
      fill:none; stroke:none;
      filter:drop-shadow(0 1px .6px #402a1952) drop-shadow(.5px 2.5px 1.8px #3d2a172b);
    }
    .mp-cords .mp-core {stroke:var(--shade); stroke-width:6.8; stroke-linecap:round}
    .mp-cords .mp-loose .mp-core {stroke-width:5.8}
    .mp-cords .mp-fibers {stroke:var(--glint); stroke-width:.5; stroke-linecap:round; opacity:.65}
    .mp-cords .mp-eyelet {fill:url(#mp-brass); stroke:#946b40;stroke-width:.7}
    .mp-cords .mp-hole {fill:#523f29;stroke:#ffefbd;stroke-width:.7}
    @media(prefers-reduced-motion:no-preference) {
      .mp-cord.tied {animation:mp-tie .3s ease-out}
      .mp-cord.from-right {animation-name:mp-tie-back}
      @keyframes mp-tie {from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
      @keyframes mp-tie-back {from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0)}}
    }
    .mp-board .mp-tile {
      position:relative; display:flex; align-items:stretch;
      width:100%; height:clamp(82px,14.5svh,136px);
      touch-action:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none;
    }
    .mp-board .paper-face {
      flex-direction:row; justify-content:center; min-height:0; padding:9px;
    }
    .mp-board .paper-picture {
      width:100%; height:100%; pointer-events:none; -webkit-user-drag:none;
    }
    .mp-board .mp-tile:not(.correct) { cursor:grab }
    .mp-board .mp-drag {z-index:2;pointer-events:none;opacity:.82}
    .mp-board .mp-drag .paper-face {
      box-shadow:var(--paper-shadow-correct); transform:none; animation:none;
    }
    .mp-board .mp-target .paper-face {
      outline:2px dashed var(--action); outline-offset:3px;
    }
    .mp-board [aria-pressed=true] .paper-face {
      outline:2px solid var(--action); outline-offset:-2px;
      box-shadow:var(--paper-shadow-correct);
    }
    /* Keep tied cards anchored. The strand and seal supply the feedback. */
    .mp-board .mp-tile.correct .paper-face {animation:none; transform:none}
    .mp-board .mp-tile.correct .paper-check {
      width:clamp(25px,4cqw,34px); top:-8px; right:-6px;
    }
    .mp-board .mp-tile.wrong .paper-retry {
      width:22px;height:22px;top:4px;right:5px;
    }
    @container (max-width:480px){
      .mp-board .mp-tile {font-size:clamp(22px,7.4cqw,30px)}
      .mp-board .paper-face {padding:6px}
    }
  `;
  const prompt = document.createElement('p');
  prompt.className = 'prompt';
  prompt.setAttribute('aria-live', 'polite');
  prompt.textContent = instruction;
  const board = document.createElement('div');
  board.className = 'mp-board paper-deck';
  if (boardClass) board.classList.add(boardClass);
  const table = document.createElement('div');
  table.className = 'paper-table';
  table.append(prompt, board);
  root.append(style, table);

  // Coordinates are local CSS pixels, so the braid stays the same weight on phones.
  const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const cords = svg('svg');
  cords.classList.add('mp-cords');
  cords.setAttribute('aria-hidden','true');
  board.append(cords);
  // Dark core, midtone, light and fine yarn highlight, in completion order.
  const threads = [
    ['#3c502f','#768956','#a8b885','#e6eac7'],
    ['#783e21','#be743e','#e3a669','#ffe4b8'],
    ['#2d4e59','#618695','#91b2bc','#e5f4ef']
  ];
  const defs = svg('defs');
  cords.append(defs);
  function gradient(id, stops, x, y) {
    const ramp = svg('linearGradient');
    Object.entries({id,x2:x,y2:y}).forEach(([k,v])=>ramp.setAttribute(k,v));
    for (const [offset,color] of stops) {
      const stop = svg('stop');
      stop.setAttribute('offset',offset);
      stop.setAttribute('stop-color',color);
      ramp.append(stop);
    }
    defs.append(ramp);
  }
  gradient('mp-brass', [[0,'#936439'],[.28,'#fff0bf'],[.58,'#c49a61'],[.85,'#976c3f'],[1,'#eed6a4']],.4,1);
  for (const [i,[dark,mid,light,glint]] of threads.entries()) {
    gradient('mp-ply-'+i,[[0,mid],[.15,light],[.31,glint],[.56,light],[.8,mid],[1,dark]],.08,1);
  }
  const joins = [];
  function edge(tile) {
    const box = tile.node.getBoundingClientRect();
    const frame = board.getBoundingClientRect();
    return {
      x: (tile.side === left ? box.right - 10 : box.left + 10) - frame.left,
      y: box.top + box.height / 2 - frame.top
    };
  }

  // Each ply is a slanted, rounded wrap across the core. Follow the tangent
  // and space wraps by distance rather than by horizontal position.
  function rope(index, loose=false) {
    const group = svg('g');
    group.classList.add(loose ? 'mp-loose' : 'mp-cord');
    group.style.setProperty('--shade',threads[index][0]);
    group.style.setProperty('--glint',threads[index][3]);
    const core = svg('path');
    core.classList.add('mp-core');
    const wraps = svg('g');
    const pins = [];
    for (let i=0; i<(loose ? 1 : 2); i++) {
      const eyelet=svg('circle');
      eyelet.classList.add('mp-eyelet');
      eyelet.setAttribute('r',6.8);
      const hole=svg('path');
      hole.classList.add('mp-hole');
      hole.setAttribute('d','M-4.3 0a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0 -8.6 0');
      group.append(eyelet,hole);
      pins.push({eyelet,hole});
    }
    group.append(core,wraps);
    cords.append(group);
    return {group,core,wraps,pins,index,loose};
  }
  function lay({core,wraps,pins,index,loose},a,b) {
    const dx=b.x-a.x, dy=b.y-a.y;
    const sag=Math.min(32,Math.abs(dx)*.19,Math.hypot(dx,dy)*.14);
    const bend=dx*.34;
    core.setAttribute('d',`M${a.x} ${a.y} C${a.x+bend} ${a.y+dy*.12+sag},${b.x-bend} ${b.y-dy*.12+sag},${b.x} ${b.y}`);
    pins.forEach(({eyelet,hole},i)=>{
      const {x,y}=i?b:a;
      eyelet.setAttribute('cx',x);
      eyelet.setAttribute('cy',y);
      hole.setAttribute('transform',`translate(${x} ${y})`);
    });
    const length=core.getTotalLength();
    const count=Math.max(0,Math.round((length-5)/4.4));
    const step=(length-5)/Math.max(1,count);
    // Sample the entire path before updating the SVG, avoiding interleaved
    // geometry reads and transform writes on each pointer move.
    const transforms = Array.from({length:count},(_,i)=>{
      const d=2.5+(i+.5)*step;
      const p=core.getPointAtLength(d), q=core.getPointAtLength(d+1);
      const angle=Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI;
      return `translate(${p.x} ${p.y}) rotate(${angle}) scale(${step/4.4} ${loose ? .84 : 1})`;
    });
    // Reuse the wraps during a drag. Only their transforms change.
    while (wraps.childElementCount>count) wraps.lastChild.remove();
    while (wraps.childElementCount<count) {
      const ply=svg('g');
      ply.innerHTML=`<path fill="url(#mp-ply-${index})" d="M-4.2 -3.1 Q-3.5 -4.6 -.5 -3.6 C2 -2 3.7 .6 4.2 3.1 Q3.5 4.6 .5 3.6 C-2 2 -3.7 -.6 -4.2 -3.1Z"/>
        <path class="mp-fibers" d="M-3.2 -3.2Q-.3 -1.8 1.8 2.4 M-2 -3.4Q.8 -1.7 2.4 1.9"/>`;
      wraps.append(ply);
    }
    transforms.forEach((value,i)=>wraps.children[i].setAttribute('transform',value));
  }
  function position(join) {
    lay(join,edge(join.start),edge(join.end));
  }
  function tie(first,second) {
    const fromRight = first.side === right;
    const start = fromRight ? second : first;
    const end = fromRight ? first : second;
    const join = {...rope(joins.length),start,end};
    join.group.classList.add('tied');
    if (fromRight) join.group.classList.add('from-right');
    joins.push(join);
    position(join);
  }
  const resize = new ResizeObserver(()=>joins.forEach(position));
  resize.observe(board);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});

  let selected = null;
  let missed = null;
  let pairs = 0;
  (onProgress || ctx.setProgress)?.(pairs, firstColumn.length);

  function select(tile) {
    if (tile.node.classList.contains('correct')) {
      const recording = tile.side === 'meaning' ? tile.card.meaningVoice : tile.card.voice;
      if (recording) play(recording);
      return;
    }
    if (missed) {
      missed.classList.remove('wrong');
      missed = null;
    }
    if (!selected || selected.side === tile.side) {
      if (selected) selected.node.setAttribute('aria-pressed', 'false');
      selected = selected === tile ? null : tile;
      if (selected) selected.node.setAttribute('aria-pressed', 'true');
      prompt.textContent = selected
        ? 'Now find its ' + (selected.side === left ? right : left) + '.'
        : instruction;
      return;
    }
    if (selected.card !== tile.card) {
      missed = tile.node;
      retryPaperCard(missed);
      answer(false, 'Try a different match.');
      return;
    }

    for (const item of [selected, tile]) {
      item.node.removeAttribute('aria-pressed');
      const silent = item.side === 'meaning' && !item.card.meaningVoice;
      const label = item.side === 'meaning' ? item.card.meaning : item.card.word;
      item.node.setAttribute('aria-label', (silent ? 'Matched. ' : 'Matched. Hear ') + label);
      if (silent) item.node.setAttribute('aria-disabled', 'true');
      item.node.classList.add('correct');
    }
    tie(selected,tile);
    selected = null;
    pairs++;
    ctx.matched?.(tile.card.id);
    (onProgress || ctx.setProgress)?.(pairs, firstColumn.length);
    play(tile.card.voice);
    prompt.textContent = pairs === firstColumn.length ? 'All pairs matched!' : 'Find the next pair.';
    if (pairs === firstColumn.length) answer(true, 'You matched every pair!');
  }

  // Move the actual button so its grid slot, artwork and grab point never resize.
  const tiles = new Map();
  let drag = null;
  let suppressClick = false;
  function dropTarget(event) {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const tile = tiles.get(hit?.closest('.mp-tile, .mp-entry'));
    if (tile && tile.side !== drag.tile.side && !tile.node.classList.contains('correct')) return tile;
  }
  function release(event) {
    if (!drag || (event?.pointerId != null && event.pointerId !== drag.id)) return;
    const { tile, id, over, moved } = drag;
    const target = moved && event?.type === 'pointerup' ? dropTarget(event) : null;
    drag.line?.group.remove();
    drag = null;
    if (tile.node.hasPointerCapture(id)) tile.node.releasePointerCapture(id);
    tile.entry.style.removeProperty('transform');
    tile.entry.classList.remove('mp-drag');
    over?.node.classList.remove('mp-target');
    if (!target) return;
    if (selected) selected.node.setAttribute('aria-pressed','false');
    selected = null;
    select(tile);
    select(target);
  }
  board.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const tile = tiles.get(event.target.closest('.mp-tile'));
    if (!tile || tile.node.classList.contains('correct')) return;
    drag = { tile, id:event.pointerId, x:event.clientX, y:event.clientY, start:edge(tile) };
    tile.node.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx,dy) < 6) return;
    drag.moved = suppressClick = true;
    const node = drag.tile.entry;
    node.classList.add('mp-drag');
    node.style.transform = `translate(${dx}px,${dy}px)`;
    const over = dropTarget(event);
    if (!drag.line) {
      // Keep the active yarn color when dropping in either direction.
      drag.line = rope(joins.length,true);
    }
    const frame = board.getBoundingClientRect();
    const tip = over ? edge(over) : {
      x:Math.max(0,Math.min(frame.width,event.clientX-frame.left)),
      y:Math.max(0,Math.min(frame.height,event.clientY-frame.top))
    };
    lay(drag.line,drag.start,tip);
    if (drag.over !== over) {
      drag.over?.node.classList.remove('mp-target');
      over?.node.classList.add('mp-target');
      drag.over = over;
    }
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    board.addEventListener(type,release);
  }
  window.addEventListener('blur',release,{signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape') release()},{signal});
  signal.addEventListener('abort',()=>release(),{once:true});
  board.addEventListener('click',event=>{
    if (suppressClick && event.detail) event.stopPropagation();
  },true);

  function makeTile(card, side) {
    const tile = { card, side };
    const node = button('', 'choice mp-tile', () => select(tile));
    node.setAttribute('aria-pressed', 'false');
    tile.node = node;
    tile.entry = makeFace(node,card,side);
    tiles.set(node,tile);
    tiles.set(tile.entry,tile);
    resize.observe(node);
    return tile.entry;
  }

  firstColumn.forEach((card, index) => {
    board.append(makeTile(card, left), makeTile(secondColumn[index], right));
  });
}
