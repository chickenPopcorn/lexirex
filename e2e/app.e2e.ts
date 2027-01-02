import { readFile } from 'node:fs/promises';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { LATER, WORDS, fakeServer, signedIn, type FakeServer } from './fake-supabase';

const test = base.extend<{ server: FakeServer; problems: string[] }>({
  server: [async ({ context }, provide) => provide(await fakeServer(context)), { auto: true }],
  problems: [
    async ({ page }, provide) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await provide(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

const headword = (page: Page) => page.locator('#root .headword button');
const sheet = (page: Page, name: string) => page.locator(`#root .p-${name}`);
const settle = (page: Page) => page.waitForTimeout(720);

async function open(page: Page, hash = '') {
  await signedIn(page);
  await page.goto('/' + hash);
  await expect(page.locator('#root .top nav')).toBeVisible();
}

async function drag(page: Page, dx: number, dy = 0) {
  const box = await page.locator('#root .picture').boundingBox();
  if (!box) throw Error('No picture');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

/** The word behind a picture. The fixture names it in the description. */
const named = (label: string | null) => label?.replace('A painted ', '') ?? '';

/** Finish a game's page, then wait for the page to turn by itself. */
async function turns(page: Page, answer: () => Promise<void>) {
  await page.locator('#root .sheet').evaluate((node) => (node.dataset.old = ''));
  await answer();
  await expect(page.locator('#root .sheet[data-old]')).toHaveCount(0);
}

/** Finish today's practice without a slip, unless one is asked for. */
async function practiceAll(page: Page, slip = false) {
  let slipped = !slip;
  for (let step = 0; step < 60; step++) {
    const page_ = (await page.locator('#root .sheet').getAttribute('class')) ?? '';
    if (page_.includes('p-done')) return;
    if (page_.includes('p-listen')) {
      const rows = page.locator('#root .row');
      const src = await playedWord(page);
      const labels = await rows.evaluateAll((all) =>
        all.map((row) => row.getAttribute('aria-label')),
      );
      const right = labels.findIndex((label) => named(label) === src);
      if (!slipped) {
        slipped = true;
        const wrong = (right + 1) % 3;
        await rows.nth(wrong).click();
        await expect(page.locator('#root .say')).toContainText(
          `That one is ${named(labels[wrong] ?? '')}`,
        );
        await expect(rows.nth(wrong)).toHaveAttribute('aria-disabled', 'true');
      }
      await turns(page, () => rows.nth(right).click());
    } else if (page_.includes('p-match')) {
      const pictures = page.locator('#root .of-picture');
      await turns(page, async () => {
        for (let i = 0, n = await pictures.count(); i < n; i++) {
          const word = named(await pictures.nth(i).getAttribute('aria-label'));
          await pictures.nth(i).click();
          await page.locator('#root .of-name', { hasText: word }).click();
        }
      });
    } else if (page_.includes('p-spell')) {
      const word = named(await page.locator('#root .painting img').getAttribute('alt'));
      await turns(page, () => page.keyboard.type(word));
    } else throw Error('Unexpected page ' + page_);
    await settle(page);
  }
  throw Error('Practice never ended');
}

/** Which word the page last asked to hear, from the recording it requested. */
async function playedWord(page: Page): Promise<string> {
  await page.waitForFunction(() => (window as unknown as { heard: string[] }).heard.length > 0);
  const src = await page.evaluate(
    () => (window as unknown as { heard: string[] }).heard.at(-1) ?? '',
  );
  const n = parseInt(/([a-f0-9]{64})\.mp3/.exec(src)?.[1] ?? '', 16);
  return WORDS[n] ?? '';
}
/** Record each clip as it starts, and fail if two ever play together. */
async function listenIn(page: Page) {
  await page.addInitScript(() => {
    const heard: string[] = [];
    const live = new Set<HTMLMediaElement>();
    Object.assign(window, { heard, live });
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      heard.push(this.src);
      live.add(this);
      return original.call(this);
    };
  });
}

test('Google sign-in, first settings, and an empty practice page', async ({ page, server }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(sheet(page, 'setup')).toBeVisible();
  await expect(page).toHaveURL(/\/$|\/#?$/);
  expect(server.asked).toContain('/auth/v1/authorize');
  await page.getByRole('button', { name: '15' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(sheet(page, 'home')).toBeVisible();
  await expect(page.locator('#root').getByText('Pick some cards to learn first')).toBeVisible();
  await expect.poll(() => server.account.fields.practice?.value).toBe(15);
  expect(server.account.fields.grade?.value).toBe('K');
  await page.reload();
  await expect(sheet(page, 'home')).toBeVisible();
});

test('a cancelled sign-in explains itself', async ({ page }) => {
  await page.goto('/?error=access_denied');
  await expect(page.getByRole('alert')).toContainText('Sign-in didn’t finish');
});

test('swipe left feeds Rex, swipe right adds to the stack, and the page turns by itself', async ({
  page,
  server,
}) => {
  server.sort({});
  await open(page, '#sort');
  await expect(headword(page)).toHaveAccessibleName('sunflower');
  await expect(headword(page)).toHaveText('sunflower');
  await expect(page.locator('#root .dot')).toHaveCount(2);
  await settle(page);

  await drag(page, -60);
  await drag(page, 40, 200);
  await settle(page);
  await expect(headword(page)).toHaveAccessibleName('sunflower');
  expect(server.known('sunflower')).toBeUndefined();

  await drag(page, -220);
  await expect(page.locator('.flip')).toHaveCount(1);
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect(page.locator('.flip')).toHaveCount(0);
  await drag(page, 220);
  await expect(headword(page)).toHaveAccessibleName('moon');
  await expect.poll(() => [server.known('sunflower'), server.known('cat')]).toEqual([true, false]);
});

test('Rex comes for the card, bites it, and finishes before the next word', async ({
  page,
  server,
}) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  const box = await page.locator('#root .picture').boundingBox();
  if (!box) throw Error('No picture');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const peek = page.locator('.rex-peek');
  const jaw = () =>
    page.locator('.rex-peek .jaw').evaluate((node) => getComputedStyle(node).transform);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y, { steps: 4 });
  await expect(peek).toHaveCount(1);
  const ajar = await jaw();
  await page.mouse.move(x - 110, y, { steps: 4 });
  expect(await jaw()).not.toBe(ajar);
  // Turning back sends him away, and a short drag saves nothing.
  await page.mouse.move(x + 20, y, { steps: 4 });
  await expect(peek).toHaveCount(0);
  await page.mouse.move(x - 40, y, { steps: 4 });
  await page.mouse.up();
  await expect(peek).toHaveCount(0);
  expect(server.known('sunflower')).toBeUndefined();

  await drag(page, -200);
  const bite = page.locator('.bite.from-drag');
  await expect(bite.locator('.chomp')).toHaveText('Chomp!');
  await expect(bite.locator('.outgoing .fibers path')).toHaveCount(1);
  await expect(bite.locator(':scope > .paper-bit')).toHaveCount(11);
  await expect
    .poll(() => bite.locator('.outgoing').evaluate((node) => getComputedStyle(node).clipPath))
    .toContain('path(');
  await expect(page.locator('#root .picture')).toHaveCSS('visibility', 'hidden');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect(page.locator('.bite, .rex-peek')).toHaveCount(0);
  await expect.poll(() => server.known('sunflower')).toBe(true);

  // Leaving in the middle of a bite keeps the answer and the new page.
  await settle(page);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.bite')).toHaveCount(1);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(sheet(page, 'home')).toBeVisible();
  await expect(page.locator('.bite')).toHaveCount(0);
  await expect.poll(() => server.known('cat')).toBe(true);
  await expect(sheet(page, 'home')).toBeVisible();
});

test('the stack comes for a card going right, takes it, and grows', async ({ page, server }) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  const box = await page.locator('#root .picture').boundingBox();
  if (!box) throw Error('No picture');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const peek = page.locator('.pile-peek');
  const heap = () => peek.locator('.heap').evaluate((node) => node.getBoundingClientRect().left);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await expect(peek).toHaveCount(1);
  const far = await heap();
  await page.mouse.move(x + 110, y, { steps: 4 });
  expect(await heap()).toBeLessThan(far - 40);
  // Turning back sends the stack away, and Rex comes from the other side instead.
  await page.mouse.move(x - 30, y, { steps: 6 });
  await expect(peek).toHaveCount(0);
  await expect(page.locator('.rex-peek')).toHaveCount(1);
  await page.mouse.move(x + 40, y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.pile-peek, .rex-peek')).toHaveCount(0);
  expect(server.known('sunflower')).toBeUndefined();

  await drag(page, 200);
  const drop = page.locator('.pile-in.from-drag');
  await expect(drop.locator('.plop')).toHaveText('Plop!');
  const sheets = await drop.locator('.heap > i').count();
  await expect(page.locator('#root .picture')).toHaveCSS('visibility', 'hidden');
  // The card lands squarely on the stack.
  await expect
    .poll(() =>
      drop.evaluate((node) => {
        const middle = (name: string) => {
          const r = node.querySelector(name)?.getBoundingClientRect();
          return r ? [r.left + r.width / 2, r.width] : [0, 0];
        };
        const [card = 0, wide = 0] = middle('.falling');
        const [stack = 99, width = 99] = middle('.heap');
        return Math.abs(card - stack) < 4 && Math.abs(wide - width) < 12;
      }),
    )
    .toBe(true);
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect(page.locator('.pile-in')).toHaveCount(0);
  await expect.poll(() => server.known('sunflower')).toBe(false);

  // The word that just joined is on top the next time, and the stack is thicker.
  await settle(page);
  await page.keyboard.press('ArrowRight');
  const next = page.locator('.pile-in');
  await expect(next.locator('.heap img')).toHaveCount(1);
  expect(await next.locator('.heap > i').count()).toBeGreaterThan(sheets);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(sheet(page, 'home')).toBeVisible();
  await expect(next).toHaveCount(0);
  await expect.poll(() => server.known('cat')).toBe(false);
});

test('the corners stay empty until a card moves', async ({ page, server }) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  const know = page.getByRole('button', { name: 'I know it' });
  const learn = page.getByRole('button', { name: 'Learn it' });
  await expect(page.locator('.rex-peek, .pile-peek')).toHaveCount(0);
  await expect(
    page.locator('#root .sheet img[src*="rex-"], #root .sheet img[src*="sprout"]'),
  ).toHaveCount(0);
  // The first two cards name the two ways.
  for (const way of [know, learn]) {
    const size = await way.boundingBox();
    expect(Math.min(size?.width ?? 0, size?.height ?? 0)).toBeGreaterThan(40);
  }
  for (const next of ['cat', 'moon']) {
    await page.keyboard.press('ArrowRight');
    await expect(headword(page)).toHaveAccessibleName(next);
    await settle(page);
  }
  // Later the words are out of sight, and the keyboard still finds them.
  for (const way of [know, learn]) expect((await way.boundingBox())?.width).toBeLessThan(2);
  await learn.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => server.known('moon')).toBe(false);
});

test('fast keys sort one card for each page', async ({ page, server }) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await settle(page);
  expect(server.known('cat')).toBeUndefined();
});

test('the last card leads to the two piles, then to practice', async ({ page, server }) => {
  server.sort(Object.fromEntries(WORDS.slice(0, -2).map((word) => [word, true])));
  await open(page, '#sort');
  await settle(page);
  await page.keyboard.press('ArrowLeft');
  await expect(headword(page)).toHaveAccessibleName('leaf');
  await settle(page);
  await page.keyboard.press('ArrowRight');
  await expect(sheet(page, 'sorted')).toBeVisible();
  await expect(page.locator('#root .page.left .chip')).toHaveText(['kite']);
  await expect(page.locator('#root .page.right .chip')).toHaveText(['leaf']);
  await page.getByRole('button', { name: 'Practice' }).click();
  await expect(sheet(page, 'listen')).toBeVisible();
});

test('a right answer turns the page by itself once the word is heard', async ({ page, server }) => {
  server.sort({ cat: false, moon: false });
  await listenIn(page);
  await open(page, '#practice');
  await settle(page);
  const word = await playedWord(page);
  const rows = page.locator('#root .row');
  const right = page.getByRole('button', { name: 'A painted ' + word });
  await page.locator('#root .sheet').evaluate((node) => (node.dataset.old = ''));
  const first = page.locator('#root .sheet[data-old]');
  // A wrong answer stays on the page.
  await rows
    .and(page.locator(`:not([aria-label="A painted ${word}"])`))
    .first()
    .click();
  await page.waitForTimeout(1600);
  await expect(first).toHaveCount(1);
  await right.click();
  await expect(right).toHaveClass(/right/);
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0);
  // Hearing the word again starts the wait again.
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Hear the word again' }).click();
  await page.waitForTimeout(700);
  await expect(first).toHaveCount(1);
  await expect(first).toHaveCount(0);
  await expect(sheet(page, 'listen')).toBeVisible();
  // Leaving during the wait stays left.
  await settle(page);
  await page.getByRole('button', { name: 'A painted ' + (await playedWord(page)) }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.waitForTimeout(1800);
  await expect(sheet(page, 'home')).toBeVisible();
});

test('a picture keeps the paper of its card after an answer', async ({ page, server }) => {
  server.sort({ cat: false });
  await listenIn(page);
  await open(page, '#practice');
  await settle(page);
  const word = await playedWord(page);
  /** How far the corner of the picture is from the bare card beside it, from 0 to 255. */
  const seam = async (row: Locator) => {
    const [card, art] = [
      await row.boundingBox(),
      await row.locator('.art img:last-child').boundingBox(),
    ];
    if (!card || !art) throw Error('No picture');
    const at = (x: number) =>
      page.screenshot({ clip: { x, y: art.y + 3, width: 8, height: 8 }, animations: 'disabled' });
    const shots = [await at(art.x + 2), await at(art.x - 14)].map((png) => png.toString('base64'));
    return page.evaluate(async (images) => {
      const tones = await Promise.all(
        images.map(async (image) => {
          const bytes = Uint8Array.from(atob(image), (ch) => ch.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const pen = new OffscreenCanvas(8, 8).getContext('2d');
          pen?.drawImage(bitmap, 0, 0, 8, 8);
          const data = pen?.getImageData(0, 0, 8, 8).data ?? [];
          // White paper differs from the card most in blue.
          return [...data].filter((_, i) => i % 4 === 2).reduce((a, b) => a + b, 0) / 64;
        }),
      );
      return Math.abs((tones[0] ?? 0) - (tones[1] ?? 255));
    }, shots);
  };
  const right = page.locator(`#root .row[aria-label="A painted ${word}"]`);
  const other = page.locator(`#root .row:not([aria-label="A painted ${word}"])`).first();
  expect(await seam(other)).toBeLessThan(5);
  await other.click();
  await page.waitForTimeout(350);
  expect(await seam(other)).toBeLessThan(5);
  await right.click();
  await page.waitForTimeout(350);
  expect(await seam(right)).toBeLessThan(5);
});

test('a day of practice gives leaves only for words without a slip', async ({ page, server }) => {
  // Every page waits for its word before it turns.
  test.slow();
  server.sort({ cat: false, moon: false, apple: false, boat: false, fish: true });
  await listenIn(page);
  await open(page, '#home');
  await expect(page.locator('#root').getByText('Four words today')).toBeVisible();
  await page.getByRole('button', { name: /^Practice/ }).click();
  await expect(sheet(page, 'listen')).toBeVisible();
  await settle(page);
  await practiceAll(page, true);
  await expect(sheet(page, 'done')).toBeVisible();
  await expect(page.locator('#root .mini')).toHaveCount(4);
  await expect(page.locator('#root .mini .leaves .full')).toHaveCount(3);
  await expect.poll(() => server.results('spell').length).toBe(4);
  expect(server.results('listen').filter((r) => r.endsWith('no'))).toHaveLength(1);
  // One player means one voice.
  expect(await page.evaluate(() => (window as unknown as { live: Set<unknown> }).live.size)).toBe(
    1,
  );
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.locator('#root').getByText('Done for today')).toBeVisible();
});

test('the third good day finishes a word', async ({ page, server }) => {
  // Every page waits for its word before it turns.
  test.slow();
  server.sort({ cat: false, moon: false });
  server.practiced('cat', ['2027-01-01', '2027-01-02']);
  await page.clock.setSystemTime(new Date('2027-01-05T18:30:00'));
  await listenIn(page);
  await open(page, '#practice');
  await practiceAll(page);
  await expect(page.getByRole('heading', { name: 'Good night' })).toBeVisible();
  await expect(page.locator('#root').getByText('You learned a word.')).toBeVisible();
  await page.goto('/#shelf/learned');
  await expect(page.locator('#root .mini')).toHaveText(['cat']);
});

test('matching says no gently, and a cord can be dragged', async ({ page, server }) => {
  server.sort({ cat: false, moon: false, apple: false });
  await listenIn(page);
  await open(page, '#practice');
  for (let i = 0; i < 3; i++) {
    await settle(page);
    const word = await playedWord(page);
    await turns(page, async () => {
      await page.getByRole('button', { name: 'A painted ' + word }).click();
      await page.evaluate(() => ((window as unknown as { heard: string[] }).heard.length = 0));
    });
  }
  await expect(sheet(page, 'match')).toBeVisible();
  await settle(page);
  const picture = (word: string) => page.getByRole('button', { name: 'A painted ' + word });
  const name = (word: string) => page.getByRole('button', { name: word, exact: true });
  // Measured at rest. A miss rocks both cards, and the drag below may start while they still move.
  const [from, to] = [await picture('cat').boundingBox(), await name('cat').boundingBox()];
  if (!from || !to) throw Error('Nothing to drag');
  await picture('cat').click();
  await name('moon').click();
  await expect(picture('cat')).toHaveClass(/wrong/);
  await expect(page.locator('#root [role=status]').first()).toHaveText('Not a pair. Try again.');
  const start = [from.x + from.width / 2, from.y + from.height / 2] as const;
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(start[0] + 150, start[1] + 40, { steps: 5 });
  // The whole card follows the hand above the others, on a loose cord.
  await expect(page.locator('#root .rope.loose')).toHaveCount(1);
  await expect(picture('cat')).toHaveCSS('z-index', '4');
  const held = await picture('cat').boundingBox();
  expect(Math.round((held?.x ?? 0) - from.x)).toBe(150);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(name('cat')).toHaveClass(/right/);
  await expect(page.locator('#root .rope.loose')).toHaveCount(0);
  await expect(page.locator('#root .rope.tied')).toHaveCount(1);
  // The card glides back to its own place.
  await expect.poll(async () => (await picture('cat').boundingBox())?.x).toBeCloseTo(from.x, 0);
  // The cord reaches from one card to the other.
  const cord = await page.locator('#root .rope.tied').boundingBox();
  expect(cord?.x).toBeLessThan(from.x + from.width);
  expect((cord?.x ?? 0) + (cord?.width ?? 0)).toBeGreaterThan(to.x);
  await name('moon').click();
  await picture('moon').click();
  await picture('apple').click();
  await name('apple').click();
  await expect(page.locator('#root .rope.tied')).toHaveCount(3);
  await expect(sheet(page, 'spell')).toBeVisible();
  await expect
    .poll(() => server.results('match'))
    .toEqual(['cat no', 'cat yes', 'moon yes', 'apple yes']);
});

test('spelling takes taps, drops and typed letters, repeated letters included', async ({
  page,
  server,
}) => {
  server.sort({ apple: false });
  await listenIn(page);
  await open(page, '#practice');
  await settle(page);
  await turns(page, () => page.getByRole('button', { name: 'A painted apple' }).click());
  await settle(page);
  for (const word of await page.locator('#root .of-name').allTextContents()) {
    await page.getByRole('button', { name: 'A painted ' + word }).click();
    await page.getByRole('button', { name: word, exact: true }).click();
  }
  await expect(sheet(page, 'spell')).toBeVisible();
  await settle(page);
  const letter = (ch: string) => page.locator('#root .letter:not(.used)', { hasText: ch }).first();
  const filled = page.locator('#root .slots .full');
  await letter('e').click();
  await expect(letter('e')).toHaveClass(/wrong/);
  await expect(filled).toHaveCount(0);
  await letter('a').dragTo(page.locator('#root .slots'));
  await expect(filled).toHaveText(['a']);
  await letter('p').click();
  await page.keyboard.press('p');
  await expect(filled).toHaveText(['a', 'p', 'p']);
  await page.keyboard.type('le');
  await expect(page.locator('#root [role=status]').first()).toHaveText('apple is spelled.');
  await expect(sheet(page, 'done')).toBeVisible();
  await expect.poll(() => server.results('spell')).toEqual(['apple no', 'apple yes']);
});

test('the back button turns the page back, and looking at a word changes nothing', async ({
  page,
  server,
}) => {
  server.sort({ cat: true, moon: false });
  await open(page, '#words');
  await page.locator('#root .mini', { hasText: 'cat' }).click();
  await expect(headword(page)).toHaveAccessibleName('cat');
  await page.goBack();
  await expect(sheet(page, 'words')).toBeVisible();
  expect(server.known('cat')).toBe(true);
  await page.goto('/#word/not-a-word');
  await expect(sheet(page, 'home')).toBeVisible();
});

test('a word waits as an empty place, and a started word is a sticker', async ({
  page,
  server,
}) => {
  server.sort({ cat: true, moon: false, apple: false });
  server.practiced('moon', ['2026-01-01']);
  await open(page, '#words');
  /** One pixel of a cut picture, as a share of its width. */
  const pixel = (word: string, at: number) =>
    page
      .locator('#root .mini', { hasText: word })
      .locator('canvas[data-cut]')
      .evaluate((canvas: HTMLCanvasElement, share) => {
        const pen = canvas.getContext('2d');
        return [...(pen?.getImageData(canvas.width * share, canvas.height / 2, 1, 1).data ?? [])];
      }, at);
  for (const word of ['cat', 'moon']) {
    // Paint in the middle, a white rim around it, and nothing beyond the shadow.
    expect((await pixel(word, 0.5))[3]).toBe(255);
    expect(Math.min(...(await pixel(word, 0.5)).slice(0, 3))).toBeLessThan(200);
    const rim = 0.5 - (88 + 4) / 360;
    expect(Math.min(...(await pixel(word, rim)))).toBeGreaterThan(245);
    expect((await pixel(word, 0.02))[3]).toBe(0);
  }
  // The word that waits is only hinted at, and its leaves come later.
  expect((await pixel('apple', 0.5))[3]).toBeLessThan(110);
  await expect(page.locator('#root .mini', { hasText: 'apple' }).locator('.leaves')).toHaveCount(0);
  await expect(page.locator('#root .mini', { hasText: 'moon' }).locator('.full')).toHaveCount(1);
});

test('a picture that cannot be cut still shows', async ({ page, server }) => {
  server.sort({ cat: true });
  await open(page, '#home');
  await page.evaluate(() => {
    CanvasRenderingContext2D.prototype.getImageData = () => {
      throw Error('No pixels here');
    };
  });
  await page.goto('/#words');
  const plain = page.locator('#root .mini img.sticker');
  await expect(plain).toHaveCount(1);
  await expect
    .poll(() => plain.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test('a grown-up changes the pace and moves a known word back', async ({ page, server }) => {
  server.sort({ cat: true, moon: true });
  await open(page, '#grown-ups');
  await expect(page.getByRole('heading', { name: '2 of 10 words finished' })).toBeVisible();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.getByRole('button', { name: 'Move a known word back' }).click();
  await page.getByRole('button', { name: 'Move cat to To learn' }).click();
  await expect(page.locator('#root .mini')).toHaveText(['moon']);
  await expect
    .poll(() => [server.known('cat'), server.account.fields.practice?.value])
    .toEqual([false, 5]);
});

test('a grown-up opens another grade, and each grade keeps its own progress', async ({
  page,
  server,
}) => {
  server.sort({ cat: true, moon: true });
  await open(page, '#grown-ups');
  await page.locator('#root').getByRole('button', { name: 'Grade K · Change' }).click();
  const grade = (name: string) => page.locator('#root .grades').getByRole('button', { name });
  await expect(grade('Kindergarten ten words')).toHaveAttribute('aria-pressed', 'true');
  await expect(grade('Grade 2 No words yet')).toBeDisabled();
  await settle(page);

  // The page turns back once the new cards are there.
  await grade('Grade 1 three words').click();
  await expect(page.getByRole('heading', { name: '0 of 3 words finished' })).toBeVisible();
  await expect.poll(() => server.account.fields.grade?.value).toBe('1');
  await page.goto('/#sort');
  await expect(headword(page)).toHaveAccessibleName('ballet');
  await expect(page.locator('#root .picture img')).toHaveAttribute('src', /\/media\/1\//);
  await settle(page);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => server.known('ballet')).toBe(true);

  // The choice follows the account, and Kindergarten is as it was.
  await page.reload();
  await page.goto('/#list/all');
  await expect(page.locator('#root .entry b')).toHaveText(LATER.toSorted());
  await page.goto('/#grades');
  await settle(page);
  await grade('Kindergarten').click();
  await expect(page.getByRole('heading', { name: '2 of 10 words finished' })).toBeVisible();
  expect([server.known('ballet'), server.known('cat')]).toEqual([true, true]);
});

test('a grade that cannot load leaves the open one as it was', async ({ page, server }) => {
  server.sort({ cat: true });
  await open(page, '#grades');
  server.down = true;
  const first = page.locator('#root .grades').getByRole('button', { name: 'Grade 1' });
  await first.click();
  await expect(page.locator('#root').getByText('Couldn’t open that grade.')).toBeVisible();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  expect(server.account.fields.grade?.value).toBe('K');
  server.down = false;
  await first.click();
  await expect(page.getByRole('heading', { name: '0 of 3 words finished' })).toBeVisible();
});

test('a grade chosen on another device waits until the child is back at Home', async ({
  page,
  server,
}) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  server.account.fields.grade = { value: '1', id: 'other' };
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => server.known('sunflower')).toBe(true);
  await expect(headword(page)).toHaveAccessibleName('cat');
  await settle(page);
  await page.locator('#root nav').getByRole('button', { name: 'Home' }).click();
  await expect(sheet(page, 'home')).toBeVisible();
  await expect.poll(() => server.asked.filter((path) => path.endsWith('_catalog')).length).toBe(2);
  await settle(page);
  await page.goto('/#list/all');
  await expect(page.locator('#root .entry b')).toHaveText(LATER.toSorted());
  expect(server.account.fields.grade.value).toBe('1');
});

test('a grade choice wins over an older change on another device', async ({ page, server }) => {
  server.sort({});
  await open(page, '#grades');
  // The other device went to Grade 1 and back, so this one holds an old version.
  server.account.fields.grade = { value: 'K', id: 'newer' };
  await page.locator('#root .grades').getByRole('button', { name: 'Grade 1' }).click();
  await expect(page.getByRole('heading', { name: '0 of 3 words finished' })).toBeVisible();
  await expect.poll(() => server.account.fields.grade?.value).toBe('1');
  await settle(page);
  await expect(page.getByRole('heading', { name: '0 of 3 words finished' })).toBeVisible();
});

test('a word two devices disagree about shows in every grade', async ({ page, server }) => {
  server.sort({ cat: true });
  await signedIn(page);
  await page.addInitScript(
    (user) => localStorage.setItem(`talesaurus.v0.${user}.conflict.known:cat.n.01`, 'false'),
    '11111111-1111-4111-8111-111111111111',
  );
  server.account.fields.grade = { value: '1', id: 'seed' };
  await page.goto('/#grown-ups');
  await expect(page.getByRole('heading', { name: '0 of 3 words finished' })).toBeVisible();
  await expect(page.locator('#root .conflict h2')).toHaveText('cat');
  await page.getByRole('button', { name: 'Learn it' }).click();
  await expect.poll(() => server.known('cat')).toBe(false);
});

test('leaving while a grade loads keeps the open one', async ({ page, server }) => {
  server.sort({});
  await open(page, '#grades');
  let release = () => {};
  const hold = () => (server.wait = new Promise((done) => (release = done)));
  const nav = (name: string) => page.locator('#root nav').getByRole('button', { name });
  const lists = () => server.asked.filter((path) => path.endsWith('_catalog')).length;

  hold();
  await page.locator('#root .grades').getByRole('button', { name: 'Grade 1' }).click();
  await expect.poll(lists).toBe(2);
  await nav('Home').click();
  await expect(sheet(page, 'home')).toBeVisible();
  release();
  await settle(page);
  await expect(sheet(page, 'home')).toBeVisible();
  expect(server.account.fields.grade?.value).toBe('K');

  // The same holds for a grade from another device, once the child starts to sort.
  await page.goto('/#words');
  await settle(page);
  hold();
  server.account.fields.grade = { value: '1', id: 'other' };
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await settle(page);
  await nav('Home').click();
  await expect.poll(lists).toBe(3);
  await settle(page);
  await page.goto('/#sort');
  await expect(headword(page)).toHaveAccessibleName('sunflower');
  release();
  await settle(page);
  await expect(headword(page)).toHaveAccessibleName('sunflower');
});

test('the first visit can start in another grade', async ({ page, server }) => {
  await signedIn(page);
  await page.goto('/');
  await expect(sheet(page, 'setup')).toBeVisible();
  await page.getByRole('button', { name: 'Grade 1' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(sheet(page, 'home')).toBeVisible();
  await expect.poll(() => server.account.fields.grade?.value).toBe('1');
  await page.goto('/#sort');
  await expect(headword(page)).toHaveAccessibleName('ballet');
});

test('a grown-up sees every word from A to Z, and the words in one stack', async ({
  page,
  server,
}) => {
  server.sort({ cat: true, moon: false, apple: false });
  server.practiced('moon', ['2026-01-01']);
  await open(page, '#grown-ups');
  await page.getByRole('button', { name: 'See all 10 words' }).click();
  await expect(page.getByRole('heading', { name: 'All words 10' })).toBeVisible();
  const entries = page.locator('#root .entry');
  await expect(entries.locator('b')).toHaveText([...WORDS].sort());
  // Each word says its state.
  for (const name of ['cat I know', 'moon Learning 1 leaf', 'apple To learn', 'boat New'])
    await expect(page.locator('#root').getByRole('button', { name, exact: true })).toBeVisible();

  // Looking at a word changes nothing, and the way back leads to the same list.
  await settle(page);
  await entries.filter({ hasText: 'cat' }).click();
  await expect(headword(page)).toHaveAccessibleName('cat');
  await page.locator('#root').getByRole('button', { name: 'Back' }).click();
  await expect(sheet(page, 'list')).toBeVisible();
  await page.locator('#root').getByRole('button', { name: 'Back' }).click();
  await expect(sheet(page, 'grown-ups')).toBeVisible();
  expect(server.known('cat')).toBe(true);

  await page.locator('#root').getByRole('button', { name: '1 I know' }).click();
  await expect(page.getByRole('heading', { name: 'I know 1' })).toBeVisible();
  await expect(entries).toHaveText(['cat']);
  await page.goto('/#grown-ups');
  await expect(page.locator('#root').getByRole('button', { name: '0 Learned' })).toBeDisabled();
});

test('a long list turns like a book and keeps its place', async ({ page, context, server }) => {
  const [card] = server.deck;
  if (!card) throw Error('No card');
  const word = (n: number) => 'word' + String.fromCharCode(97 + Math.floor(n / 26), 97 + (n % 26));
  const many = Array.from({ length: 80 }, (_, n) => ({ ...card, id: `w${n}.n.01`, word: word(n) }));
  (await fakeServer(context, many)).sort({});
  await open(page, '#list/all');
  const entries = page.locator('#root .entry b');
  await expect(entries).toHaveCount(36);
  await page.getByRole('button', { name: 'More words' }).click();
  await expect(entries.first()).toHaveText(word(36));
  await settle(page);
  await page.getByRole('button', { name: 'More words' }).click();
  await expect(entries).toHaveText(many.slice(72).map((each) => each.word));
  await expect(page.getByRole('button', { name: 'More words' })).toHaveCount(0);
  await settle(page);
  await entries.first().click();
  await expect(headword(page)).toHaveAccessibleName(word(72));
  await page.goBack();
  await expect(entries.first()).toHaveText(word(72));
  await page.getByRole('button', { name: 'Earlier words' }).click();
  await expect(entries.first()).toHaveText(word(36));
  // An address past the end shows the last page.
  await page.goto('/#list/all/99');
  await expect(entries.first()).toHaveText(word(72));
});

test('print and painted buttons follow the curve of the book', async ({ page, server }) => {
  server.sort({ cat: true, moon: false });
  await open(page, '#grown-ups');
  await settle(page);
  /** How far each side of a piece is turned, in degrees. Zero is level. */
  const tilts = () =>
    page
      .locator('#root .page > :is(h1, h2), #root .painted')
      .evaluateAll((all) =>
        all.map(
          (node) => (Math.atan(new DOMMatrix(getComputedStyle(node).transform).b) * 180) / Math.PI,
        ),
      );
  const open_ = await tilts();
  expect(Math.max(...open_.map(Math.abs))).toBeGreaterThan(1);
  expect(Math.max(...open_.map(Math.abs))).toBeLessThan(6);
  // Near the outer edge the left page climbs toward the middle, and the right page falls away from it.
  expect(open_[0]).toBeLessThan(0);

  // A second look at the same page measures the same tilt.
  await page.getByRole('button', { name: '15', exact: true }).click();
  await expect(page.getByRole('button', { name: '15', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await tilts()).toEqual(open_);

  // A phone shows one flat sheet.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await tilts()).every((tilt) => tilt === 0)).toBe(true);
});

test('two devices that disagree ask a grown-up', async ({ page, server }) => {
  server.sort({ cat: true });
  await open(page, '#home');
  await expect(sheet(page, 'home')).toBeVisible();
  server.down = true;
  await page.goto('/#sort');
  await settle(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#root').getByText('Saved on this device only for now.')).toBeVisible();
  server.account.fields['known:sunflower.n.01'] = { value: true, id: 'other' };
  server.down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await expect(
    page.locator('#root').getByText('Two devices disagree about this word.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Learn it' }).click();
  await expect.poll(() => server.known('sunflower')).toBe(false);
});

test('signing out warns about unsent answers and clears the book', async ({ page, server }) => {
  server.sort({});
  await open(page, '#sort');
  await settle(page);
  server.down = true;
  await page.keyboard.press('ArrowLeft');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await settle(page);
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.locator('#root').getByText('saved on this device only. They send'),
  ).toBeVisible();
  server.down = false;
  await page.getByRole('button', { name: 'Send now' }).click();
  await expect.poll(() => server.known('sunflower')).toBe(true);
  await page.getByRole('button', { name: /^Sign out/ }).click();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.locator('#root .picture')).toHaveCount(0);
});

test('a failed start offers another try', async ({ page, server }) => {
  server.sort({});
  server.down = true;
  await signedIn(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Couldn’t open your words' })).toBeVisible();
  server.down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet(page, 'home')).toBeVisible();
});

test('an account without a deck sees no error', async ({ page, context }) => {
  const server = await fakeServer(context, []);
  server.sort({});
  await signedIn(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Words are on their way' })).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('swipes still sort, without a flying card or a turning page', async ({ page, server }) => {
    server.sort({});
    await open(page, '#sort');
    await page.waitForTimeout(300);
    await drag(page, -220);
    await expect(headword(page)).toHaveAccessibleName('cat');
    expect(await page.locator('.flip').count()).toBe(0);
    await expect.poll(() => server.known('sunflower')).toBe(true);
  });
});

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['small phone', { width: 320, height: 640 }],
  ['tablet', { width: 768, height: 1024 }],
  ['small laptop', { width: 1180, height: 700 }],
  ['narrow window', { width: 1003, height: 822 }],
] as const)
  test.describe(name, () => {
    test.use({ viewport });
    test('every page fits and every control is large enough', async ({ page, server }) => {
      server.sort({ cat: true, moon: false, apple: false, boat: false, fish: true });
      server.practiced('moon', ['2026-01-01']);
      await signedIn(page);
      const { grade } = server.account.fields;
      for (const hash of [
        'setup',
        'home',
        'sort',
        'practice',
        'words',
        'shelf/know',
        'word/cat.n.01',
        'grown-ups',
        'grades',
        'fix',
        'list/all',
        'list/learning',
      ]) {
        // Without a saved grade every address shows the first visit.
        if (hash === 'setup') delete server.account.fields.grade;
        else if (grade) server.account.fields.grade = grade;
        await page.goto('/#' + hash);
        if (hash === 'setup') await expect(sheet(page, 'setup')).toBeVisible();
        else {
          if (hash === 'home') await page.reload();
          await expect(page.locator('#root .top nav')).toBeVisible();
        }
        await page.waitForTimeout(350);
        const faults = await page.evaluate(() => {
          const out: string[] = [];
          if (document.documentElement.scrollWidth > innerWidth + 1) out.push('scrolls sideways');
          for (const side of document.querySelectorAll('#root .page'))
            if (side.scrollHeight > side.clientHeight + 1) out.push('runs off the page');
          const box = document.querySelector('#root .sheet')?.getBoundingClientRect();
          for (const node of document.querySelectorAll<HTMLElement>('#root button')) {
            const r = node.getBoundingClientRect();
            const label = node.ariaLabel ?? node.textContent ?? '';
            // Only the keyboard and screen readers reach these. No finger has to hit them.
            if (getComputedStyle(node).clipPath === 'inset(50%)') continue;
            if (Math.min(r.width, r.height) < 40) out.push(`${label} is ${r.width}x${r.height}`);
            if (
              box &&
              node.closest('.sheet') &&
              (r.left < box.left - 2 || r.right > box.right + 2 || r.bottom > box.bottom + 2)
            )
              out.push(label + ' leaves the page');
            const side = node.closest('.page')?.getBoundingClientRect();
            if (side && (r.left < side.left - 2 || r.right > side.right + 2))
              out.push(label + ' crosses to the other page');
          }
          return out;
        });
        expect(faults, hash).toEqual([]);
      }
    });
  });

test('a phone swipe sorts a card', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const server = await fakeServer(context);
  server.sort({});
  const page = await context.newPage();
  await open(page, '#sort');
  await settle(page);
  const touch = await context.newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: 220 }],
    });
  await send('touchStart', 200);
  for (const x of [180, 140, 100, 60]) await send('touchMove', x);
  await send('touchEnd');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect.poll(() => server.known('sunflower')).toBe(true);
  await context.close();
});

