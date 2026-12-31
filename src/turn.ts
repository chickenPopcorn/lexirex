/** The page turn. A real leaf: its front is the page being left, its back is the page arriving. */
import { flushSync } from 'react-dom';

const LENGTH = 640;
let until = 0;
let leaf: HTMLElement | null = null;
let keyboard = false;
addEventListener('keydown', () => (keyboard = true), true);
addEventListener('pointerdown', () => (keyboard = false), true);

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** False while a page is still turning, so a second tap cannot land on the next page. */
export const settled = () => performance.now() > until;
export const usingKeyboard = () => keyboard;

type Side = 'left' | 'right';

function copy(sheet: HTMLElement, side: Side): HTMLElement {
  const { left, top, width, height } = sheet.getBoundingClientRect();
  const out = sheet.cloneNode(true) as HTMLElement;
  // A copied canvas is blank, so carry the painted frame across.
  const painted = sheet.querySelectorAll('canvas');
  out.querySelectorAll('canvas').forEach((canvas, i) => {
    const from = painted[i];
    if (from && !from.hidden) canvas.getContext('2d')?.drawImage(from, 0, 0);
  });
  // The cords still need their yarn colors.
  out.querySelectorAll('[id]:not(defs *)').forEach((node) => node.removeAttribute('id'));
  Object.assign(out.style, {
    position: 'absolute',
    margin: '0',
    maxHeight: 'none',
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
    // Only the page turns. The cover and the page block stay on the table.
    clipPath: `inset(-1% ${side === 'left' ? '50% 0 0' : '0 0 50%'})`,
  });
  return out;
}

const sheet = () => document.querySelector<HTMLElement>('#root .sheet');

/** Run an update as a page turn. On phones and with reduced motion the page simply changes. */
export function turnPage(update: () => void, back = false) {
  leaf?.remove();
  leaf = null;
  const old = sheet();
  if (!old || innerWidth <= 900 || calm()) {
    until = performance.now() + 250;
    flushSync(update);
    arrive();
    return;
  }
  until = performance.now() + LENGTH * 0.6;
  const [resting, moving]: [Side, Side] = back ? ['right', 'left'] : ['left', 'right'];
  const { left, width } = old.getBoundingClientRect();
  const spine = left + width / 2 + 'px';
  const flip = document.createElement('div');
  flip.className = 'flip';
  flip.inert = true;
  flip.setAttribute('aria-hidden', 'true');
  flip.style.perspectiveOrigin = spine + ' 40%';
  const page = document.createElement('div');
  page.className = 'leaf';
  page.style.transformOrigin = spine + ' 50%';
  const front = copy(old, moving);
  flip.append(copy(old, resting), page);
  page.append(front);

  flushSync(update);
  arrive();
  const now = sheet();
  if (!now) return;
  const verso = copy(now, resting);
  verso.style.transform = 'rotateY(180deg)';
  page.append(verso);
  document.body.append(flip);
  leaf = flip;
  page
    .animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${back ? '' : '-'}180deg)` }], {
      duration: LENGTH,
      easing: 'cubic-bezier(.42,.05,.25,1)',
      fill: 'forwards',
    })
    .finished.catch(() => {})
    .finally(() => flip.remove());
}

/** Start a new page at its heading, for keyboards and screen readers. */
function arrive() {
  scrollTo(0, 0);
  if (!keyboard) return;
  const heading = document.querySelector<HTMLElement>('#root .sheet :is(h1,h2)');
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
