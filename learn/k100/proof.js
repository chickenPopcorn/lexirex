// Executed in the offline review deck after its normal asset loader has settled.
(requested) => {
  const [renderer,duration,action] = plan[card.sense_id];
  const times = requested || Array.from({length:16}, (_,i)=>Math.round(i*duration/15));
  if (times.some(ms=>ms<0 || ms>duration) || times.length>32)
    throw Error('Choose up to 32 samples within 0–'+duration+' ms.');
  const samples = [...new Set([0,...times,duration])].sort((a,b)=>a-b);
  const strip = document.createElement('canvas');
  strip.width = 4*336;
  strip.height = Math.ceil(samples.length/4)*254;
  const ctx = strip.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,strip.width,strip.height);
  ctx.font = '16px Text, serif';
  ctx.fillStyle = getComputedStyle(el('word')).color;
  const frames = new Set();
  for (const [i,ms] of samples.entries()) {
    paintScene(stories[renderer],ms/duration,'story');
    const x = i%4*336, y = Math.floor(i/4)*254;
    ctx.drawImage(canvas,x,y,336,224);
    ctx.fillText(ms+' ms',x+12,y+244);
    frames.add(canvas.toDataURL());
  }
  if (frames.size<2) throw Error('No visible change sampled. Check the renderer or sample times.');
  const art = document.createElement('canvas');
  art.width = poster.naturalWidth;
  art.height = poster.naturalHeight;
  art.getContext('2d').drawImage(poster,0,0);
  return {sense:card.sense_id,renderer,action,duration_ms:duration,samples_ms:samples,
          distinct_samples:frames.size,strip:strip.toDataURL(),poster:art.toDataURL()};
}
