import { expect, open, SAMPLE, test } from './fixtures.mjs';

test.use({ bypassCSP: true });

for (const colorScheme of ['light', 'dark']) {
  test(`@screens ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`${name}-${colorScheme}.png`);
    };
    await open(page, [...SAMPLE, ...SAMPLE.map((t) => ({ ...t, text: `${t.text} again` }))], { clock: 'fixed' });
    await shot('list');
    await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
    await shot('scrolled');
    await page.getByRole('button', { name: /^Delete/ }).nth(3).click();
    await shot('toast');
    await page.getByRole('button', { name: 'Sort and display' }).click();
    await shot('menu');
  });
}
