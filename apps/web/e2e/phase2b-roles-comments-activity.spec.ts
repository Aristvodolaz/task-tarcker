import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Phase 2b: комментарии и журнал по задаче, ограничения роли участника,
// смена роли и удаление участника владельцем. UI на английском, как и остальной интерфейс.

const unique = Date.now().toString(36);
const password = 'correct-horse-battery';
const ownerEmail = `owner-${unique}@example.test`;
const memberEmail = `riley-${unique}@example.test`;
const workspaceSlug = `team-${unique}`;

test('comments, activity, member role limits, role change and removal', async ({ page }) => {
  const problems = watch(page);

  // Владелец: рабочее пространство, проект, задача.
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Create workspace' }).click();
  await page.getByLabel('Workspace name').fill(`Team ${unique}`);
  await page.getByLabel('Your name').fill('Olga Owner');
  await page.getByLabel('Email').fill(ownerEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Key').fill('tm');
  await page.getByLabel('Name').fill('Team project');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name: /Team project/ }).click();
  await page.getByLabel('Title').fill('Write onboarding doc');
  await page.getByRole('button', { name: 'Add issue' }).click();
  await page.getByRole('link', { name: 'Write onboarding doc' }).click();

  // Комментарий и смена статуса попадают в журнал.
  await page.getByLabel('Add a comment').fill('Need to check the wiki first');
  await page.getByRole('button', { name: 'Comment' }).click();
  await expect(page.getByText('Need to check the wiki first')).toBeVisible();

  await page.getByLabel('Issue status').selectOption('DONE');
  await expect(page.getByText(/changed Status: To do → Done/)).toBeVisible();

  // Владелец приглашает участника и копирует ссылку.
  await page.getByRole('link', { name: 'Members' }).click();
  await page.getByLabel('Email', { exact: true }).fill(memberEmail);
  await page.getByRole('button', { name: 'Create invitation' }).click();
  const inviteUrl = await page.getByLabel('Invitation link').inputValue();

  // Участник присоединяется: нет формы создания проекта и приглашений, нет кнопок управления.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto(inviteUrl);
  await page.getByLabel('Your name (new accounts only)').fill('Riley Member');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Join workspace' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: 'New project' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Members' }).click();
  await expect(page.getByRole('button', { name: 'Create invitation' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(0);

  // Владелец повышает участника до администратора, затем удаляет его.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Workspace', { exact: true }).fill(workspaceSlug);
  await page.getByLabel('Email').fill(ownerEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByRole('link', { name: 'Members' }).click();
  await page.getByLabel('Role of Riley Member').selectOption('ADMIN');
  await expect(page.getByLabel('Role of Riley Member')).toHaveValue('ADMIN');

  page.once('dialog', (d) => void d.accept());
  const [removed] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/members/')),
    page.getByRole('row', { name: /Riley Member/ }).getByRole('button', { name: 'Remove' }).click(),
  ]);
  expect(removed.status()).toBe(204);
  await expect(page.getByRole('cell', { name: 'Riley Member' })).toHaveCount(0);

  // Ожидаемые ответы: 404 для уже удалённых данных не ожидаются, поэтому фильтров нет.
  expect(problems, problems.join('\n')).toEqual([]);
});
