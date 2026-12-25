import { expectAccessible, expectLayout, expectLinks, expectTouchTargets, WIDTHS } from '../checks.mjs';
import { expect, open, SAMPLE, task, test } from './fixtures.mjs';

test.use({ bypassCSP: true });
test.skip(({ viewport }) => viewport.width < 700, 'sets its own widths');

const LONG = [task('Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(3), '2027-01-02T10:00', 'high'),
  task('A very long task with many ordinary words that has to wrap over several lines on a small phone screen', '2027-03-20T18:45', 'medium'), ...SAMPLE];
const press = (name) => (page) => page.getByRole('button', { name }).first().click();
const SCREENS = {
  list: [LONG],
  empty: [[]],
  menu: [LONG, press('Sort and display')],
  toast: [LONG, press(/^Delete/)],
  editing: [LONG, (page) => page.getByRole('button', { name: 'Call the bank', exact: true }).click()],
  'date picker': [LONG, (page) => page.getByLabel('Due').selectOption('pick')],
};

for (const [name, [tasks, act]] of Object.entries(SCREENS)) {
  test(`${name}: layout at every width, touch targets, axe`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, tasks, { clock: 'fixed' });
    await act?.(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await expectLayout(page);
      await expectTouchTargets(page);
    }
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await expectAccessible(page);
    }
  });
}

test('the floating bars keep their gap while the list scrolls', async ({ page }) => {
  await open(page, Array.from({ length: 30 }, (_, i) => task(`Task ${i}`)), { clock: 'fixed' });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 700 });
    for (const y of [0, 300, 99999]) {
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
      const header = await page.locator('header').boundingBox();
      const below = await page.locator(width < 700 ? '#filters' : 'form.add').boundingBox();
      expect(below.y - header.y - header.height, `${width}px at ${y}`).toBeGreaterThanOrEqual(10);
    }
  }
  const last = await page.locator('.task').last().boundingBox();
  await page.setViewportSize({ width: 390, height: 700 });
  await page.evaluate(() => scrollTo({ top: 99999, behavior: 'instant' }));
  const bar = await page.locator('form.add').boundingBox();
  const row = await page.locator('.task').last().boundingBox();
  expect(last && row.y + row.height).toBeLessThanOrEqual(bar.y);
});

test('links and images answer', async ({ page, request }) => {
  await open(page);
  await expectLinks(page, request);
  expect((await request.get('/og.png')).status()).toBe(200);
});

for (const [name, tasks] of [['an empty list', []], ['three tasks', SAMPLE.slice(0, 3)]]) {
  test(`nothing moves while a page with ${name} loads on a phone`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium reports layout shifts');
    await page.setViewportSize({ width: 412, height: 823 });
    await page.route('**/script.js', async (route) => { await new Promise((done) => setTimeout(done, 500)); await route.continue(); });
    await page.addInitScript(() => {
      window.moved = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page, tasks);
    await expect(page.locator('footer')).toBeVisible();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await page.evaluate(() => window.moved)).toBeLessThan(0.02);
  });
}
