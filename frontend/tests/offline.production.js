import { test, expect } from '@playwright/test';
test('installed production shell and downloaded practice work after offline reload', async ({
  page,
  context,
}) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: null, csrf: null }),
    }),
  );
  await page.goto('/app/practice');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByRole('button', { name: 'Download 10 questions' }).click();
  await expect(page.getByText('Ten checked questions saved on this device.')).toBeVisible();
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Use downloaded set' }).click();
  const problem = await page.locator('.practice-equation').innerText();
  const match = problem.match(/(\d+)x \+ (\d+) = (\d+)/);
  await page
    .getByLabel('Your answer', { exact: true })
    .fill(String((Number(match[3]) - Number(match[2])) / Number(match[1])));
  await page.getByRole('button', { name: 'Check answer', exact: false }).click();
  await expect(page.getByText('That’s it. You found your way.')).toBeVisible();
  const urls = await page.evaluate(async () => {
    const records = [];
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      records.push(...(await cache.keys()).map((request) => request.url));
    }
    return records;
  });
  expect(urls.some((url) => url.includes('/api/'))).toBe(false);
  await context.setOffline(false);
});
