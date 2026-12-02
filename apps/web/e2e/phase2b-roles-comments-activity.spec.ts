import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Phase 2b: комментарии и журнал по задаче, ограничения роли участника,
// смена роли и удаление участника владельцем. Интерфейс и журнал на русском языке.

const unique = Date.now().toString(36);
const password = 'correct-horse-battery';
const ownerEmail = `owner-${unique}@example.test`;
const memberEmail = `riley-${unique}@example.test`;
const workspaceSlug = `team-${unique}`;

test('comments, activity, member role limits, role change and removal', async ({ page }) => {
  const problems = watch(page);

  // Владелец: рабочее пространство, проект, задача.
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
  await page.getByRole('link', { name: 'Write onboarding doc' }).click();

  // Комментарий и смена статуса попадают в журнал.
  await page.getByLabel('Добавить комментарий').fill('Need to check the wiki first');
  await page.getByRole('button', { name: 'Отправить комментарий' }).click();
  await expect(page.getByText('Need to check the wiki first')).toBeVisible();

  await page.getByLabel('Статус задачи').selectOption('DONE');
  await expect(page.getByText(/изменил\(а\) Статус: К выполнению → Готово/)).toBeVisible();

  // Владелец приглашает участника и копирует ссылку.
  await page.getByRole('link', { name: 'Участники' }).click();
  await page.getByLabel('Электронная почта', { exact: true }).fill(memberEmail);
  await page.getByRole('button', { name: 'Создать приглашение' }).click();
  const inviteUrl = await page.getByLabel('Ссылка-приглашение').inputValue();

  // Участник присоединяется: нет формы создания проекта и приглашений, нет кнопок управления.
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page.goto(inviteUrl);
  await page.getByLabel('Ваше имя (для нового аккаунта)').fill('Riley Member');
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: 'Новый проект' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Участники' }).click();
  await expect(page.getByRole('button', { name: 'Создать приглашение' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Удалить' })).toHaveCount(0);

  // Владелец повышает участника до администратора, затем удаляет его.
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page.getByLabel('Рабочее пространство', { exact: true }).fill(workspaceSlug);
  await page.getByLabel('Электронная почта').fill(ownerEmail);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByRole('link', { name: 'Участники' }).click();
  await page.getByLabel('Роль участника Riley Member').selectOption('ADMIN');
  await expect(page.getByLabel('Роль участника Riley Member')).toHaveValue('ADMIN');

  page.once('dialog', (d) => void d.accept());
  const [removed] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/members/')),
    page.getByRole('row', { name: /Riley Member/ }).getByRole('button', { name: 'Удалить' }).click(),
  ]);
  expect(removed.status()).toBe(204);
  await expect(page.getByRole('cell', { name: 'Riley Member' })).toHaveCount(0);

  // Ожидаемые ответы: 404 для уже удалённых данных не ожидаются, поэтому фильтров нет.
  expect(problems, problems.join('\n')).toEqual([]);
});
