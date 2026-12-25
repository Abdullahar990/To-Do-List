// Pictures of every screen and state, for a person to look at. Run: TOUR=/some/folder npx playwright test tour --project=chromium-1440
import { add, open, SAMPLE, show, task, test } from './fixtures.mjs';

const OUT = process.env.TOUR;
test.skip(!OUT, 'set TOUR to a folder');
test.skip(({ viewport }) => viewport.width < 700, 'sets its own widths');
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }, bypassCSP: true });
// The not-found state answers 404 on purpose.
test.use({ healthy: [async ({}, provide) => { await provide(); }, { auto: true }] });

const SIZES = [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const LONG = [task('Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(3), '2027-01-02T10:00', 'high'),
  task('A very long task with many ordinary words that has to wrap over several lines on a small phone screen', '2027-03-20T18:45', 'medium'), ...SAMPLE];
const MANY = Array.from({ length: 24 }, (_, i) => task(`Task number ${i + 1}`, i % 3 ? '' : '2027-01-18T23:59', ['low', 'medium', 'high'][i % 3], i > 19));
const down = (page, y = 1e6) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
const click = (page, name) => page.getByRole('button', { name }).first().click();

const STATES = {
  empty: [[]],
  'empty-typing': [[], (page) => page.getByLabel('Task', { exact: true }).fill('Ring the dentist about the appointment next week please')],
  'empty-today': [[task('Someday')], (page) => show(page, 'Today')],
  'empty-late': [SAMPLE.slice(1), (page) => show(page, 'Late')],
  'empty-done': [[task('Someday')], (page) => show(page, 'Done')],
  'empty-pick': [[], (page) => page.getByLabel('Due').selectOption('pick')],
  'empty-menu': [[], (page) => click(page, 'Sort and display')],
  'all-done': [[task('Water the plants', '', 'low', true), task('Call the bank', '', 'low', true)]],
  one: [[task('Call the bank')]],
  list: [SAMPLE],
  'list-today': [SAMPLE, (page) => show(page, 'Today')],
  'list-done': [SAMPLE, (page) => show(page, 'Done')],
  long: [LONG],
  many: [MANY, (page) => down(page, 300)],
  'many-bottom': [MANY, down],
  menu: [LONG, (page) => click(page, 'Sort and display')],
  'menu-scrolled': [MANY, async (page) => { await down(page, 300); await click(page, 'Sort and display'); }],
  toast: [SAMPLE, (page) => click(page, /^Delete/)],
  'toast-empty': [[task('Call the bank')], (page) => click(page, /^Delete/)],
  editing: [SAMPLE, (page) => click(page, 'Call the bank')],
  pick: [SAMPLE, (page) => page.getByLabel('Due').selectOption('pick')],
  added: [[], (page) => add(page, 'First task')],
  'not-found': [[], (page) => page.goto('/nothing-here').catch(() => {})],
};

test('tour', async ({ browser }) => {
  test.setTimeout(900_000);
  for (const colorScheme of ['light', 'dark']) {
    for (const [width, height] of SIZES) {
      for (const [name, [tasks, act]] of Object.entries(STATES)) {
        const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: 'reduce', timezoneId: 'Europe/London', bypassCSP: true, baseURL: 'http://127.0.0.1:3490' });
        const page = await context.newPage();
        await open(page, tasks, { clock: 'fixed' });
        await page.evaluate(() => document.fonts.ready);
        await act?.(page);
        await page.waitForTimeout(120);
        await page.screenshot({ path: `${OUT}/${name}__${width}-${colorScheme}.png` });
        await context.close();
      }
    }
  }
});
