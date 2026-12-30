// Build the same painters used by the offline review deck. One isolated
// canvas and one timeline per reader, with only the current sheets decoded.
function painters(canvas) {
  /* PAINTERS */
  return { images, plan, sheetOf, stories, paintScene, pen };
}

export function illustration(img, sheets, signal) {
  const canvas = document.createElement('canvas');
  canvas.className = 'painting';
  canvas.width = 1152;
  canvas.height = 768;
  canvas.hidden = true;
  canvas.setAttribute('role', 'img');
  img.after(canvas);
  const { images, plan, sheetOf, stories, paintScene, pen } = painters(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame, timer, active, version = 0;

  function cancel() {
    version++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    img.hidden = false;
    for (const key of Object.keys(images)) delete images[key];
  }

  async function start() {
    cancel();
    const ticket = version;
    const spec = active && plan[active.id];
    if (!spec || !pen || signal.aborted || document.hidden) return;
    const still = reduced.matches;
    if (still && active.id !== 'hopscotch.n.01') return;
    const [name, duration, label] = spec;
    const sheet = name === 'leap' ? 'hare-poses' : sheetOf[name];
    const names = sheet === 'porch' ? [sheet,'rocking'] : sheet ? [sheet] : [];
    if (names.some(key => !sheets?.[key])) return;
    try {
      const layers = names.map(key => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = sheets[key];
        return image;
      });
      await Promise.all([img, ...layers].map(image => image.decode()));
      if (ticket !== version) return;
      names.forEach((key,i) => { images[key] = layers[i]; });
      images.art = img;
      if (name === 'leap') images.log = img;
      if (name === 'leaky') images.can = img;
      if (name === 'wobbly') images.blocks = img;
      canvas.setAttribute('aria-label', label);
      let begin;
      function tick(now) {
        if (version !== ticket) return;
        begin ??= now;
        const t = still ? 1 : Math.min(1,(now-begin)/duration);
        try {
          paintScene(stories[name], t, 'story');
        } catch {
          cancel();
          return;
        }
        canvas.hidden = false;
        img.hidden = true;
        if (t < 1) frame = requestAnimationFrame(tick);
        else if (!still) {
          begin = undefined;
          timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, 3000);
        }
      }
      frame = requestAnimationFrame(tick);
    } catch {
      // A failed sheet must leave a readable, narrated static card.
      if (ticket === version) cancel();
    }
  }
  function stop() {
    active = null;
    cancel();
  }
  signal.addEventListener('abort', stop, {once: true});
  reduced.addEventListener('change', start, {signal});
  document.addEventListener('visibilitychange', start, {signal});
  document.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); }, {signal});
  return { show(card) { active = card; start(); }, stop };
}
