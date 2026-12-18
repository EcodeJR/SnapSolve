import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const response = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
test('guest drafts survive refresh and stay separate across tools', async ({ page }) => {
  await page.goto('/app/writing');
  await page.getByLabel('Your original writing').fill('A draft I want to keep.');
  await page.goto('/app/tutor');
  await page.getByLabel('Your message').fill('Why do we balance both sides?');
  await page.goto('/app/writing');
  await expect(page.getByLabel('Your original writing')).toHaveValue('A draft I want to keep.');
  await page.reload();
  await expect(page.getByLabel('Your original writing')).toHaveValue('A draft I want to keep.');
  await page.goto('/app/tutor');
  await expect(page.getByLabel('Your message')).toHaveValue('Why do we balance both sides?');
});
test('reopened model Markdown blocks HTML and unsafe links while displaying math', async ({
  page,
}) => {
  const record = {
    _id: '111111111111111111111111',
    kind: 'problem',
    payload: {
      problem: '2x=4',
      verification: 'checked',
      hints: ['Think first', 'Try a step'],
      answer: 'x=2',
      explanation: '<img src=x onerror="window.injected=true"> [bad](javascript:alert(1)) $x=2$',
      steps: [],
    },
  };
  await page.route('**/api/main/artifacts/*', (route) => response(route, record));
  await page.goto('/app/problems/' + record._id);
  await page.getByRole('button', { name: 'Reveal explanation' }).click();
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await expect(page.locator('.math-content img')).toHaveCount(0);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(page.locator('.katex').first()).toBeVisible();
});
test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) => response(route, { user: null, csrf: null }));
});
test('home offers a working sample and accessible landmarks', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('A little less stuck');
  await page.getByRole('button', { name: 'Give me a hint' }).click();
  await expect(page.getByText('Subtract 7 from both sides. You’ll get')).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: '../docs/screenshots/home-' + testInfo.project.name + '.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Try a sample problem' }).click();
  await expect(page.getByRole('heading', { name: 'Your working' })).toBeVisible();
});
test('capture sample progressively reveals guidance without a provider', async ({
  page,
}, testInfo) => {
  await page.goto('/app/capture?sample=1');
  await expect(page.getByText('x = 5', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Give me a hint' }).click();
  await expect(page.getByText('What would undo adding 7?')).toBeVisible();
  await page.getByLabel('What would you try next?').fill('x = 5');
  await page.getByRole('button', { name: 'Check my working' }).click();
  await expect(page.getByText('That keeps the balance.')).toBeVisible();
  await page.getByRole('button', { name: 'Reveal explanation' }).click();
  await expect(page.getByText('FINAL ANSWER')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: '../docs/screenshots/problem-' + testInfo.project.name + '.png',
    fullPage: true,
  });
  await expect(page.locator('body')).toHaveJSProperty(
    'scrollWidth',
    await page.locator('body').evaluate((node) => node.clientWidth),
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
test('auth forms are labeled, preserve errors and support recovery', async ({ page }) => {
  await page.route('**/api/auth/signin', (route) =>
    response(
      route,
      { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } },
      401,
    ),
  );
  await page.goto('/signin');
  await page.getByLabel('Email address').fill('learner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
  await expect(page.getByLabel('Email address')).toHaveValue('learner@example.test');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
test('guest library explains saving rather than displaying a fetch failure', async ({ page }) => {
  await page.goto('/app/library');
  await expect(page.getByRole('link', { name: 'Sign in to open Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Keep what clicked.' })).toBeVisible();
});
test('writing uses escaped content, real suggestions and reversible changes', async ({ page }) => {
  const original = 'This are a sentence. <img src=x onerror="window.injected=true">';
  const record = {
    _id: '111111111111111111111111',
    kind: 'writing',
    title: 'Writing',
    payload: {
      original,
      revised: original,
      summary: 'Check subject-verb agreement.',
      suggestions: [
        {
          original: 'This are',
          replacement: 'This is',
          reason: 'Singular subject.',
          category: 'grammar',
        },
      ],
    },
  };
  await page.route('**/api/main/analyze', (route) => response(route, { artifact: record }));
  await page.route('**/api/main/artifacts/*', (route) => response(route, record));
  await page.goto('/app/writing');
  await page.getByLabel('Your original writing').fill(original);
  await page.getByRole('button', { name: 'Review my writing' }).click();
  await expect(page.getByText('Singular subject.')).toBeVisible();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByLabel('Edit your revision')).toHaveValue(
    'This is a sentence. <img src=x onerror="window.injected=true">',
  );
  await page.getByRole('button', { name: 'Undo last edit' }).click();
  await expect(page.getByLabel('Edit your revision')).toHaveValue(original);
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await expect(page.getByText('85%')).toHaveCount(0);
});
test('camera denial gives file fallback and dialog returns focus', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  });
  await page.goto('/app/capture');
  await page.getByRole('button', { name: 'Take photo', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Camera permission was denied');
  await page.getByRole('button', { name: 'Choose a file instead' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('theme applies to the whole shell and survives reload', async ({ page }) => {
  await page.goto('/app/settings');
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
test('every public and guest study route renders without page errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const path of [
    '/app',
    '/app/capture',
    '/app/tutor',
    '/app/study',
    '/app/writing',
    '/app/practice',
    '/app/library',
    '/app/progress',
    '/app/subjects',
    '/app/settings',
    '/app/classes',
    '/help',
    '/privacy',
    '/guidelines',
    '/signup',
    '/forgot-password',
    '/missing',
  ]) {
    await page.goto(path);
    await expect(page.locator('main#content')).toBeVisible();
  }
  expect(errors).toEqual([]);
});
