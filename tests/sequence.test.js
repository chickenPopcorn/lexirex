import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { runInNewContext } from 'node:vm';

const root = new URL('../learn/k100/', import.meta.url);
const source = readFileSync(new URL('sequence.js', root), 'utf8');
const original = JSON.parse(readFileSync(new URL('plan.json', root), 'utf8'));

function sample(entry, time = 0) {
  const [name, , , sheet] = entry;
  const draws = [];
  const stories = {};
  runInNewContext(source, {
    plan: { card: entry },
    stories,
    sheetOf: {},
    images: { [sheet]: { naturalWidth: 1254 } },
    indexAt: (t, cuts) => cuts.filter((c) => t >= c).length,
    windowed: () => 0,
    pen: { save() {}, restore() {} },
    region: (_, box, x, y, w, h) => draws.push({ box: Array.from(box), x, y, w, h }),
  });
  stories[name](time);
  return draws;
}

test('reused actions draw only their own pose in a newly generated sheet', () => {
  const boxes = [0, 1, 2, 3].map((i) => [i * 314, 628, 312, 312]);
  for (const id of ['jet.n.01', 'chick.n.01', 'kangaroo.n.01']) {
    const [name, duration, alt, , action] = original[id];
    // A batch named k2 can reuse the original renderer name with new coordinates.
    const fresh = sample([name, duration, alt, 'k2-sheet-001', action, boxes]);
    assert.deepEqual(
      fresh.map((d) => d.box),
      [boxes[0]],
      id,
    );
    if (action === 'hop') assert.equal(fresh[0].x, 177);
  }
});

test('a film shows every drawing once, in reading order, and a loop three times', () => {
  const at = (action, time) =>
    sample(['film', 2400, 'A dancer', 'film-dancer', action, [[8, 46, 336, 336]]], time);
  const drawing = ([{ box }]) => (box[1] / 336) * 8 + box[0] / 336;
  const middle = (n, turns = 1) => (n + 0.5) / (46 * turns);
  const order = Array.from({ length: 46 }, (_, n) => n);
  assert.deepEqual(
    order.map((n) => drawing(at('film', middle(n)))),
    order,
  );
  assert.equal(drawing(at('film', 1)), 45);
  for (const n of [0, 45, 46, 91, 92, 137]) assert.equal(drawing(at('loop', middle(n, 3))), n % 46);
  assert.equal(drawing(at('loop', 1)), 45);
  // Each drawing fills the canvas from top to bottom, as its still picture does.
  const [draw] = at('film', 0.5);
  assert.deepEqual([draw.x, draw.y, draw.w, draw.h].map(Math.round), [128, 0, 512, 512]);
});

test('the original paintings retain the runway, seed and planted toe offsets', () => {
  assert.deepEqual(sample(original['jet.n.01'])[0].box, [330, 227, 289, 33]);
  assert.deepEqual(sample(original['chick.n.01'])[0].box, [864, 267, 15, 9]);
  assert.equal(sample(original['kangaroo.n.01'])[0].x, 87);
});

test('measured rows fit inside the animation canvas even when taller than a grid cell', () => {
  for (const [top, height] of [
    [0, 360],
    [0, 376],
    [570, 380],
    [880, 374],
  ]) {
    const boxes = [0, 1, 2, 3].map((i) => [i * 314, top, 312, height]);
    const draw = sample(['test', 1800, 'Tall crop', 'new-sheet-001', 'turn', boxes])[0];
    assert.ok(draw.y >= 30 && draw.y + draw.h <= 497.001);
    assert.ok(Math.abs(draw.w / draw.h - 312 / height) < 1e-8);
  }
});

test('source offsets align the same landmark without changing the crop', () => {
  const boxes = [0, 1, 2, 3].map((i) => [314 * i, 0, 314, 320]);
  const row = ['fixed', 2150, 'Envelope', 'new-sheet-001', 'turn', boxes];
  const shifts = [-22, -9, 8, 20];
  for (const [i, time] of [0, 0.3, 0.55, 1].entries()) {
    const normal = sample(row, time)[0];
    const aligned = sample([...row, shifts], time)[0];
    assert.deepEqual(aligned.box, boxes[i]);
    assert.equal(aligned.y, normal.y);
    assert.ok(Math.abs(aligned.x - normal.x - (shifts[i] * normal.w) / boxes[i][2]) < 1e-8);
  }
});

