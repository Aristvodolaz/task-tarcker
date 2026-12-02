import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Phase 2 journey: owner invites a person by link, the person joins as a member,
// the owner assigns an issue to them, and the member cannot invite anyone.

const unique = Date.now().toString(36);
const ownerEmail = `owner-${unique}@example.test`;
const memberEmail = `member-${unique}@example.test`;
const password = 'correct-horse-battery';

test('invite by link, join, assign an issue, and member role limits', async ({ page }) => {
  const problems = watch(page);

  // Owner creates a workspace, a project and an issue.
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Team ${unique}`);
  await page.getByLabel('Ваше имя').fill('Olga Owner');
  await page.getByLabel('Электронная почта').fill(ownerEmail);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Ключ').fill('tm');
  await page.getByLabel('Название').fill('Team project');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Team project/ }).click();
  await page.getByLabel('Название задачи').fill('Write onboarding doc');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await expect(page.getByRole('row', { name: /Write onboarding doc/ })).toBeVisible();

  // Owner invites a member and copies the one-time link.
  await page.getByRole('link', { name: 'Участники' }).click();
  await expect(page.getByRole('heading', { name: 'Участники' })).toBeVisible();
  await page.getByLabel('Электронная почта', { exact: true }).fill(memberEmail);
  await page.getByRole('button', { name: 'Создать приглашение' }).click();
  const linkBox = page.getByLabel('Ссылка-приглашение');
  await expect(linkBox).toHaveValue(/\/invite\/.+/);
  const inviteUrl = await linkBox.inputValue();

  // Sign out, then join through the link as a new account.
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page.goto(inviteUrl);
  await expect(page.getByText(/Вас пригласили в/)).toBeVisible();
  await page.getByLabel('Ваше имя (для нового аккаунта)').fill('Riley Member');
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  // Member assigns the issue to themself (any member may edit assignments).
  await page.getByRole('link', { name: /Team project/ }).click();
  const row = page.getByRole('row', { name: /Write onboarding doc/ });
  await row.getByLabel('Исполнитель задачи Write onboarding doc').selectOption({ label: 'Riley Member' });
  await expect(row.getByLabel('Исполнитель задачи Write onboarding doc')).toHaveValue(/.+/);

  // Member sees the roster but no invitation form.
  await page.getByRole('link', { name: 'Участники' }).click();
  await expect(page.getByRole('cell', { name: 'Riley Member' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Создать приглашение' })).toHaveCount(0);

  // The consumed link no longer works.
  await page.goto(inviteUrl);
  await expect(page.getByText(/Приглашение недействительно, уже использовано или срок его действия истёк/)).toBeVisible();

  // The 404 for the consumed link is the expected outcome; everything else must be clean.
  const expected404 = (p: string) => p.includes('/invitations/by-token/') || p.includes('status of 404');
  expect(problems.filter((p) => !expected404(p)), problems.join('\n')).toEqual([]);
});
