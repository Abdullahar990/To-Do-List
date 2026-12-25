import { add, expect, open, row, SAMPLE, saved, show, task, test, texts } from './fixtures.mjs';

test('add with Enter, with and without a date, and keep both after a reload', async ({ page }) => {
  await open(page, null);
  await expect(page.locator('#empty')).toContainText('No tasks yet');
  await expect(page.getByText('Tasks are saved only in this browser.')).toBeVisible();
  await add(page, 'No date here');
  await page.getByLabel('Due').selectOption('tomorrow');
  await page.getByLabel('Priority', { exact: true }).selectOption('high');
  await add(page, 'Dated');
  await expect(page.getByLabel('Due')).toHaveValue('');
  await expect(page.getByLabel('Priority', { exact: true })).toHaveValue('low');
  await page.reload();
  expect(await saved(page)).toEqual([task('No date here'), task('Dated', '2027-01-16T23:59', 'high')]);
  await expect(row(page, 'Dated')).toContainText('Tomorrow');
  await expect(row(page, 'Dated')).toContainText('High priority');
  await expect(page.locator('#count')).toHaveText('2 to do');
});

test('pick a date and time', async ({ page }) => {
  await open(page, []);
  await page.getByLabel('Due').selectOption('pick');
  await add(page, 'Waits for the date');
  expect(await saved(page)).toEqual([]);
  await page.getByLabel('Date and time').fill('2027-01-18T09:15');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(row(page, 'Waits for the date')).toContainText('In 3 days, 09:15');
  await expect(page.getByLabel('Date and time')).toBeHidden();
});

test('blank text adds nothing', async ({ page }) => {
  await open(page, []);
  await add(page, '   ');
  await expect(page.locator('.task')).toHaveCount(0);
});

test('old and malformed saved data loads safely', async ({ page }) => {
  await open(page, JSON.stringify([null, { text: 5 }, task('Old one', '2027-01-20T09:00', 'medium', true), task('bad date', 'soon')]));
  expect(await texts(page)).toEqual(['Old one']);
});

test('unreadable storage starts an empty list that still works', async ({ page }) => {
  await open(page, '{not json');
  await add(page, 'Fresh');
  expect(await saved(page)).toEqual([task('Fresh')]);
});

test('blocked storage still gives a working list', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem']) Storage.prototype[name] = () => { throw new DOMException('blocked'); };
  });
  await page.goto('/');
  await add(page, 'Kept until reload');
  await expect(page.locator('.task')).toHaveCount(1);
});

test('markup in a task is shown as text', async ({ page }) => {
  await open(page, [task('<img src=x onerror=alert(1)>')]);
  expect(await texts(page)).toEqual(['<img src=x onerror=alert(1)>']);
  await expect(page.locator('.list img')).toHaveCount(0);
});

test('order, filters and the line of numbers are right and remembered', async ({ page }) => {
  await open(page);
  expect(await texts(page, '#open')).toEqual(['Send the lab report', 'Call the bank', 'Buy printer paper', 'Return the library books', 'Book a haircut']);
  expect(await texts(page, '#done')).toEqual(['Water the plants']);
  await expect(page.locator('#count')).toHaveText('5 to do, 1 late');
  await expect(row(page, 'Send the lab report')).toContainText('2 days late');
  await show(page, 'Today');
  expect(await texts(page)).toEqual(['Call the bank']);
  await show(page, 'Late');
  expect(await texts(page)).toEqual(['Send the lab report']);
  await page.getByRole('button', { name: 'Sort and display' }).click();
  await page.getByLabel('Sort by priority').check();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Late' })).toHaveAttribute('aria-pressed', 'true');
  await show(page, 'All');
  expect(await texts(page, '#open')).toEqual(['Send the lab report', 'Call the bank', 'Buy printer paper', 'Return the library books', 'Book a haircut']);
  expect(await saved(page)).toEqual(SAMPLE);
});

