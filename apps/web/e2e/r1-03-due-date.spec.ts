import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// R1-03 acceptance: set and clear a due date; overdue badge; the overdue filter; a closed issue is not overdue.
// Dates follow the business zone (Europe/Moscow, ADR-0011), so the test computes "yesterday" the same way.
// Runs on desktop and mobile.

const unique = Date.now().toString(36);
const email = `due-${unique}@example.test`;
const password = 'correct-horse-battery';

const MOSCOW_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' });
const yesterday = MOSCOW_DAY.format(new Date(Date.now() - 86_400_000));
const yesterdayRu = new Date(`${yesterday}T00:00:00Z`).toLocaleDateString('ru-RU', { timeZone: 'UTC' });

test.describe.configure({ mode: 'serial' });

test('due date: set, overdue badge and filter, closed issue not overdue, clear', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Due ${unique}`);
  await page.getByLabel('Ваше имя').fill('Due Owner');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Ключ').fill('due');
  await page.getByLabel('Название').fill('Due project');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Due project/ }).click();
  await expect(page.getByRole('heading', { name: /Due project/ })).toBeVisible();

  await page.getByLabel('Название задачи').fill('Срочная задача');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await page.getByRole('link', { name: 'Срочная задача' }).click();
  await expect(page.getByRole('heading', { name: 'Срочная задача' })).toBeVisible();
  await expect(page.getByText('Срок', { exact: true })).toBeVisible();

  // Set a due date in the past: the card shows the overdue badge and the history records the change.
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Срок', { exact: true }).fill(yesterday);
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Просрочено', { exact: true })).toBeVisible();
  await expect(page.getByText(`изменил(а) Срок: — → ${yesterdayRu}`)).toBeVisible();

  // The date survives a reload, and cancelling an edit keeps the saved date.
  await page.reload();
  await expect(page.getByText('Просрочено', { exact: true })).toBeVisible();
  await expect(page.getByText(`изменил(а) Срок: — → ${yesterdayRu}`)).toBeVisible();
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Срок', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByText('Просрочено', { exact: true })).toBeVisible();

  // The overdue filter on the project list shows the issue while it is open.
  await page.getByRole('link', { name: 'К проекту' }).click();
  await page.getByLabel('Только просроченные').check();
  await expect(page.getByRole('link', { name: 'Срочная задача' })).toBeVisible();

  // Closing the issue removes it from the overdue view and the card no longer shows the badge.
  await page.getByLabel('Статус задачи Срочная задача').selectOption('DONE');
  await expect(page.getByText('По вашему запросу задачи не найдены.')).toBeVisible();
  await page.getByLabel('Только просроченные').uncheck();
  await expect(page.getByRole('link', { name: 'Срочная задача' })).toBeVisible();

  // Clearing the date removes the value and the badge.
  await page.getByRole('link', { name: 'Срочная задача' }).click();
  await page.getByRole('button', { name: 'Изменить задачу' }).click();
  await page.getByLabel('Срок', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Просрочено', { exact: true })).toHaveCount(0);
  await expect(page.getByText('—', { exact: true }).first()).toBeVisible();

  expect(problems, problems.join('\n')).toEqual([]);
});
