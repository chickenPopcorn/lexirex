/** Find the line along which to cut a painting out of its white paper. Nothing here needs a browser. */

export type Point = readonly [x: number, y: number];

/** Paper is at least this bright in every channel. */
const PAPER = 238;

/** Roughly how far every pixel is from a marked one. The two steps keep the error under 5%. */
function distance(marked: (i: number) => boolean, size: number): Float32Array {
  const out = Float32Array.from({ length: size * size }, (_, i) => (marked(i) ? 0 : size * 2));
  const [side, corner] = [0.955, 1.369];
  const pass = (step: 1 | -1) => {
    for (let n = 0; n < out.length; n++) {
      const i = step > 0 ? n : out.length - 1 - n;
      const x = i % size;
      const before = step > 0 ? x > 0 : x < size - 1;
      const after = step > 0 ? x < size - 1 : x > 0;
      const row = i - step * size;
      out[i] = Math.min(
        out[i] ?? 0,
        before ? (out[i - step] ?? Infinity) + side : Infinity,
        (out[row] ?? Infinity) + side,
        before ? (out[row - step] ?? Infinity) + corner : Infinity,
        after ? (out[row + step] ?? Infinity) + corner : Infinity,
      );
    }
  };
  pass(1);
  pass(-1);
  return out;
}

/** Every connected group of marked pixels. */
function groups(marked: Uint8Array, size: number): number[][] {
  const left = marked.slice();
  const out: number[][] = [];
  for (let first = left.indexOf(1); first >= 0; first = left.indexOf(1, first)) {
    const group = [first];
    left[first] = 0;
    for (const i of group) {
      const x = i % size;
      for (const j of [x ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size])
        if (left[j]) {
          left[j] = 0;
          group.push(j);
        }
    }
    out.push(group);
  }
  return out;
}

/** Walk around every region where the field is above zero. */
function trace(field: Float32Array, size: number): Point[][] {
  const at = (i: number) => field[i] ?? -1;
  // Each place where the line crosses the grid has one name, so pieces from two cells join there.
  const steps = new Map<number, { to: number; point: Point }>();
  for (let i = 0; i < size * (size - 1); i++) {
    if (i % size === size - 1) continue;
    const corners = [i, i + 1, i + size + 1, i + size] as const;
    const inside = corners.map((corner) => at(corner) > 0);
    if (inside.every(Boolean) || !inside.some(Boolean)) continue;
    const name = (side: number) => [i * 2, (i + 1) * 2 + 1, (i + size) * 2, i * 2 + 1][side] ?? 0;
    // Keep the piece on the right. The line enters a cell on one side and leaves it on another.
    const enter = [0, 1, 2, 3].filter((side) => !inside[side] && inside[(side + 1) % 4]);
    const leave = [0, 1, 2, 3].filter((side) => inside[side] && !inside[(side + 1) % 4]);
    enter.forEach((side, n) => {
      const [a, b] = [corners[side] ?? 0, corners[(side + 1) % 4] ?? 0];
      const part = at(a) / (at(a) - at(b));
      const point: Point = [
        (a % size) + ((b % size) - (a % size)) * part,
        Math.floor(a / size) + (Math.floor(b / size) - Math.floor(a / size)) * part,
      ];
      steps.set(name(side), { to: name(leave[n] ?? 0), point });
    });
  }
  const loops: Point[][] = [];
  for (const [start] of steps) {
    const loop: Point[] = [];
    for (let step = steps.get(start), name = start; step; step = steps.get(name)) {
      steps.delete(name);
      loop.push(step.point);
      name = step.to;
    }
    loops.push(loop);
  }
  return loops;
}

/** Scissors cannot follow single pixels. */
const smooth = (loop: Point[], reach: number): Point[] =>
  loop.map((_, i) => {
    const near = Array.from({ length: reach * 2 + 1 }, (__, k) =>
      loop.at((i + k - reach) % loop.length),
    );
    const mean = (axis: 0 | 1) => near.reduce((sum, p) => sum + (p?.[axis] ?? 0), 0) / near.length;
    return [mean(0), mean(1)];
  });

/** The surface inside a loop. */
const area = (loop: Point[]) =>
  Math.abs(
    loop.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = loop[(i + 1) % loop.length] ?? [0, 0];
      return sum + (x * nextY - nextX * y) / 2;
    }, 0),
  );

/**
 * The outlines of a sticker for a painting on a square of white paper, in pixels of that square.
 * `border` is the white rim around the paint. Parts that lie close together become one piece.
 * An empty list means there is no paint.
 */
export function outline(
  { data, width: size }: Pick<ImageData, 'data' | 'width'>,
  border: number,
): Point[][] {
  const ink = Uint8Array.from({ length: size * size }, (_, i) => {
    const [r = 255, g = 255, b = 255, a = 0] = data.subarray(i * 4, i * 4 + 4);
    return a > 127 && Math.min(r, g, b) < PAPER ? 1 : 0;
  });
  // Single dots are the grain of the paper, not paint.
  for (const group of groups(ink, size))
    if (group.length < size / 25) for (const i of group) ink[i] = 0;
  if (!ink.includes(1)) return [];

  // Grow the paint, then shrink it again. That closes narrow gaps and leaves one calm shape.
  const gap = border * 2;
  const out = distance((i) => ink[i] === 1, size);
  const back = distance((i) => (out[i] ?? 0) >= gap, size);
  const paper = Uint8Array.from(back, (far, i) => (far > gap || ink[i] ? 0 : 1));
  // A hole inside a picture stays paper.
  const edge = (i: number) => i < size || i >= size * (size - 1) || i % size === 0;
  for (const group of groups(paper, size))
    if (!group.some(edge)) for (const i of group) paper[i] = 0;

  const rim = distance((i) => !paper[i], size);
  const framed = (i: number) => edge(i) || i % size === size - 1;
  return trace(
    rim.map((far, i) => (framed(i) ? -1 : border - far)),
    size,
  )
    .filter((loop) => area(loop) > border * border * 4)
    .map((loop) => smooth(loop, 4));
}
