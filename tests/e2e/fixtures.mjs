import { expect, test as base } from '@playwright/test';
import { watch } from '../checks.mjs';

export { expect };

// A fixed day and time zone, and every test fails on console errors and failed requests.
export const NOW = new Date('2027-01-15T12:00:00Z');
export const test = base.extend({
  timezoneId: 'Europe/London',
  healthy: [async ({ page }, provide) => {
    const check = watch(page);
    await provide();
    check();
  }, { auto: true }],
});

export const task = (text, dueDate = '', priority = 'low', completed = false) => ({ text, priority, dueDate, completed });
export const SAMPLE = [
  task('Send the lab report', '2027-01-13T17:00', 'high'),
  task('Call the bank', '2027-01-15T17:00', 'medium'),
  task('Buy printer paper', '2027-01-16T23:59'),
  task('Book a haircut'),
  task('Return the library books', '2027-01-18T23:59'),
  task('Water the plants', '2027-01-14T23:59', 'low', true),
];

/** Opens the app at NOW with these tasks already saved (only on the first load). */
export async function open(page, tasks = SAMPLE, { clock = 'install', at = NOW } = {}) {
  if (clock === 'install') {
    await page.clock.install({ time: new Date(at.getTime() - 60_000) });
    await page.clock.pauseAt(at);
  } else await page.clock.setFixedTime(at);
  await page.addInitScript((value) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    if (value !== null) localStorage.setItem('tasks', value);
  }, tasks === null ? null : typeof tasks === 'string' ? tasks : JSON.stringify(tasks));
  await page.goto('/');
}

export const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tasks')));
export const row = (page, text) => page.locator('.task').filter({ has: page.getByRole('button', { name: `Delete "${text}"` }) });
export const show = (page, name) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name }).click();
export const texts = (page, list = '.list') => page.locator(`${list} .task .text`).allTextContents();
export const add = async (page, text) => {
  await page.getByLabel('Task', { exact: true }).fill(text);
  await page.getByLabel('Task', { exact: true }).press('Enter');
};
