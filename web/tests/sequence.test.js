import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../../learn/k100/', import.meta.url);
const source = readFileSync(new URL('sequence.js', root), 'utf8');
const original = JSON.parse(readFileSync(new URL('plan.json', root), 'utf8'));

function sample(entry) {
  const [name, , , sheet] = entry;
  const draws = [];
  const stories = {};
  runInNewContext(source, {
    plan: { card: entry }, stories, sheetOf: {}, images: { [sheet]: { naturalWidth: 1254 } },
    indexAt: (t, cuts) => cuts.filter(c => t >= c).length,
    windowed: () => 0, pen: { save() {}, restore() {} },
    region: (_, box, x) => draws.push({ box: Array.from(box), x }),
  });
  stories[name](0);
  return draws;
}

test('reused actions draw only their own pose in a newly generated sheet', () => {
  const boxes = [0, 1, 2, 3].map(i => [i * 314, 628, 312, 312]);
  for (const id of ['jet.n.01', 'chick.n.01', 'kangaroo.n.01']) {
    const [name, duration, alt, , action] = original[id];
    // A batch named k2 can reuse the original renderer name with new coordinates.
    const fresh = sample([name, duration, alt, 'k2-sheet-001', action, boxes]);
    assert.deepEqual(fresh.map(d => d.box), [boxes[0]], id);
    if (action === 'hop') assert.equal(fresh[0].x, 177);
  }
});

test('the original paintings retain the runway, seed and planted toe offsets', () => {
  assert.deepEqual(sample(original['jet.n.01'])[0].box, [330, 227, 289, 33]);
  assert.deepEqual(sample(original['chick.n.01'])[0].box, [864, 267, 15, 9]);
  assert.equal(sample(original['kangaroo.n.01'])[0].x, 87);
});
