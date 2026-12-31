/** Wraps the reviewed drawing code as one module. The review deck and the app share the same source files. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const FILES = [
  'research/motion/scenes.js',
  'learn/k100/poses.js',
  'learn/k100/paint.js',
  'learn/k100/details.js',
  'learn/k100/sequence.js',
];
const PLAN = 'learn/k100/plan.json';

export function painters(): Plugin {
  const name = 'virtual:painters';
  return {
    name: 'talesaurus-painters',
    resolveId: (id) => (id === name ? '\0' + name : undefined),
    load(id) {
      if (id !== '\0' + name) return;
      for (const file of [PLAN, ...FILES]) this.addWatchFile(resolve(file));
      const code = FILES.map((file) => readFileSync(file, 'utf8')).join('\n');
      return `const bundled = ${readFileSync(PLAN, 'utf8')};
export function painters(canvas, added = {}) {
const plan = { ...bundled, ...added };
${code}
return { images, plan, sheetOf, stories, paintScene, pen };
}`;
    },
  };
}
