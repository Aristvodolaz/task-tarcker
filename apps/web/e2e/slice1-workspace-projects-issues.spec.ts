import { expect, test, type ConsoleMessage, type Page, type Response } from '@playwright/test';

// Slice 1 journey: create workspace -> project -> issue -> change status -> sign out -> sign in.
// Fails on any console error or any failed/4xx/5xx API response, so silent breakage is caught.

const unique = Date.now().toString(36);
const email = `owner-${unique}@example.test`;
const password = 'correct-horse-battery';
const workspace = `Acme ${unique}`;

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    // Next.js prefetches RSC payloads; client-side navigation cancels them. That is not a failure.
    const cancelledPrefetch = req.url().includes('_rsc=') && req.failure()?.errorText === 'net::ERR_ABORTED';
    if (!cancelledPrefetch) problems.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`);
  });
  page.on('response', (res: Response) => {
    if (res.url().includes('localhost:3001') && res.status() >= 400) {
      problems.push(`http ${res.status()}: ${res.request().method()} ${res.url()}`);
    }
  });
  return problems;
}

test.describe.configure({ mode: 'serial' });

test('workspace, project, issue and status journey', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Create workspace' }).click();
  await page.getByLabel('Workspace name').fill(workspace);
  await page.getByLabel('Your name').fill('Owner Person');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create workspace' }).click();

  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

  await page.getByLabel('Key').fill('kms');
  await page.getByLabel('Name').fill('Komus platform');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('link', { name: /Komus platform/ })).toBeVisible();

  await page.getByRole('link', { name: /Komus platform/ }).click();
  await expect(page.getByRole('heading', { name: /Komus platform/ })).toBeVisible();

  await page.getByLabel('Title').fill('Set up CI pipeline');
  await page.getByRole('button', { name: 'Add issue' }).click();
  const row = page.getByRole('row', { name: /Set up CI pipeline/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText('KMS-1');

  await row.getByLabel('Status of Set up CI pipeline').selectOption('DONE');
  await expect(row.getByLabel('Status of Set up CI pipeline')).toHaveValue('DONE');

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Workspace', { exact: true }).fill(`acme-${unique}`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('link', { name: /Komus platform/ })).toBeVisible();

  expect(problems, problems.join('\n')).toEqual([]);
});

test('wrong password shows an error and stays on login', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/login');
  await page.getByLabel('Workspace', { exact: true }).fill('no-such-workspace');
  await page.getByLabel('Email').fill('nobody@example.test');
  await page.getByLabel('Password').fill('whatever-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('Invalid credentials');
  await expect(page).toHaveURL(/\/login$/);
  // The 401 is an expected outcome here, so only non-HTTP problems fail this test.
  const expected401 = (p: string) =>
    p.startsWith('http 401') || p.includes('status of 401 (Unauthorized)');
  expect(problems.filter((p) => !expected401(p))).toEqual([]);
});