test('each filter has its own empty sentence, and a new task is never added out of sight', async ({ page }) => {
  await open(page, [task('Someday')]);
  for (const [name, sentence] of [['Today', 'Nothing due today.'], ['Late', 'Nothing is late.'], ['Done', 'Nothing done yet.']]) {
    await show(page, name);
    await expect(page.locator('#empty')).toHaveText(sentence);
  }
  await add(page, 'Visible');
  await expect(row(page, 'Visible')).toBeVisible();
  await expect(page.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
});

test('completing moves the task to Done and back', async ({ page }) => {
  await open(page);
  await page.getByRole('checkbox', { name: 'Mark "Call the bank" as done' }).check();
  await page.clock.runFor(500);
  expect(await texts(page, '#done')).toContain('Call the bank');
  expect((await saved(page))[1].completed).toBe(true);
  await page.getByRole('checkbox', { name: 'Mark "Call the bank" as done' }).uncheck();
  await page.clock.runFor(500);
  expect(await texts(page, '#open')).toContain('Call the bank');
});

test('edit in place: Enter saves, Escape cancels, empty keeps the old text', async ({ page }) => {
  await open(page);
  const field = page.getByRole('textbox', { name: 'Edit task' });
  await page.getByRole('button', { name: 'Book a haircut', exact: true }).focus();
  await page.keyboard.press('Enter');
  await field.fill('Book a dentist');
  await page.keyboard.press('Escape');
  await expect(row(page, 'Book a haircut')).toBeVisible();
  await page.getByRole('button', { name: 'Book a haircut', exact: true }).click();
  await field.fill('  ');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Book a haircut')).toBeVisible();
  await page.getByRole('button', { name: 'Book a haircut', exact: true }).click();
  await field.fill('Book a dentist');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Book a dentist', exact: true })).toBeFocused();
  expect((await saved(page))[3].text).toBe('Book a dentist');
});

test('undo puts a deleted task back in its exact place, by keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Delete "Call the bank"' }).focus();
  await page.keyboard.press('Enter');
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeFocused();
  await page.clock.runFor(60_000);
  await expect(undo).toBeVisible(); // it waits while focused
  await page.keyboard.press('Enter');
  expect(await saved(page)).toEqual(SAMPLE);
  await expect(page.getByRole('button', { name: 'Delete "Call the bank"' })).toBeFocused();
});

test('the undo toast stays 6 seconds, waits under the pointer, then goes', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Delete "Call the bank"' }).click();
  const undo = page.getByRole('button', { name: 'Undo' });
  await page.clock.runFor(6000);
  await expect(undo).toBeVisible();
  await undo.hover();
  await page.clock.runFor(30_000);
  await expect(undo).toBeVisible();
  await page.mouse.move(0, 300);
  await page.clock.runFor(7000);
  await expect(undo).toBeHidden();
  expect(await saved(page)).toHaveLength(SAMPLE.length - 1);
});

test('two tabs: neither loses the other\'s changes', async ({ page, context }) => {
  await open(page, [task('Shared')]);
  const other = await context.newPage();
  await other.goto('/');
  await add(other, 'From the second tab');
  await expect(row(page, 'From the second tab')).toBeVisible();
  await add(page, 'From the first tab');
  await expect(row(other, 'From the first tab')).toBeVisible();
  expect((await saved(page)).map((t) => t.text)).toEqual(['Shared', 'From the second tab', 'From the first tab']);
});

test('two tabs: an open edit survives a change elsewhere, even a delete', async ({ page, context }) => {
  await open(page, [task('Mine'), task('Other')]);
  const other = await context.newPage();
  await other.goto('/');
  await page.getByRole('button', { name: 'Mine', exact: true }).click();
  const field = page.getByRole('textbox', { name: 'Edit task' });
  await field.fill('Mine, edited');
  await add(other, 'Third');
  await expect(row(page, 'Third')).toBeVisible();
  await expect(field).toHaveValue('Mine, edited');
  await expect(field).toBeFocused();
  await other.getByRole('button', { name: 'Delete "Mine"' }).click();
  await expect(row(page, 'Mine, edited')).toBeVisible();
  expect((await saved(page)).map((t) => t.text)).toEqual(['Other', 'Third', 'Mine, edited']);
});

test('the countdown updates once a minute, then every second', async ({ page }) => {
  await open(page, [task('Soon', '2027-01-15T12:03')]);
  const due = row(page, 'Soon').locator('.due');
  await expect(due).toHaveText('Today, 12:03, in 3 min');
  await page.clock.runFor(60_100);
  await expect(due).toHaveText('Today, 12:03, in 2 min');
  await page.clock.runFor(90_000);
  await expect(due).toContainText(/in (29|30) sec/);
  await page.clock.runFor(31_000);
  await expect(due).toHaveText('Late since 12:03');
});

test('across midnight: today becomes late, tomorrow becomes today', async ({ page }) => {
  await open(page, [task('Tonight', '2027-01-15T23:59'), task('Next', '2027-01-16T23:59')], { at: new Date('2027-01-15T23:58:00Z') });
  await expect(row(page, 'Tonight')).toContainText('Today, in 1 min');
  await page.clock.runFor(150_000);
  await expect(row(page, 'Tonight')).toContainText('1 day late');
  await expect(row(page, 'Next').locator('.due')).toHaveText('Today');
});

test('across the clock change: tomorrow is still one day away', async ({ page }) => {
  await open(page, [], { at: new Date('2027-03-27T23:30:00Z') });
  await page.getByLabel('Due').selectOption('tomorrow');
  await add(page, 'Spring');
  await expect(row(page, 'Spring').locator('.due')).toHaveText('Tomorrow');
  await page.clock.runFor(3_600_000); // to 00:30 on the night the clocks move
  await expect(row(page, 'Spring').locator('.due')).toHaveText('Today');
});

test('the security policy is sent', async ({ page }) => {
  const response = await page.goto('/');
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
});

