import { expectBlur, expectGlassContrast, expectScrollbars, withoutBackdropFilter } from '../checks.mjs';
import { add, expect, open, test } from './fixtures.mjs';

test.use({ bypassCSP: true }); // the measuring helpers add their own styles

for (const colorScheme of ['light', 'dark']) {
  test(`${colorScheme}: text keeps its contrast on the bars, menu and toast`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page, undefined, { clock: 'fixed' });
    await expectGlassContrast(page, 'header.topbar');
    await page.getByRole('button', { name: 'Delete "Call the bank"' }).focus();
    await page.keyboard.press('Enter');
    await expectGlassContrast(page, '.toast');
    await page.getByRole('button', { name: 'Sort and display' }).click();
    await expectGlassContrast(page, '#menu');
  });
}

test('keyboard: the menu takes focus and Esc gives it back', async ({ page }) => {
  await open(page);
  const button = page.getByRole('button', { name: 'Sort and display' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Sort by date')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(page.locator('#menu')).toBeHidden();
});

test('the theme switch is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  await page.getByRole('button', { name: 'Sort and display' }).click();
  await page.getByRole('switch', { name: 'Dark appearance' }).check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

const solid = (page) => page.locator('header').evaluate((el) => {
  const s = getComputedStyle(el);
  return s.backdropFilter === 'none' || s.webkitBackdropFilter === 'none';
});

for (const [name, setup, isSolid] of [
  ['reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' }), false],
  ['more contrast', (page) => page.emulateMedia({ contrast: 'more' }), true],
  ['forced colours', (page) => page.emulateMedia({ forcedColors: 'active' }), false],
  ['no backdrop-filter', withoutBackdropFilter, true],
]) {
  test(`${name}: the list still works`, async ({ page }) => {
    await setup(page);
    await open(page, []);
    await add(page, 'Works');
    await page.getByRole('checkbox', { name: 'Mark "Works" as done' }).check();
    await page.clock.runFor(500);
    await expect(page.locator('#done .task')).toHaveCount(1);
    if (isSolid) expect(await solid(page)).toBe(true);
  });
}

for (const colorScheme of ['light', 'dark']) {
  test(`${colorScheme}: the glass still blurs when the lens cannot draw`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page, undefined, { clock: 'fixed' });
    await expectBlur(page, 'header.topbar');
    await page.getByRole('button', { name: 'Delete "Call the bank"' }).click();
    await expectBlur(page, '.toast');
    await page.getByRole('button', { name: 'Sort and display' }).click();
    await expectBlur(page, '#menu');
  });
}

test('no raw scrollbars', async ({ page }) => {
  await open(page, undefined, { clock: 'fixed' });
  for (const [width, height] of [[390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await expectScrollbars(page);
  }
  await page.getByRole('button', { name: 'Sort and display' }).click();
  await expectScrollbars(page);
});
