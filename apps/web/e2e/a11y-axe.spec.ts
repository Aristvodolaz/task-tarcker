import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers';

// Accessibility gate: axe-core against every screen, WCAG 2.0/2.1 A and AA rules.
// Fails on serious and critical violations. Minor and moderate ones are printed, not hidden.

const unique = Date.now().toString(36);
const email = `a11y-${unique}@example.test`;
const password = 'correct-horse-battery';

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const others = results.violations.filter((v) => v.impact !== 'serious' && v.impact !== 'critical');
  if (others.length) {
    console.log(`[${label}] non-blocking:`, others.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}`).join(', '));
  }
  const describe = (v: (typeof blocking)[number]) =>
    `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`;
  expect(blocking.map(describe), `${label}: serious/critical axe violations`).toEqual([]);
}

test.describe.configure({ mode: 'serial' });

test('every screen has no serious or critical accessibility violations', async ({ page }) => {
  const problems = watch(page);

  await page.goto('/login');
  await audit(page, 'login');

  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await audit(page, 'login: create workspace tab');

  await page.getByLabel('Название пространства').fill(`A11y ${unique}`);
  await page.getByLabel('Ваше имя').fill('Axe Owner');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await audit(page, 'projects');

  await page.getByLabel('Ключ').fill('a11y');
  await page.getByLabel('Название').fill('Accessibility');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Accessibility/ }).click();
  await expect(page.getByRole('heading', { name: /Accessibility/ })).toBeVisible();
  await page.getByLabel('Название задачи').fill('Check contrast');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await expect(page.getByRole('row', { name: /Check contrast/ })).toBeVisible();
  await audit(page, 'project list');

  await page.getByRole('link', { name: 'Доска' }).click();
  await expect(page.getByRole('region', { name: /^К выполнению \(/ })).toBeVisible();
  await audit(page, 'board');

  await page.getByRole('link', { name: 'Check contrast' }).click();
  await expect(page.getByLabel('Статус задачи')).toBeVisible();
  await audit(page, 'issue');

  await page.getByRole('link', { name: 'Участники' }).click();
  await expect(page.getByRole('heading', { name: 'Участники' })).toBeVisible();
  await audit(page, 'members');

  await page.getByRole('link', { name: 'Мои задачи' }).click();
  await expect(page.getByRole('heading', { name: 'Мои задачи' })).toBeVisible();
  await audit(page, 'my issues');

  expect(problems, problems.join('\n')).toEqual([]);
});
