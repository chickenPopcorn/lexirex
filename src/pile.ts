/** A card joins the stack of words to learn. The pointer brings the stack in, and the release drops the card on it. */
import './pile.css';
import { Visitor } from './visitor';

/** When the next page may start to turn, as the stack is carried off. */
const HANDOVER = 940;
const PHONE = 900;
/** How crooked each sheet lies until the stack is tapped straight, in degrees. */
const MESS = [-2.6, 1.9, -1.2, 2.8, -1.7, 1.1, -2.2, 1.5];

export interface Stack {
  /** Words already waiting. The stack grows with them. */
  size: number;
  /** The picture on top, from the last word that joined. */
  top?: string | undefined;
}

export const sheets = (size: number) => Math.min(MESS.length, size ? 2 + Math.ceil(size / 4) : 1);

export class Pile extends Visitor {
  stack: Stack = { size: 0 };

  constructor() {
    super('pile-peek', 1);
  }

  protected furnish(node: HTMLElement, card: HTMLElement) {
    const rest = node.getBoundingClientRect();
    const book = card.closest('.sheet')?.getBoundingClientRect() ?? rest;
    const phone = innerWidth <= PHONE;
    const scale = phone ? 0.62 : 0.68;
    // The middle of the facing page, or the words under the picture on a phone.
    const x = phone ? innerWidth * 0.58 : book.left + book.width * 0.745;
    const y = rest.top + rest.height * (phone ? 1.3 : 0.52);
    const count = sheets(this.stack.size);
    const place: Record<string, string> = {
      '--x': x - rest.left - rest.width / 2 + 'px',
      '--y': y - rest.top - rest.height / 2 + 'px',
      '--scale': String(scale),
      '--out': innerWidth - x + rest.width * scale * 0.62 + 'px',
      '--count': String(count),
    };
    for (const [name, value] of Object.entries(place)) node.style.setProperty(name, value);

    const heap = document.createElement('div');
    heap.className = 'heap';
    for (let i = 0; i < count; i++) {
      const sheet = document.createElement('i');
      sheet.className = 'paper';
      sheet.style.setProperty('--i', String(i));
      sheet.style.setProperty('--mess', MESS[i] + 'deg');
      if (i === count - 1 && this.stack.top) {
        const picture = new Image();
        picture.src = this.stack.top;
        sheet.append(picture);
      }
      heap.append(sheet);
    }
    const carry = document.createElement('div');
    carry.className = 'carry';
    carry.append(heap);
    node.append(carry);
  }

  /** Lift the card, drop it on the stack, tap the stack straight and carry it off. */
  async take(card: HTMLElement): Promise<void> {
    const { node, copy } = this.seize(card, 'pile-in');
    const falling = document.createElement('div');
    falling.className = 'falling';
    falling.append(copy);
    node.querySelector('.carry')?.append(falling);
    node.insertAdjacentHTML('beforeend', '<span class="plop">Plop!</span>');
    await this.play(card, node, HANDOVER);
  }
}
