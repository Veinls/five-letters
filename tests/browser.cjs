/* Optional browser verification. Playwright is a development-only external tool. */
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://127.0.0.1:4173';

(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];

  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) {
      errors.push(`${r.status()} ${r.url()}`);
    }
  });
  const cdp = await context.newCDPSession(page);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('five-letters.v1')));

  async function seed(answer = 'арбуз', stats = null) {
    await page.evaluate(
      ({ answer, stats }) => {
        localStorage.setItem(
          'five-letters.v1',
          JSON.stringify({
            version: 1,
            game: { answer, guesses: [], draft: '' },
            stats: stats || {
              wins: 0,
              losses: 0,
              streak: 0,
              best: 0,
              distribution: [0, 0, 0, 0, 0, 0],
            },
          }),
        );
      },
      { answer, stats },
    );
    await page.reload();
  }

  async function type(word) {
    for (const letter of word) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: letter, text: letter });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter });
    }
  }

  async function submit(word) {
    await type(word);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(30);
  }

  await page.goto(url);
  assert.equal(await page.locator('.tile').count(), 30);
  assert.equal(await page.locator('.key').count(), 35);
  await seed();
  await submit('ааааа');
  assert.equal((await stored()).game.guesses.length, 0);
  assert.match(await page.locator('#message').textContent(), /нет этого слова/);

  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Backspace');
  }

  await submit('арб');
  assert.equal((await stored()).game.guesses.length, 0);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await submit('озеро');
  assert.equal((await stored()).game.guesses.length, 1);
  await submit('озеро');
  assert.equal((await stored()).game.guesses.length, 1);

  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Backspace');
  }

  await type('ва');
  await page.reload();
  assert.equal((await stored()).game.draft, 'ва');
  assert.equal(await page.locator('.row.active .filled').count(), 2);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.getByRole('button', { name: /^Буква А(?:$|:)/ }).click();
  await page.getByRole('button', { name: /^Буква Р(?:$|:)/ }).click();
  await page.getByRole('button', { name: /^Буква Б(?:$|:)/ }).click();
  await page.getByRole('button', { name: /^Буква У/ }).click();
  await page.getByRole('button', { name: /^Буква З(?:$|:)/ }).click();
  await page.getByRole('button', { name: 'Проверить слово' }).click();
  await page.waitForTimeout(40);
  assert.equal((await stored()).stats.wins, 1);
  assert(!(await page.locator('#restart').isVisible()));
  assert.equal((await stored()).stats.distribution[1], 1);
  assert.equal(await page.locator('.row').nth(1).locator('.correct').count(), 5);
  await page.reload();
  assert.equal((await stored()).stats.wins, 1);
  await page.getByRole('button', { name: 'Ещё одно слово' }).click();
  assert.notEqual((await stored()).game.answer, 'арбуз');
  assert.equal((await stored()).stats.streak, 1);
  assert(!(await page.locator('#result').isVisible()));
  assert(await page.locator('#restart').isVisible());
  await seed('арбуз', (await stored()).stats);

  for (const word of ['озеро', 'город', 'ветер', 'холст', 'книга', 'трава']) {
    await submit(word);
  }

  assert.equal((await stored()).stats.losses, 1);
  assert.equal((await stored()).stats.streak, 0);
  assert.match(await page.locator('#message').textContent(), /АРБУЗ/);
  await seed();
  await submit('озеро');
  await page.locator('#restart').click();
  await page.locator('#cancel-restart').click();
  assert.equal((await stored()).game.guesses.length, 1);
  await page.locator('#restart').click();
  await page.locator('#confirm-restart').click();
  assert.equal((await stored()).stats.losses, 1);
  assert.equal((await stored()).game.guesses.length, 0);
  await seed('ванна');
  await submit('банан');
  assert.equal(await page.locator('.row').first().locator('.correct').count(), 2);
  assert.equal(await page.locator('.row').first().locator('.present').count(), 2);
  assert(
    await page
      .getByRole('button', { name: 'Буква А: на своём месте', exact: true })
      .evaluate((el) => el.classList.contains('correct')),
  );
  await seed('актёр');
  await submit('актёр');
  assert.equal((await stored()).stats.wins, 1);
  await page.locator('#help-button').click();
  assert(await page.locator('dialog').isVisible());
  await page.keyboard.press('Escape');
  assert(!(await page.locator('dialog').isVisible()));
  await page.locator('#stats-button').click();
  assert.equal(await page.locator('.stat').count(), 6);
  await page.keyboard.press('Escape');
  await page.locator('#theme-button').click();
  const theme = await page.locator('html').getAttribute('data-theme');

  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);

  // Every required desktop size fits horizontally; the board remains visible at narrow widths.
  for (const [width, height] of [
    [1440, 1000],
    [1280, 800],
    [1024, 768],
    [850, 768],
    [390, 844],
    [320, 700],
  ]) {
    await page.setViewportSize({ width, height });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `overflow at ${width}`,
    );
    const rect = await page.locator('#board').boundingBox();

    assert(rect.x >= 0 && rect.x + rect.width <= width);
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed();
  await submit('озеро');
  await type('кни');

  if ((await page.locator('html').getAttribute('data-theme')) !== 'light') {
    await page.locator('#theme-button').click();
  }

  await page.screenshot({ path: '/tmp/fiveletters-light.png', fullPage: true });

  if ((await page.locator('html').getAttribute('data-theme')) !== 'dark') {
    await page.locator('#theme-button').click();
  }

  await page.screenshot({ path: '/tmp/fiveletters-dark.png', fullPage: true });
  // Corrupt local data must recover without crashing.
  await page.evaluate(() => localStorage.setItem('five-letters.v1', '{broken'));
  await page.reload();
  assert.equal((await stored()).game.guesses.length, 0);
  assert.equal((await stored()).stats.wins, 0);
  // Normal animation locks input and cannot count a win twice.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed();
  await type('арбуз');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await type('о');
  await page.waitForTimeout(1000);
  assert.equal((await stored()).stats.wins, 1);
  assert.equal((await stored()).game.guesses.length, 1);
  // Unavailable storage still permits a complete game.
  const blocked = await context.newPage();

  await blocked.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('blocked');
    };
  });
  await blocked.goto(url);
  assert.equal(await blocked.locator('.tile').count(), 30);
  assert(await blocked.locator('.storage-note').isVisible());
  assert.deepEqual(errors, []);
  console.log(
    'PASS: input, dictionary, duplicates, win/loss, persistence, statistics, restart, Ё, dialogs, themes, 6 viewport sizes, animation lock, corrupt/blocked storage. No browser errors.',
  );
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
