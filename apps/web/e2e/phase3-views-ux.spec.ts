import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers';

// Phase 3 journey: list sorting and search, board status change and drag, dark theme, no horizontal scroll.
// Runs on desktop and mobile. Drag is checked on desktop only: on mobile the columns stack vertically.

const unique = Date.now().toString(36);
const email = `phase3-${unique}@example.test`;
const password = 'correct-horse-battery';

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page must not scroll horizontally').toBeLessThanOrEqual(1);
}

test.describe.configure({ mode: 'serial' });

test('list sorting and search, board status and drag, dark theme', async ({ page }, testInfo) => {
  const problems = watch(page);

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Phase3 ${unique}`);
  await page.getByLabel('Ваше имя').fill('Phase Three');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expectNoHorizontalScroll(page);

  await page.getByLabel('Ключ').fill('phs');
  await page.getByLabel('Название').fill('Phase three');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Phase three/ }).click();
  await expect(page.getByRole('heading', { name: /Phase three/ })).toBeVisible();

  // Created in this order (Gamma, Alpha, Beta), so number order differs from title order.
  for (const title of ['Gamma task', 'Alpha task', 'Beta task']) {
    await page.getByLabel('Название задачи').fill(title);
    await page.getByRole('button', { name: 'Добавить задачу' }).click();
    await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible();
  }
  await expectNoHorizontalScroll(page);

  // Sorting by title: ascending, then descending.
  const titleHeader = page.getByRole('columnheader', { name: /Название задачи/ });
  const titleSort = titleHeader.getByRole('button');
  await titleSort.click();
  await expect(titleHeader).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.locator('tbody tr').first()).toContainText('Alpha task');
  await titleSort.click();
  await expect(titleHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(page.locator('tbody tr').first()).toContainText('Gamma task');
  await page.reload();
  await expect(titleHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(page.locator('tbody tr').first()).toContainText('Gamma task');

  // Search filters rows by title, survives reload, and clears back to all rows.
  const search = page.getByLabel('Поиск', { exact: true });
  await search.fill('Beta');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Beta task');
  await page.reload();
  await expect(page.getByLabel('Поиск', { exact: true })).toHaveValue('Beta');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await search.fill('');
  await expect(page.locator('tbody tr')).toHaveCount(3);

  // Board: status change on a card moves it to the matching column.
  await page.getByRole('link', { name: 'Доска' }).click();
  await expect(page).toHaveURL(/\/projects\/[^/]+\/board$/);
  await expect(page.getByRole('region', { name: /^К выполнению \(3\)$/ })).toBeVisible();
  await page.getByRole('region', { name: /^К выполнению \(/ }).getByLabel('Статус задачи Beta task').selectOption('IN_PROGRESS');
  await expect(
    page.getByRole('region', { name: /^В работе \(1\)$/ }).getByRole('article').filter({ hasText: 'Beta task' }),
  ).toBeVisible();

  if (testInfo.project.name === 'desktop') {
    // Перетащить Alpha task from To do to Done with the mouse, then reload to confirm the server saved it.
    const handle = page
      .getByRole('region', { name: /^К выполнению \(/ })
      .getByRole('button', { name: 'Перетащить Alpha task' });
    const from = await handle.boundingBox();
    const to = await page.getByRole('region', { name: /^Готово \(/ }).boundingBox();
    if (!from || !to) throw new Error('drag source or target is not laid out');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 25 });
    await page.mouse.up();
    await expect(
      page.getByRole('region', { name: /^Готово \(1\)$/ }).getByRole('article').filter({ hasText: 'Alpha task' }),
    ).toBeVisible();
    // Let the invalidation refetch finish first; reloading mid-request aborts it and shows as a failure.
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(
      page.getByRole('region', { name: /^Готово \(1\)$/ }).getByRole('article').filter({ hasText: 'Alpha task' }),
    ).toBeVisible();
  }
  await expectNoHorizontalScroll(page);

  // Dark theme: the page background follows prefers-color-scheme.
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  const lightBackground = await background();
  await page.emulateMedia({ colorScheme: 'dark' });
  const darkBackground = await background();
  expect(darkBackground).not.toEqual(lightBackground);
  await page.emulateMedia({ colorScheme: 'light' });

  expect(problems, problems.join('\n')).toEqual([]);
});
