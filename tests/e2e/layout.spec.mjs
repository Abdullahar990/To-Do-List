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

test('one bar holds the name, the menu and adding, lines up with the list and leaves the screen free', async ({ page }) => {
  await open(page, Array.from({ length: 30 }, (_, i) => task(`Task ${i}`)), { clock: 'fixed' });
  await expect(page.locator('.top .glass:not(.menu)')).toHaveCount(1);
  await expect(page.locator('header.topbar form#add')).toHaveCount(1);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const [bar, list, filter] = await Promise.all(['header', '#open', '#filters'].map((s) => page.locator(s).boundingBox()));
    expect(bar.height, `${width}px bar height`).toBeLessThanOrEqual(width >= 900 ? 62 : 120);
    const boxes = await Promise.all(['#task-text', '#due', '#priority', '#add button', '#options'].map((s) => page.locator(s).boundingBox()));
    const [text, due, priority, addButton, sort] = boxes;
    if (width >= 900) {
      expect(new Set(boxes.map((b) => Math.round(b.y + b.height / 2))).size, `${width}px one row`).toBe(1);
      expect([...boxes].sort((a, b) => a.x - b.x), `${width}px order`).toEqual(boxes);
      expect(bar.width, `${width}px container`).toBeGreaterThanOrEqual(840);
    } else {
      // two rows, the second from edge to edge: no hole under the icon or the name
      expect(Math.abs(due.x - bar.x - 8), `${width}px second row left`).toBeLessThan(1);
      expect(Math.abs(priority.x + priority.width - bar.x - bar.width + 8), `${width}px second row right`).toBeLessThan(1);
      expect(Math.abs(text.y - addButton.y) + Math.abs(sort.y - addButton.y), `${width}px first row`).toBeLessThan(1);
    }
    expect(Math.abs(bar.x - list.x), `${width}px left edges`).toBeLessThan(1);
    expect(Math.abs(bar.x + bar.width - list.x - list.width), `${width}px right edges`).toBeLessThan(1);
    expect(Math.abs(filter.x - list.x), `${width}px filter edge`).toBeLessThan(1);
    const above = await page.locator('.listhead').evaluate((el) => document.querySelector('#open').getBoundingClientRect().top - Math.max(...[...el.children].map((c) => c.getBoundingClientRect().bottom)));
    expect(above, `${width}px gap above the list`).toBeGreaterThanOrEqual(8);
    await page.evaluate(() => scrollTo({ top: 99999, behavior: 'instant' }));
    const last = await page.locator('.task').last().boundingBox();
    expect(last.y + last.height, `${width}px last row`).toBeLessThanOrEqual(640);
  }
});

test('the bar keeps two rows on the smallest phone with a wide font', async ({ page }) => {
  await open(page);
  await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: -.02em !important; }' });
  await page.setViewportSize({ width: 320, height: 640 });
  expect((await page.locator('header').boundingBox()).height).toBeLessThanOrEqual(120);
});

test('the ring around a task being edited stays off its due line', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Call the bank', exact: true }).click();
  const ring = await page.getByRole('textbox', { name: 'Edit task' }).evaluate((el) => parseFloat(getComputedStyle(el).outlineOffset) + parseFloat(getComputedStyle(el).outlineWidth));
  expect(ring).toBeLessThanOrEqual(0);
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
    await page.waitForTimeout(300); // the page's own clock stands still in these tests
    expect(await page.evaluate(() => window.moved)).toBeLessThan(0.02);
  });
}