test('a timing override preserves cell registration through cuts and skips', () => {
  const boxes = [0, 1, 2, 3].map((i) => [i * 314, 0, 314, 314]);
  const base = ['test', 1900, 'Raise an arm', 'test-sheet-001', 'turn', boxes, [0, 4, 7, 0]];
  const edited = [
    ...base,
    [
      [0, 2, 1, 3],
      [0.22, 0.44, 0.67],
    ],
  ];
  assert.deepEqual(sample(edited, 0.33)[0], sample(base, 0.5)[0]);
  assert.deepEqual(sample(edited, 0.6)[0], sample(base, 0.3)[0]);
  assert.deepEqual(sample(edited, 1)[0], sample(base, 1)[0]);
  const shorter = [
    ...base,
    [
      [0, 1, 2],
      [0.2, 0.4],
    ],
  ];
  assert.deepEqual(sample(shorter, 1)[0], sample(base, 0.5)[0]);
  for (const invalid of [
    [[0, 4], [0.2]],
    [[0, 1], []],
    [
      [0, 1, 2],
      [0.4, 0.2],
    ],
    [[1, 0], [1]],
  ]) {
    assert.throws(() => sample([...base, invalid]), /Invalid pose timing/);
  }
});

test('the feather makes contact before the first giggle, brushes twice and falls away', () => {
  const name = 'bear-feather',
    sheet = 'k67-sheet-004';
  const boxes = [
    [0, 940, 312, 314],
    [312, 940, 316, 314],
    [628, 940, 312, 314],
    [940, 940, 314, 314],
  ];
  const stories = {},
    positions = [],
    poses = [];
  const noop = () => {};
  const pen = {
    save: noop,
    restore: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    translate: (x, y) => positions.push([x, y]),
  };
  runInNewContext(source, {
    plan: { bear: [name, 2800, 'Bear', sheet, 'tickle', boxes] },
    stories,
    sheetOf: {},
    images: { [sheet]: { naturalWidth: 1254 } },
    indexAt: (t, cuts) => cuts.filter((c) => t >= c).length,
    windowed: (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))),
    region: (_, box) => {
      if (boxes.includes(box)) poses.push(boxes.indexOf(box));
    },
    pen,
  });
  const tip = (t) => {
    stories[name](t);
    return positions.at(-1);
  };
  assert.ok(tip(0)[1] < 50);
  assert.ok(tip(0.32)[1] >= 104);
  assert.ok(tip(0.4)[1] >= 104);
  assert.ok(tip(0.49)[1] < 95);
  assert.ok(tip(0.6)[1] >= 104);
  assert.ok(tip(1)[1] > 195);
  assert.deepEqual(poses, [0, 1, 2, 1, 2, 3]);
});

test('the bridge, tied shoe and freezer stay registered throughout their actions', () => {
  const run = (name, sheet, action) => {
    const stories = {};
    const draws = [];
    const noop = () => {};
    const pen = {
      save: noop,
      restore: noop,
      scale: noop,
      translate: noop,
      beginPath: noop,
      fillRect: noop,
      ellipse: noop,
      fill: noop,
      clip: noop,
      createRadialGradient: () => ({ addColorStop: noop }),
    };
    runInNewContext(source, {
      plan: { card: [name, 2400, name, sheet, action, []] },
      stories,
      sheetOf: {},
      images: {},
      pen,
      Path2D: class {},
      indexAt: (t, cuts) => cuts.filter((c) => t >= c).length,
      windowed: (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))),
      region: (key, box, ...target) => draws.push([key, ...box, ...target]),
    });
    return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
      draws.length = 0;
      stories[name](t);
      return draws.slice();
    });
  };
  const hops = run('rabbit-bridge', 'k03-sheet-004', 'bridgeHops');
  for (const frame of hops) assert.deepEqual(frame.slice(0, 2), hops[0].slice(0, 2));
  assert.equal(new Set(hops.map((frame) => frame[2][1])).size, 4);
  const smile = run('shoe-smile', 'k55-sheet-003', 'sharedSmile');
  for (const frame of smile) {
    assert.deepEqual(frame[0], smile[0][0]);
    for (const layer of frame.slice(1)) assert.ok(layer[6] + layer[8] < 850);
  }
  assert.equal(smile.at(-1).length, 1);
  const freezer = run('freezer-mist', 'freezerstudy-open', 'coldAir');
  for (const frame of freezer) assert.deepEqual(frame, freezer[0]);
});