test('a row names its priority only when it is medium or high, or while editing', async ({ page }) => {
  await open(page);
  await expect(row(page, 'Send the lab report').locator('.priority')).toBeVisible();
  await expect(row(page, 'Call the bank').locator('.priority')).toBeVisible();
  const low = row(page, 'Book a haircut').locator('.priority');
  await expect(low).toBeHidden();
  await page.getByRole('button', { name: 'Book a haircut', exact: true }).click();
  await expect(page.locator('.task:has(.edit) .priority')).toHaveText('Low priority');
  await expect(page.locator('.task:has(.edit) .priority')).toBeVisible();
});

test('the filter heads the list, after the bar, at every width', async ({ page }) => {
  await open(page);
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const [bar, filter, first] = await Promise.all(['header', '#filters', '#open'].map((s) => page.locator(s).boundingBox()));
    expect(filter.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(first.y).toBeGreaterThanOrEqual(filter.y + filter.height);
  }
  await page.getByRole('button', { name: 'Sort and display' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'All', exact: true })).toBeFocused();
  await show(page, 'Late');
  await expect(page.locator('.task')).toHaveCount(1);
});

test('the empty first screen offers one way to start', async ({ page }) => {
  await open(page, []);
  await expect(page.locator('#empty h2')).toHaveText('No tasks yet');
  await page.getByRole('button', { name: 'Write your first task' }).click();
  await expect(page.getByLabel('Task', { exact: true })).toBeFocused();
});

test('no filter without tasks: it comes with the first and goes with the last, and focus stays sensible', async ({ page }) => {
  await open(page, []);
  const filter = page.locator('#filters');
  const box = page.getByLabel('Task', { exact: true });
  await expect(filter).toBeHidden();
  await add(page, 'First');
  await expect(filter).toBeVisible();
  await expect(box).toBeFocused();
  await expect.poll(async () => (await page.locator('#filters .thumb').boundingBox()).width).toBeGreaterThan(40);
  await show(page, 'Late');
  await show(page, 'All');
  await page.getByRole('button', { name: 'Delete "First"' }).click();
  await expect(filter).toBeHidden();
  await expect(box).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(filter).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete "First"' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
});

test('a remembered filter cannot hide the first screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('filter', 'late'));
  await open(page, []);
  await expect(page.locator('#empty h2')).toHaveText('No tasks yet');
  await expect(page.locator('#filters')).toBeHidden();
});

test('a list that is all done says so, above the done tasks', async ({ page }) => {
  await open(page, [task('Only one')]);
  await expect(page.locator('#empty')).toBeHidden();
  await page.getByRole('checkbox', { name: 'Mark "Only one" as done' }).check();
  await page.clock.runFor(500);
  await expect(page.locator('#empty h2')).toHaveText('All done');
  // said once on screen; screen readers still hear the count
  await expect(page.locator('#count')).toHaveText('Nothing to do');
  expect((await page.locator('#count').boundingBox()).width).toBeLessThanOrEqual(1);
  await expect(page.locator('#done .task')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add another task' }).click();
  await expect(page.getByLabel('Task', { exact: true })).toBeFocused();
});

test('an unknown address gets a page with a way back', async ({ page }) => {
  const response = await page.request.get('/nothing-here');
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain('href="/"');
});

test('on a 390 px phone the countdown and the priority share one line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, [task('Call', '2027-01-15T12:25', 'medium')]);
  const [due, priority] = await Promise.all(['.due', '.priority'].map((part) => row(page, 'Call').locator(part).boundingBox()));
  expect(priority.y).toBe(due.y);
});

test('the selected thumb sits inside the filter track', async ({ page }) => {
  await open(page);
  const [track, thumb] = await Promise.all(['#filters', '#filters .thumb'].map((s) => page.locator(s).boundingBox()));
  expect(thumb.y).toBeGreaterThanOrEqual(track.y);
  expect(thumb.y + thumb.height).toBeLessThanOrEqual(track.y + track.height);
});

test('Escape while typing keeps the text, the focus and Undo', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Delete "Call the bank"' }).click();
  const box = page.getByLabel('Task', { exact: true });
  await box.fill('Half a tho');
  await page.keyboard.press('Escape');
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('Half a tho');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, 'Call the bank')).toBeVisible();
});

test('focus stays in the Done list after a deletion there', async ({ page }) => {
  await open(page, [task('Open one'), task('First done', '', 'low', true), task('Second done', '', 'low', true)]);
  await page.getByRole('button', { name: 'Delete "First done"' }).click();
  await expect(page.getByRole('button', { name: 'Delete "Second done"' })).toBeFocused();
});

test('Undo in a view that hides the task leaves the focus in the task field', async ({ page }) => {
  await open(page, [task('Open one'), task('Stays')]);
  await page.getByRole('button', { name: 'Delete "Open one"' }).click();
  await show(page, 'Done');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByLabel('Task', { exact: true })).toBeFocused();
});