/** Serve the build at its public address, where media comes from the Worker. */
async function publish(page: Page) {
  const site = 'https://vocab.pollos.us/';
  await page.route(site + '**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    const type = path.endsWith('.js')
      ? 'text/javascript'
      : path.endsWith('.css')
        ? 'text/css'
        : undefined;
    await route.fulfill({
      body: await readFile('e2e/.dist/' + path),
      contentType: type ?? (path.endsWith('.html') ? 'text/html' : 'application/octet-stream'),
    });
  });
  return site;
}

/** The tablet goes dark for two hours, and every media link runs out. */
async function sleep(page: Page, server: FakeServer) {
  const show = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await show(true);
  await page.clock.fastForward('02:00:00');
  server.grant = 'second';
  return () => show(false);
}

test('pictures, sounds and animations work right after a long sleep', async ({ page, server }) => {
  server.sort({});
  await listenIn(page);
  await page.clock.install();
  const site = await publish(page);
  await signedIn(page);
  await page.goto(site + '#sort');
  const canvas = page.locator('#root .painting canvas');
  await expect(canvas).toBeVisible();
  const wake = await sleep(page, server);
  await wake();
  // The word that was open keeps moving, and the next one arrives whole.
  await expect(canvas).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('aria-label', 'A cat turns.');
  await headword(page).click();
  await expect(headword(page)).toHaveClass(/playing/);
  await expect(page.getByText('Sound unavailable.')).toHaveCount(0);
});