test('the sketch ends at the pencil lead and the station clock keeps real time', () => {
  const stories = {},
    lines = [],
    shifts = [],
    rotations = [];
  const noop = () => {};
  const pen = {
    save: noop,
    restore: noop,
    scale: noop,
    beginPath: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    moveTo: noop,
    getTransform: () => ({ a: 1, b: 0 }),
    lineTo: (x, y) => lines.push([x, y]),
    translate: (x, y) => shifts.push([x, y]),
    rotate: (angle) => rotations.push(angle),
  };
  runInNewContext(source, {
    plan: { card: ['waiting-sketch', 4000, '', 'waitingstudy-open', 'turn', []] },
    stories,
    sheetOf: {},
    pen,
    Path2D: class {},
    region: noop,
    indexAt: () => 0,
    windowed: (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))),
  });
  let initial;
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    lines.length = shifts.length = rotations.length = 0;
    stories['waiting-sketch'](t);
    const trace = lines.slice(0, -3); // Last three lines are clock hands.
    assert.deepEqual(shifts.at(-1), [953, 229]);
    assert.deepEqual(shifts.at(-2), [-740, -879]);
    const tip = shifts.at(-3);
    if (t <= 0.06) assert.equal(trace.length, 0);
    else assert.deepEqual(trace.at(-1), tip);
    assert.ok(tip[0] >= 660 && tip[0] <= 740 && tip[1] >= 870 && tip[1] <= 916);
    initial ??= rotations.slice(-3);
    [43200, 3600, 60].forEach((period, j) => {
      const delta = rotations.at(j - 3) - initial[j];
      assert.ok(Math.abs(delta - (2 * Math.PI * 4 * t) / period) < 1e-10);
    });
  }
});

test('the breakfast week shows five mornings and ends on both pancake days', () => {
  const stories = {},
    meals = [],
    highlights = [];
  const noop = () => {};
  const pen = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    quadraticCurveTo: noop,
    stroke: noop,
    fillText(label) {
      if (this.font.startsWith('bold')) highlights.push(label);
    },
  };
  runInNewContext(source, {
    plan: { card: ['breakfast-week', 6600, '', 'breakfast-week-meals', 'turn', [0, 1, 2, 0]] },
    stories,
    sheetOf: {},
    pen,
    indexAt: () => 0,
    windowed: () => 1,
    region: (_, meal) => meals.push(meal),
  });
  const week = [0, 1, 2, 0, 1];
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  for (let i = 0; i <= 5; i++) {
    meals.length = highlights.length = 0;
    stories['breakfast-week'](i === 5 ? 1 : (i + 0.5) / 6);
    assert.deepEqual(meals, [week[i] ?? 1, ...week]);
    assert.deepEqual(highlights, i === 5 ? ['Tue', 'Fri'] : [days[i]]);
  }
});

