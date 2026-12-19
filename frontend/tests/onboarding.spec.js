import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function account(page, { guest = false, status = 'new', failSave = false } = {}) {
  const user = guest
    ? null
    : {
        id: 'onboarding-user',
        name: 'Sam',
        username: 'Sam',
        email: 'sam@example.test',
        preferences: { onboarded: true, onboarding: { version: 1, status, step: 0 } },
      };
  const saves = [];
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body = {};
    if (path === '/api/auth/me') body = { user, csrf: 'fixture-csrf' };
    if (path === '/api/main/artifacts') body = { items: [] };
    if (path === '/api/main/reviews') body = [];
    if (path === '/api/main/settings' && route.request().method() === 'PATCH') {
      if (failSave)
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Temporarily unavailable' } }),
        });
      const preferences = route.request().postDataJSON().preferences;
      Object.assign(user.preferences, preferences);
      saves.push(preferences);
      body = { user };
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
  return saves;
}

test('new learner can resume, complete and replay the welcome tour', async ({ page }, testInfo) => {
  const saves = await account(page);
  await page.goto('/app/capture');
  const tour = page.getByRole('dialog', { name: 'Welcome to SnapSolve' });
  await expect(tour).toBeVisible();
  await expect(tour.getByRole('status')).toHaveText('Step 1 of 5');
  await expect(tour.getByRole('button', { name: 'Next step' })).toBeInViewport();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: '../docs/screenshots/onboarding-' + testInfo.project.name + '.png',
    fullPage: true,
  });
  await tour.getByRole('button', { name: 'Next step' }).click();
  await page.reload();
  await expect(tour.getByRole('status')).toHaveText('Step 2 of 5');
  await tour.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(tour.getByRole('status')).toHaveText('Step 1 of 5');
  await tour.getByRole('button', { name: /Go to step 5:/ }).click();
  await tour.getByRole('button', { name: 'Finish tour' }).click();
  await expect(tour).toHaveCount(0);
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0].onboarding.status).toBe('completed');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Page help' })).toBeVisible();
  await expect(tour).toHaveCount(0);
  await page.goto('/app/settings');
  await page.getByRole('link', { name: 'Replay welcome tour' }).click();
  await expect(tour).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
  await expect.poll(() => saves.length).toBe(2);
  expect(saves[1].onboarding.status).toBe('completed');
});

test('tour dismissal survives a failed account sync without blocking the workspace', async ({
  page,
}) => {
  await account(page, { failSave: true });
  await page.goto('/app/capture');
  await page.getByRole('button', { name: 'Maybe later' }).click();
  await expect(
    page.getByText('Your tour choice is saved on this device.', { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Page help' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Page help' }).click();
  await expect(page.getByRole('dialog', { name: 'About Capture' })).toBeVisible();
  await page.getByRole('dialog').getByRole('link').click();
  await expect(page.locator('#guide-capture')).toBeInViewport();
});

test('permanent guide explains every feature and supports guests, search and categories', async ({
  page,
}, testInfo) => {
  await account(page, { guest: true });
  await page.goto('/app/guide');
  await expect(page.locator('.guide-feature')).toHaveCount(18);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByText('How to use Capture', { exact: true }).click();
  await expect(page.locator('#guide-capture details')).toHaveAttribute('open', '');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: '../docs/screenshots/study-guide-' + testInfo.project.name + '.png',
    fullPage: true,
  });
  expect(await page.locator('body').evaluate((node) => node.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByLabel('Find a page or feature').fill('Writing feedback');
  await expect(page.locator('.guide-feature')).toHaveCount(1);
  await page.getByLabel('Find a page or feature').fill('');
  await page
    .getByRole('group', { name: 'Feature categories' })
    .getByRole('button', { name: 'Account', exact: true })
    .click();
  await expect(page.locator('.guide-feature')).toHaveCount(3);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Start quick tour' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page.locator('.tour-step')).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: 'Maybe later' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('existing learners are not forced into a new signup tour', async ({ page }) => {
  await account(page, { status: 'completed' });
  await page.goto('/app/capture');
  await expect(page.getByRole('button', { name: 'Page help' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
