/** Rex eats a card. The pointer opens his jaw, and the release bites from that same pose. */
import './bite.css';

/** How long the whole bite takes, and when the next page may start to turn under his last mouthful. */
const HANDOVER = 1010;
const HEAD = `<div class="rex-head"><div class="jaw"></div><span class="mouthful"></span><div class="snout"></div></div>`;

/** The torn edge of the card, in hundredths of its short side. The card and its bare fibers share it. */
export function biteEdge(width: number, height: number) {
  const unit = Math.min(width, height) / 100;
  const at = (x: number, y: number) =>
    (x * unit).toFixed(2) + ' ' + (height / 2 + y * unit).toFixed(2);
  const tear = [
    `L${at(2.2, 10.3)} ${at(3.1, 10.7)} ${at(4.6, 13.2)}`,
    `Q${at(5.5, 14.2)} ${at(5.8, 13.1)} L${at(6.7, 9.4)}`,
    `Q${at(9.2, 9.2)} ${at(10.5, 6.8)} L${at(13.9, 8.1)}`,
    `Q${at(15.5, 8.7)} ${at(15, 7.7)} L${at(13.4, 4.2)}`,
    `Q${at(16.8, 3.5)} ${at(16.8, 1.1)} L${at(17.8, 0.4)} ${at(17, -0.7)}`,
    `L${at(17, -3.3)} ${at(16.1, -4.1)} ${at(21.5, -10.6)}`,
    `Q${at(22.7, -12.6)} ${at(20.5, -11.8)} L${at(13.2, -9)}`,
    `Q${at(11.6, -11.1)} ${at(9.3, -11.5)} L${at(9.6, -15.8)}`,
    `Q${at(9.6, -17.5)} ${at(8.5, -16.1)} L${at(5, -12.7)}`,
    `L${at(2.8, -13.3)} ${at(2, -12.7)} ${at(0, -14)}`,
  ].join(' ');
  const lip = at(0, 11.5);
  return {
    paper: `path("M0 0 H${width} V${height} H0 L${lip} ${tear} Z")`,
    fibers: `M${lip} ${tear}`,
  };
}

/** An uneven piece of torn paper with a small ochre fold on its underside. */
function fragment(index: number): HTMLElement {
  const shapes = [
    ['M1 6L6 1 10 2 19 0 15 6 16 8 6 12Z', 'M6 1L10 2 19 0 8 4Z'],
    ['M1 4L8 2 10 4 19 2 16 9 12 8 7 11Z', 'M12 8L19 2 16 9Z'],
    ['M1 5L7 2 11 4 19 8 13 8 11 11 6 10Z', 'M6 10L13 8 11 11Z'],
  ];
  const [outline, fold] = shapes[index % shapes.length] ?? [];
  const bit = document.createElement('span');
  bit.className = 'paper-bit';
  bit.innerHTML = `<svg viewBox="0 0 20 13"><path d="${outline}" fill="var(--paper)" stroke="#c8ab7e" stroke-width=".36" stroke-linejoin="round"/><path d="${fold}" fill="#e2cba2"/></svg>`;
  return bit;
}

/** Throw across, throw down, size, spin and the time after contact, for each loose scrap. */
const SCRAPS = [
  [5, -24, 6, -129, 12],
  [19, -17, 9, 156, 0],
  [28, -6, 5, -232, 31],
  [15, 2, 6, 83, 17],
  [24, 16, 7, -167, 4],
  [9, 22, 8, 195, 10],
  [-6, 20, 4, -83, 48],
  [9, -14, 3, 93, 35],
  [28, -18, 3, -110, 8],
  [33, 7, 3, 258, 52],
  [15, 14, 3, -254, 69],
] as const;

/** Lie exactly over the card's resting place, above the book, so a turning page cannot cut Rex off. */
function layer(card: HTMLElement): HTMLElement {
  const pose = card.style.transform;
  card.style.transform = '';
  const { left, top, width, height } = card.getBoundingClientRect();
  card.style.transform = pose;
  const node = document.createElement('div');
  node.className = 'rex-peek';
  node.inert = true;
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = HEAD;
  Object.assign(node.style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
  });
  document.body.append(node);
  return node;
}

export class Rex {
  private peek: HTMLElement | null = null;

  /** Bring his head in as the card comes closer. Zero sends him away. */
  pull(card: HTMLElement, share: number) {
    if (share <= 0) {
      this.peek?.remove();
      this.peek = null;
      return;
    }
    this.peek ??= layer(card);
    this.peek.style.setProperty('--pull', String(Math.min(1, share)));
  }

  /** The card was let go too early. */
  leave() {
    const node = this.peek;
    this.peek = null;
    node
      ?.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translate(-18%, 5%)' },
        ],
        { duration: 185, easing: 'ease-out', fill: 'forwards' },
      )
      .finished.catch(() => {})
      .finally(() => node.remove());
  }

  /** Bite, chew and swallow. Resolves when the card is gone and the page may turn. */
  async eat(card: HTMLElement): Promise<void> {
    const start = card.style.transform || 'translateX(0px) rotate(0deg)';
    const node = this.peek ?? layer(card);
    node.className = 'bite' + (this.peek ? ' from-drag' : '');
    this.peek = null;

    const copy = card.cloneNode(true) as HTMLElement;
    // A copied canvas is blank, so carry the painted frame across.
    const painted = card.querySelector('canvas');
    if (painted && !painted.hidden)
      copy.querySelector('canvas')?.getContext('2d')?.drawImage(painted, 0, 0);
    copy.classList.add('outgoing');
    copy.style.transform = '';
    const edge = biteEdge(card.offsetWidth, card.offsetHeight);
    node.style.setProperty('--start', start);
    node.style.setProperty('--edge', edge.paper);
    // The warm core of the paper shows only where the teeth cut through it.
    copy.insertAdjacentHTML(
      'beforeend',
      `<svg class="fibers"><path d="${edge.fibers}" fill="none" stroke="#c6a777" stroke-width="1.7"/></svg>`,
    );
    const page = document.createElement('div');
    page.className = 'bitten';
    page.append(copy);
    node.prepend(page);
    node.insertAdjacentHTML('beforeend', '<span class="chomp">Chomp!</span>');

    // Three slivers stay pinched under the tooth and fan apart as he pulls back.
    const mouth = node.querySelector('.mouthful');
    [-46, 9, 71].forEach((angle, i) => {
      const slip = fragment(i);
      slip.style.setProperty('--angle', angle + 'deg');
      mouth?.append(slip);
    });
    SCRAPS.forEach(([x, y, size, spin, delay], i) => {
      const piece = fragment(i);
      piece.style.cssText = `--x:${x}cqmin;--y:${y}cqmin;--size:${size}cqmin;--spin:${spin}deg;animation-delay:${305 + delay}ms;animation-duration:${500 + ((i * 41) % 154)}ms`;
      node.append(piece);
    });

    card.style.visibility = 'hidden';
    void Promise.allSettled(
      node.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ).then(() => node.remove());
    await new Promise((done) => setTimeout(done, HANDOVER));
  }

  close() {
    this.pull(document.body, 0);
  }
}