test('spelling reveals CAT on the upright tile faces in reading order', () => {
  const stories = {},
    letters = [];
  const noop = () => {};
  const rects = [
    [0, 940, 312, 314],
    [312, 940, 316, 314],
    [628, 940, 312, 314],
    [940, 940, 314, 314],
  ];
  const timing = [
    [1, 2, 3],
    [0.26, 0.53],
  ];
  runInNewContext(source, {
    plan: { card: ['spell-cat', 3300, '', 'k10-sheet-001', 'add', rects, null, timing] },
    stories,
    sheetOf: {},
    region: noop,
    indexAt: (t, cuts) => cuts.filter((c) => t >= c).length,
    pen: {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      fillText: (letter, x, y) => letters.push([letter, x, y]),
    },
  });
  for (const [time, word] of [
    [0, 'C'],
    [0.26, 'CA'],
    [0.53, 'CAT'],
    [1, 'CAT'],
    [0, 'C'],
  ]) {
    letters.length = 0;
    stories['spell-cat'](time);
    assert.equal(letters.map(([letter]) => letter).join(''), word);
    const faces = {
      C: [[367, 413]],
      CA: [
        [676, 720],
        [729, 774],
      ],
      CAT: [
        [1006, 1053],
        [1067, 1113],
        [1127, 1175],
      ],
    };
    letters.forEach(([, x, y], i) => {
      const [left, right] = faces[word][i];
      assert.ok(x - 18 >= left && x + 18 <= right);
      assert.ok(y > 1175 && y < 1216);
    });
  }
});

test('the umbrella leak falls from the tear to the wet tuft before splashing', () => {
  const stories = {},
    drops = [],
    splashes = [];
  const noop = () => {};
  runInNewContext(source, {
    plan: { card: ['umbrella-test', 3400, '', 'poor-umbrellas', 'turn', []] },
    stories,
    sheetOf: {},
    region: noop,
    indexAt: () => 0,
    Path2D: class {},
    pen: {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      clip: noop,
      beginPath: noop,
      lineTo: noop,
      stroke: noop,
      fill: noop,
      fillText: noop,
      moveTo: noop,
      bezierCurveTo: (a, b, c, d, x, y) => {
        if (!drops.length) drops.push([x, y]);
      },
      arc: (x, y) => {
        if (!drops.length) splashes.push([x, y]);
      },
    },
  });
  function sampleLeak(phase) {
    drops.length = splashes.length = 0;
    stories['umbrella-test']((phase + 1 - 0.66) / 4);
    return drops[0];
  }
  const [x, start] = sampleLeak(0.4);
  assert.equal(x, 1074);
  assert.equal(start, 244);
  const [, middle] = sampleLeak(0.56);
  const [endX, end] = sampleLeak(0.71999);
  assert.equal(endX, x);
  assert.ok(end > 378 && end <= 379 && middle > start && middle < (start + end) / 2);
  assert.equal(sampleLeak(0.73), undefined);
  assert.equal(splashes.length, 4);
  assert.ok(splashes.every(([sx, sy]) => Math.abs(sx - x) < 3 && sy < 379));
});

test('the mouse lands before the kitten appears, without moving the corner', () => {
  const stories = {},
    draws = [];
  const rects = [
    [0, 312, 312, 316],
    [312, 312, 316, 316],
    [628, 312, 312, 316],
    [940, 312, 314, 316],
  ];
  const timing = [
    [0, 1, 2, 3, 3],
    [0.18, 0.25, 0.385, 0.6],
  ];
  const noop = () => {};
  runInNewContext(source, {
    plan: { card: ['mouse-at-corner', 2000, '', 'k11-sheet-001', 'startle', rects, null, timing] },
    stories,
    sheetOf: {},
    images: { 'k11-sheet-001': { naturalWidth: 1254 } },
    indexAt: (t, cuts) => cuts.filter((c) => t >= c).length,
    windowed: () => 0,
    pen: { save: noop, restore: noop, translate: noop, scale: noop, clip: noop },
    Path2D: class {},
    region: (...args) => draws.push(args),
  });
  function at(ms) {
    draws.length = 0;
    stories['mouse-at-corner'](ms / 2000);
    return draws.slice();
  }
  assert.deepEqual(at(769)[0][1], rects[2]);
  const pause = at(770);
  assert.ok(pause.length > 1);
  assert.deepEqual(at(1199), pause);
  assert.deepEqual(at(1200), [pause[0]]);
  assert.deepEqual(at(2000), at(1200));
});