test('a picture and a sound asked for with an old link try again with a new one', async ({
  page,
  server,
}) => {
  server.sort({});
  await listenIn(page);
  await page.clock.install();
  await open(page, '#sort');
  await expect(headword(page)).toHaveAccessibleName('sunflower');
  const wake = await sleep(page, server);
  // The screen is on before the network is.
  server.down = true;
  await wake();
  await page.keyboard.press('ArrowRight');
  await expect(headword(page)).toHaveAccessibleName('cat');
  const loaded = () =>
    page.locator('#root .picture img').evaluate((img: HTMLImageElement) => img.naturalWidth > 0);
  expect(await loaded()).toBe(false);
  server.down = false;
  await expect.poll(loaded, { timeout: 15000 }).toBe(true);
  await headword(page).click();
  await expect(page.getByText('Sound unavailable.')).toHaveCount(0);
  const last = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.at(-1));
  await expect.poll(last).toContain('second');
});

test('the published site plays the painted animation through the media Worker', async ({
  page,
  server,
}) => {
  server.sort({});
  const site = await publish(page);
  await signedIn(page);
  await page.goto(site + '#sort');
  await expect(headword(page)).toHaveAccessibleName('sunflower');
  await expect(page.locator('#root .painting canvas')).toBeVisible();
  // The next word's animation is not built into the app. It comes with the media grant.
  await page.keyboard.press('ArrowRight');
  await expect(headword(page)).toHaveAccessibleName('cat');
  await expect(page.locator('#root .painting canvas')).toBeVisible();
  await expect(page.locator('#root .painting canvas')).toHaveAttribute(
    'aria-label',
    'A cat turns.',
  );
  // One of four poses becomes the still picture, so both must be drawn at one size.
  const [still, moving] = await page.evaluate(() =>
    ['img', 'canvas'].map(
      (name) => document.querySelector('#root .painting ' + name)?.getBoundingClientRect().height,
    ),
  );
  expect(still).toBeCloseTo(((moving ?? 0) * 414) / 512, 0);
  expect(server.asked).toContain('/session');
  expect(server.asked.some((path) => path.startsWith('/storage/v1/object/sign'))).toBe(false);
});
