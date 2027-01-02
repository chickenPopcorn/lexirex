import { useEffect, useRef } from 'react';
import { painters } from 'virtual:painters';
import { currentLink } from './links';
import { calm } from './turn';
import type { Card } from './words';

const PAUSE = 3000;
/** A pose is painted this much smaller than the canvas, so that it has room to travel. */
const POSE = 414 / 512;

/** Play a card's reviewed animation over its still picture. Any problem leaves the still picture. */
function animate(
  { id, motion }: Card,
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  sheets: Record<string, string>,
): () => void {
  const { images, plan, sheetOf, stories, paintScene, pen } = painters(
    canvas,
    motion && { [id]: motion },
  );
  // The still picture of four poses is one of them. Show it at the size it has when it moves.
  const [, , , from = '', action = ''] = plan[id] ?? [];
  const posed = from !== '' && !['film', 'loop'].includes(action);
  img.style.height = posed ? `calc(var(--high) * ${POSE})` : '';
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let run = 0;

  const rest = () => {
    run++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    img.style.visibility = '';
  };
  async function start() {
    rest();
    const mine = run;
    const spec = plan[id];
    const still = calm();
    // Hopscotch needs its landing pose to make sense, even without motion.
    if (!spec || !pen || document.hidden || (still && id !== 'hopscotch.n.01')) return;
    const [name, duration, label] = spec;
    const story = stories[name];
    const sheet = name === 'leap' ? 'hare-poses' : sheetOf[name];
    const names = sheet === 'porch' ? [sheet, 'rocking'] : sheet ? [sheet] : [];
    if (!story || names.some((key) => !sheets[key])) return;
    try {
      const links = await Promise.all(names.map((key) => currentLink(sheets[key] ?? '')));
      if (mine !== run) return;
      const layers = links.map((link) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = link;
        return image;
      });
      await Promise.all([img, ...layers].map((image) => image.decode()));
      if (mine !== run) return;
      names.forEach((key, i) => {
        const layer = layers[i];
        if (layer) images[key] = layer;
      });
      images.art = img;
      if (name === 'leap') images.log = img;
      if (name === 'leaky') images.can = img;
      if (name === 'wobbly') images.blocks = img;
      canvas.setAttribute('aria-label', label);
      let begin = 0;
      const tick = (now: number) => {
        if (mine !== run) return;
        begin ||= now;
        const time = still ? 1 : Math.min(1, (now - begin) / duration);
        try {
          paintScene(story, time, 'story');
        } catch {
          rest();
          return;
        }
        canvas.hidden = false;
        img.style.visibility = 'hidden';
        if (time < 1) frame = requestAnimationFrame(tick);
        else if (!still) {
          begin = 0;
          timer = setTimeout(() => (frame = requestAnimationFrame(tick)), PAUSE);
        }
      };
      frame = requestAnimationFrame(tick);
    } catch {
      if (mine !== run) return;
      rest();
      // The still picture may have failed with an old link. It loads once it has the new one.
      img.addEventListener('load', again, { once: true });
    }
  }
  const again = () => void start();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  reduced.addEventListener('change', again);
  document.addEventListener('visibilitychange', again);
  void start();
  return () => {
    rest();
    img.removeEventListener('load', again);
    reduced.removeEventListener('change', again);
    document.removeEventListener('visibilitychange', again);
  };
}

export function Painting({ card, sheets }: { card: Card; sheets: Record<string, string> }) {
  const img = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!img.current || !canvas.current) return;
    return animate(card, img.current, canvas.current, sheets);
  }, [card, sheets]);
  return (
    <span className="painting">
      <img ref={img} src={card.src} alt={card.alt} draggable={false} />
      <canvas ref={canvas} width={1152} height={768} role="img" hidden />
    </span>
  );
}
