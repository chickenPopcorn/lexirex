/** Someone who comes onto the table for a card: Rex from the left, the stack of words to learn from the right. */

/** Lie exactly over the card's resting place, above the book, so a turning page cannot cut a visitor off. */
function layer(card: HTMLElement, name: string): HTMLElement {
  const pose = card.style.transform;
  card.style.transform = '';
  const { left, top, width, height } = card.getBoundingClientRect();
  card.style.transform = pose;
  const node = document.createElement('div');
  node.className = name;
  node.inert = true;
  node.setAttribute('aria-hidden', 'true');
  Object.assign(node.style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
  });
  document.body.append(node);
  return node;
}

/** A still copy of the card, to throw about while the real one waits for its next word. */
export function copyOf(card: HTMLElement): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement;
  // A copied canvas is blank, so carry the painted frame across.
  const painted = card.querySelector('canvas');
  if (painted && !painted.hidden)
    copy.querySelector('canvas')?.getContext('2d')?.drawImage(painted, 0, 0);
  copy.classList.add('outgoing');
  copy.style.transform = '';
  return copy;
}

export abstract class Visitor {
  private peek: HTMLElement | null = null;

  /** `name` is the class while peeking, and `away` is the way out: -1 for left and 1 for right. */
  constructor(
    private readonly name: string,
    private readonly away: -1 | 1,
  ) {}

  /** Draw the visitor in a new layer over the card. */
  protected abstract furnish(node: HTMLElement, card: HTMLElement): void;

  private arrive(card: HTMLElement): HTMLElement {
    const node = layer(card, this.name);
    this.furnish(node, card);
    return node;
  }

  /** Come closer as the card does. Zero sends the visitor away. */
  pull(card: HTMLElement, share: number) {
    if (share <= 0) return this.close();
    this.peek ??= this.arrive(card);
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
          { opacity: 0, transform: `translate(${18 * this.away}%, 5%)` },
        ],
        { duration: 185, easing: 'ease-out', fill: 'forwards' },
      )
      .finished.catch(() => {})
      .finally(() => node.remove());
  }

  close() {
    this.peek?.remove();
    this.peek = null;
  }

  /** Start the full motion from the pose under the hand, and take the card off the page. */
  protected seize(card: HTMLElement, name: string): { node: HTMLElement; copy: HTMLElement } {
    const node = this.peek ?? this.arrive(card);
    node.className = name + (this.peek ? ' from-drag' : '');
    this.peek = null;
    node.style.setProperty('--start', card.style.transform || 'translateX(0px) rotate(0deg)');
    return { node, copy: copyOf(card) };
  }

  /** Play to the end and tidy up. Resolves at the moment the next page may start to turn. */
  protected async play(card: HTMLElement, node: HTMLElement, handover: number): Promise<void> {
    card.style.visibility = 'hidden';
    void Promise.allSettled(
      node.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ).then(() => node.remove());
    await new Promise((done) => setTimeout(done, handover));
  }
}
