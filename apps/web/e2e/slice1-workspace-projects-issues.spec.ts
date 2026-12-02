import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Slice 1 journey: create workspace -> project -> issue -> change status -> sign out -> sign in.
// Fails on any console error or any failed/4xx/5xx API response, so silent breakage is caught.

const unique = Date.now().toString(36);
const email = `owner-${unique}@example.test`;
const password = 'correct-horse-battery';
const workspace = `Acme ${unique}`;

test.describe.configure({ mode: 'serial' });

test('workspace, project, issue and status journey', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(workspace);
  await page.getByLabel('Ваше имя').fill('Owner Person');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();

  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: 'Проекты' })).toBeVisible();

  await page.getByLabel('Ключ').fill('kms');
  await page.getByLabel('Название').fill('Komus platform');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await expect(page.getByRole('link', { name: /Komus platform/ })).toBeVisible();

  await page.getByRole('link', { name: /Komus platform/ }).click();
  await expect(page.getByRole('heading', { name: /Komus platform/ })).toBeVisible();

  await page.getByLabel('Название задачи').fill('Set up CI pipeline');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  const row = page.getByRole('row', { name: /Set up CI pipeline/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText('KMS-1');

  await row.getByLabel('Статус задачи Set up CI pipeline').selectOption('DONE');
  await expect(row.getByLabel('Статус задачи Set up CI pipeline')).toHaveValue('DONE');

  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Рабочее пространство', { exact: true }).fill(`acme-${unique}`);
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('link', { name: /Komus platform/ })).toBeVisible();

  expect(problems, problems.join('\n')).toEqual([]);
});

test('wrong password shows an error and stays on login', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/login');
  await page.getByLabel('Рабочее пространство', { exact: true }).fill('no-such-workspace');
  await page.getByLabel('Электронная почта').fill('nobody@example.test');
  await page.getByLabel('Пароль').fill('whatever-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('Неверные данные для входа');
  await expect(page).toHaveURL(/\/login$/);
  // The 401 is an expected outcome here, so only non-HTTP problems fail this test.
  const expected401 = (p: string) =>
    p.startsWith('http 401') || p.includes('status of 401 (Unauthorized)');
  expect(problems.filter((p) => !expected401(p))).toEqual([]);
});
