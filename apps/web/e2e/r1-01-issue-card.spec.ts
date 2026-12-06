import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers';

// R1-01 acceptance: edit title, description and priority on the issue card; changes survive reload,
// appear in history; an empty title is rejected; cancel keeps the previous values.
// Runs on desktop and mobile.

const unique = Date.now().toString(36);
const email = `card-${unique}@example.test`;
const password = 'correct-horse-battery';

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page must not scroll horizontally').toBeLessThanOrEqual(1);
}

test.describe.configure({ mode: 'serial' });

test('issue card: edit title, description and priority, history, validation, cancel', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Card ${unique}`);
  await page.getByLabel('Ваше имя').fill('Card Owner');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Ключ').fill('card');
  await page.getByLabel('Название').fill('Card project');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Card project/ }).click();
  await expect(page.getByRole('heading', { name: /Card project/ })).toBeVisible();

  await page.getByLabel('Название задачи').fill('Исходная задача');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await page.getByRole('link', { name: 'Исходная задача' }).click();
  await expect(page).toHaveURL(/\/issues\/CARD-1$/);
  await expect(page.getByRole('heading', { name: 'Исходная задача' })).toBeVisible();
  // Key-number is a link to the same addressable URL.
  await expect(page.getByRole('link', { name: 'CARD-1' })).toBeVisible();
  await expect(page.getByText('Описания нет.')).toBeVisible();

  // Edit title, description and priority, then save.
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Название задачи').fill('Обновлённая задача');
  await page.getByLabel('Описание', { exact: true }).fill('Текст описания\nвторая строка');
  await page.getByLabel('Приоритет').selectOption('URGENT');
  await page.getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByRole('heading', { name: 'Обновлённая задача' })).toBeVisible();
  // Exact match: the history line also contains the description text, so a loose match is ambiguous.
  await expect(page.getByText('Текст описания вторая строка', { exact: true })).toBeVisible();
  await expect(page.getByText('Срочный', { exact: true }).first()).toBeVisible();

  // List cache refreshes: Back shows the new title without a stale flash of the old one.
  await page.getByRole('link', { name: 'К проекту' }).click();
  await expect(page.getByRole('link', { name: 'Обновлённая задача' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Исходная задача' })).toHaveCount(0);
  await page.getByRole('link', { name: 'CARD-1' }).click();
  await expect(page).toHaveURL(/\/issues\/CARD-1$/);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('status')).toHaveText('Ссылка скопирована');

  // Changes persist after reload and are recorded in history.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Обновлённая задача' })).toBeVisible();
  await expect(page.getByText('Текст описания вторая строка', { exact: true })).toBeVisible();
  await expect(page.getByText('изменил(а) Название задачи: Исходная задача → Обновлённая задача')).toBeVisible();
  await expect(page.getByText('изменил(а) Приоритет: Средний → Срочный')).toBeVisible();

  // Empty title is rejected on the client and nothing is saved.
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Название задачи').fill('   ');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Название не может быть пустым' })).toBeVisible();

  // Cancel restores the saved values.
  await page.getByLabel('Название задачи').fill('Не сохранять');
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('heading', { name: 'Обновлённая задача' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Не сохранять' })).toHaveCount(0);

  // Cancel is disabled while the PATCH is in flight; the in-flight save is not aborted.
  await page.route('**/api/issues/**', async (route) => {
    if (route.request().method() === 'PATCH') {
      await new Promise((r) => setTimeout(r, 1500));
    }
    await route.continue();
  });
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Название задачи').fill('Медленное сохранение');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('button', { name: 'Отмена' })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Медленное сохранение' })).toBeVisible();
  await page.unroute('**/api/issues/**');

  await expectNoHorizontalScroll(page);

  expect(problems, problems.join('\n')).toEqual([]);
});
