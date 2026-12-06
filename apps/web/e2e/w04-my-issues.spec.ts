import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Queue presets and a saved view survive reload. Permissions stay in the API test.
const unique = Date.now().toString(36);
const email = `queue-${unique}@example.test`;
const password = 'correct-horse-battery';

test('my issues preset and saved view survive reload', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Queue ${unique}`);
  await page.getByLabel('Ваше имя').fill('Owner Person');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Ключ').fill('myq');
  await page.getByLabel('Название').fill('Queue');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Queue/ }).click();
  await page.getByLabel('Название задачи').fill('Alpha');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await expect(page.getByRole('row', { name: /Alpha/ })).toBeVisible();
  await page.getByLabel('Название задачи').fill('Beta');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await expect(page.getByRole('row', { name: /Beta/ })).toBeVisible();

  await page.getByRole('link', { name: 'Alpha' }).click();
  await expect(page.getByRole('heading', { name: 'Alpha' })).toBeVisible();
  await page.getByLabel('Исполнитель задачи', { exact: true }).selectOption({ label: 'Owner Person' });
  await expect(page.getByLabel('Исполнитель задачи', { exact: true })).not.toHaveValue('');

  await page.getByRole('link', { name: 'Мои задачи' }).click();
  await expect(page.getByRole('heading', { name: 'Мои задачи' })).toBeVisible();
  await expect(page.getByText('Найдено: 2')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Beta' })).toBeVisible();

  await page.getByRole('link', { name: 'Назначены мне' }).click();
  await expect(page).toHaveURL(/preset=assigned/);
  await expect(page.getByText('Найдено: 1')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Beta' })).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL(/preset=assigned/);
  await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Beta' })).toHaveCount(0);

  await page.getByLabel('Название вида').fill('Моя очередь');
  await page.getByRole('button', { name: 'Сохранить вид' }).click();
  await expect(page).toHaveURL(/saved=/);
  await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Beta' })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/saved=/);
  await expect(page.getByRole('link', { name: /Моя очередь/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();

  expect(problems, problems.join('\n')).toEqual([]);
});
