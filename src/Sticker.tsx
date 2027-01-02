/** A word's painting, cut out of its paper like a sticker. */
import { useLayoutEffect, useRef, useState } from 'react';
import { outline, type Point } from './cut';
import { currentLink } from './links';
import type { Card } from './words';

/** The canvas leaves room around the picture for the white rim and the shadow. style.css knows both sizes. */
const SIZE = 360;
const PICTURE = 264;
const RIM = 8;
const SHRINK = 2;
/** Contact, thickness and a soft cast shadow: offset, blur and color. */
const SHADOWS = [
  [0, 2, 2, '#6a5738a6'],
  [0, 7, 9, '#59472440'],
  [4, 15, 26, '#5947243d'],
] as const;

interface Cut {
  img: HTMLImageElement;
  path: Path2D;
}
const cuts = new Map<string, Cut>();
const MOST = 300;
/** A new link to the same picture changes only the part after the question mark. */
const file = (link: string) => (link.startsWith('data:') ? link : (link.split('?')[0] ?? ''));

/** The cut as a path on the large canvas. A pixel's color belongs to its middle. */
export function trail(pieces: Point[][]): Path2D {
  const path = new Path2D();
  const at = (v: number) => (v + 0.5) * SHRINK;
  for (const piece of pieces) {
    piece.forEach(([x, y], i) => (i ? path.lineTo(at(x), at(y)) : path.moveTo(at(x), at(y))));
    path.closePath();
  }
  return path;
}

/** One picture at a time, so that taps still answer while a page of stickers is cut. */
let line: Promise<unknown> = Promise.resolve();
function cut(src: string): Promise<Cut> {
  const job = line.then(async () => {
    const ready = cuts.get(file(src));
    if (ready) return ready;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = await currentLink(src);
    await img.decode();
    // The line is found on a small copy, which is four times faster and just as smooth.
    const small = SIZE / SHRINK;
    const desk = Object.assign(document.createElement('canvas'), { width: small, height: small });
    const pen = desk.getContext('2d', { willReadFrequently: true });
    if (!pen) throw Error('No canvas');
    pen.scale(1 / SHRINK, 1 / SHRINK);
    place(pen, img);
    const pieces = outline(pen.getImageData(0, 0, small, small), RIM / SHRINK);
    if (!pieces.length) throw Error('Nothing to cut');
    const path = trail(pieces);
    const made = { img, path };
    cuts.set(file(src), made);
    if (cuts.size > MOST) for (const [oldest] of cuts) if (cuts.size > MOST) cuts.delete(oldest);
    return made;
  });
  line = job.then(
    () => new Promise((next) => setTimeout(next)),
    () => {},
  );
  return job;
}

/** The whole picture, in the middle of the square. */
function place(pen: CanvasRenderingContext2D, img: HTMLImageElement) {
  const scale = PICTURE / Math.max(img.naturalWidth, img.naturalHeight);
  const [width, height] = [img.naturalWidth * scale, img.naturalHeight * scale];
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(img, (SIZE - width) / 2, (SIZE - height) / 2, width, height);
}

/** Draw the sticker, or the empty place in the album that waits for it. */
export function stick(pen: CanvasRenderingContext2D, { img, path }: Cut, waiting: boolean) {
  pen.clearRect(0, 0, SIZE, SIZE);
  pen.save();
  if (waiting) {
    pen.globalAlpha = 0.34;
  } else {
    pen.fillStyle = '#fffefa';
    for (const [x, y, blur, color] of SHADOWS) {
      Object.assign(pen, {
        shadowOffsetX: x,
        shadowOffsetY: y,
        shadowBlur: blur,
        shadowColor: color,
      });
      pen.fill(path);
    }
    pen.shadowColor = 'transparent';
    pen.globalCompositeOperation = 'multiply';
  }
  pen.clip(path);
  place(pen, img);
  pen.restore();
  if (!waiting) return;
  pen.save();
  pen.strokeStyle = '#857e62';
  pen.lineWidth = 2.2;
  pen.lineCap = 'round';
  pen.setLineDash([9, 8]);
  pen.stroke(path);
  pen.restore();
}

/** Every sticker sits a little differently, and the same way each time. */
const turn = (id: string) =>
  ([...id].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) % 51) / 10 - 2.5;

export function Sticker({ card, waiting = false }: { card: Card; waiting?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const { id, src } = card;
  useLayoutEffect(() => {
    const node = canvas.current;
    const pen = node?.getContext('2d');
    if (!node || !pen) return;
    const draw = (made: Cut) => {
      stick(pen, made, waiting);
      node.dataset.cut = '';
    };
    // A sticker that was cut before is there at once, also on the back of a turning page.
    const ready = cuts.get(file(src));
    if (ready) return draw(ready);
    let here = true;
    cut(src).then(
      (made) => here && draw(made),
      () => here && setFailed(true),
    );
    return () => {
      here = false;
    };
  }, [src, waiting]);
  // The uncut painting stays useful without a cut, and it asks again when its link was old.
  if (failed) return <img className="sticker" src={src} alt="" draggable={false} />;
  return (
    <canvas
      ref={canvas}
      className={'sticker' + (waiting ? ' waiting' : '')}
      style={{ rotate: turn(id).toFixed(1) + 'deg' }}
      width={SIZE}
      height={SIZE}
      aria-hidden="true"
    />
  );
}
