import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { user: null, csrf: null } }),
  );
});

for (const theme of ['light', 'dark']) {
  test(`${theme} public and auth pages share a readable background and original logo`, async ({
    page,
  }, testInfo) => {
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    for (const path of ['/', '/signin', '/privacy', '/help']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('body')).toHaveCSS(
        'background-color',
        theme === 'dark' ? 'rgb(25, 18, 20)' : 'rgb(251, 246, 243)',
      );
      const logo = page.locator('.brand-logo:visible').first();
      await expect(logo).toBeVisible();
      await expect(logo).toHaveAttribute('src', /snapsolveLogo/);
      await expect
        .poll(() => logo.evaluate((image) => image.complete && image.naturalWidth > 0))
        .toBe(true);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, `${theme} ${path}`).toEqual([]);
      if (path === '/' || path === '/signin') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: `../docs/screenshots/${path === '/' ? 'home' : 'signin'}-${theme}-${testInfo.project.name}.png`,
          fullPage: true,
        });
      }
    }
  });
}

test('route loading shows the original logo, real animation and reduced-motion support', async ({
  page,
}, testInfo) => {
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/src/app/PublicPages.jsx*', async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: 'One step closer to clarity.' })).toBeVisible();
    await expect(page.locator('.loading-logo')).toBeVisible();
    await expect(page.locator('.loading-orbit')).toHaveCSS('animation-name', 'loading-orbit');
    await page.screenshot({
      path: `../docs/screenshots/loading-${testInfo.project.name}.png`,
      fullPage: true,
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.loading-orbit')).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.loading-track span')).toHaveCSS('animation-name', 'none');
  } finally {
    release();
  }
  await expect(page.getByRole('heading', { name: /A little less stuck/ })).toBeVisible();
});
