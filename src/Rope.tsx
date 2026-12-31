/** Twisted cotton cords between matched cards. All geometry is in the board's own pixels. */
export interface Point {
  x: number;
  y: number;
}

/** Dark core, midtone, light and fine yarn highlight: sage, ochre and slate blue. */
const YARN = [
  ['#3c502f', '#768956', '#a8b885', '#e6eac7'],
  ['#783e21', '#be743e', '#e3a669', '#ffe4b8'],
  ['#2d4e59', '#618695', '#91b2bc', '#e5f4ef'],
] as const;
const PITCH = 4.4;

/** A sagging cord from a to b, with one rounded wrap every few pixels along it. */
export function lay(a: Point, b: Point, loose = false) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const sag = Math.min(32, Math.abs(dx) * 0.19, Math.hypot(dx, dy) * 0.14);
  const p1 = { x: a.x + dx * 0.34, y: a.y + dy * 0.12 + sag };
  const p2 = { x: b.x - dx * 0.34, y: b.y - dy * 0.12 + sag };
  const at = (t: number): Point => {
    const u = 1 - t;
    const mix = (k: 'x' | 'y') =>
      u * u * u * a[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * b[k];
    return { x: mix('x'), y: mix('y') };
  };
  // Space the wraps by distance along the cord, not by how far across it is.
  const samples = Array.from({ length: 121 }, (_, i) => at(i / 120));
  const run = [0];
  for (let i = 1; i < samples.length; i++) {
    const [p, q] = [samples[i - 1], samples[i]];
    run.push((run[i - 1] ?? 0) + (p && q ? Math.hypot(q.x - p.x, q.y - p.y) : 0));
  }
  const length = run.at(-1) ?? 0;
  const wraps = Math.max(0, Math.round((length - 5) / PITCH));
  const step = (length - 5) / Math.max(1, wraps);
  let i = 1;
  const twists = Array.from({ length: wraps }, (_, n) => {
    const d = 2.5 + (n + 0.5) * step;
    while (i < run.length - 1 && (run[i] ?? 0) < d) i++;
    const [p = a, q = b] = [samples[i - 1], samples[i]];
    const [from = 0, to = 1] = [run[i - 1], run[i]];
    const share = (d - from) / (to - from || 1);
    const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const n2 = (value: number) => value.toFixed(2);
    return `translate(${n2(p.x + (q.x - p.x) * share)} ${n2(p.y + (q.y - p.y) * share)}) rotate(${n2(angle)}) scale(${n2(step / PITCH)} ${loose ? 0.84 : 1})`;
  });
  return { path: `M${a.x} ${a.y} C${p1.x} ${p1.y},${p2.x} ${p2.y},${b.x} ${b.y}`, twists };
}

export function RopeColors() {
  return (
    <defs>
      <linearGradient id="brass" x2=".4" y2="1">
        <stop offset="0" stopColor="#936439" />
        <stop offset=".28" stopColor="#fff0bf" />
        <stop offset=".58" stopColor="#c49a61" />
        <stop offset=".85" stopColor="#976c3f" />
        <stop offset="1" stopColor="#eed6a4" />
      </linearGradient>
      {YARN.map(([dark, mid, light, glint], i) => (
        <linearGradient key={i} id={'yarn-' + i} x2=".08" y2="1">
          <stop offset="0" stopColor={mid} />
          <stop offset=".15" stopColor={light} />
          <stop offset=".31" stopColor={glint} />
          <stop offset=".56" stopColor={light} />
          <stop offset=".8" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      ))}
    </defs>
  );
}

export function Rope(props: {
  from: Point;
  to: Point;
  color: number;
  weight: number;
  /** The end is still in his hand. */
  loose?: boolean;
  /** Tie from the word's side, because he started there. */
  back?: boolean;
}) {
  const { weight, loose = false, back = false } = props;
  const [from, to] = [props.from, props.to].map((p) => ({ x: p.x / weight, y: p.y / weight })) as [
    Point,
    Point,
  ];
  const color = props.color % YARN.length;
  const [shade, , , glint] = YARN[color] ?? YARN[0];
  const { path, twists } = lay(from, to, loose);
  return (
    <g
      className={'rope' + (loose ? ' loose' : back ? ' tied back' : ' tied')}
      transform={`scale(${weight})`}
    >
      {(loose ? [from] : [from, to]).map(({ x, y }, i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="6.8" fill="url(#brass)" stroke="#946b40" strokeWidth=".7" />
          <circle r="4.3" fill="#523f29" stroke="#ffefbd" strokeWidth=".7" />
        </g>
      ))}
      <path d={path} stroke={shade} strokeWidth={loose ? 5.8 : 6.8} strokeLinecap="round" />
      {twists.map((transform, i) => (
        <g key={i} transform={transform}>
          <path
            fill={`url(#yarn-${color})`}
            d="M-4.2 -3.1 Q-3.5 -4.6 -.5 -3.6 C2 -2 3.7 .6 4.2 3.1 Q3.5 4.6 .5 3.6 C-2 2 -3.7 -.6 -4.2 -3.1Z"
          />
          <path
            stroke={glint}
            strokeWidth=".5"
            strokeLinecap="round"
            opacity=".65"
            d="M-3.2 -3.2Q-.3 -1.8 1.8 2.4 M-2 -3.4Q.8 -1.7 2.4 1.9"
          />
        </g>
      ))}
    </g>
  );
}
