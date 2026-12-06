import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// W01 acceptance (R1-08): a real API failure is shown in Russian, the typed comment survives it,
// a failed list load is not shown as "empty", a failed board move is rolled back, and an expired
// session sends the user to login with a notice. Failures are injected with page.route on the
// test browser only; the API and database are real. Runs on desktop and mobile.

const unique = Date.now().toString(36);
const email = `errors-${unique}@example.test`;
const password = 'correct-horse-battery';

test('error states: comment kept on failure, load errors, board rollback, expired session', async ({ page }) => {
  const problems = watch(page);
  // Injected 500s are expected; anything else is still a failure.
  const unexpected = () =>
    problems.filter(
      (p) =>
        !p.includes('http 500') &&
        !p.includes('status of 500') &&
        !p.includes('net::ERR_FAILED') &&
        !p.includes('Failed to fetch'),
    );

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Создать пространство' }).click();
  await page.getByLabel('Название пространства').fill(`Errors ${unique}`);
  await page.getByLabel('Ваше имя').fill('Errors Owner');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Создать пространство' }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.getByLabel('Ключ').fill('err');
  await page.getByLabel('Название').fill('Errors project');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('link', { name: /Errors project/ }).click();
  await page.getByLabel('Название задачи').fill('Ошибочная задача');
  await page.getByRole('button', { name: 'Добавить задачу' }).click();
  await page.getByRole('link', { name: 'Ошибочная задача' }).click();
  await expect(page.getByRole('heading', { name: 'Ошибочная задача' })).toBeVisible();

  // 1. Offline and a failed comment POST keep the text. «Повторить» sends it once the API answers.
  const commentsRoute = '**/api/issues/*/comments';
  await page.route(commentsRoute, (route) =>
    route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
  );
  await page.getByLabel('Добавить комментарий').fill('Текст не должен пропасть');
  await page.getByRole('button', { name: 'Отправить комментарий' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Текст сохранён' })).toBeVisible();
  await expect(page.getByLabel('Добавить комментарий')).toHaveValue('Текст не должен пропасть');
  await page.unroute(commentsRoute);

  let failPost = true;
  await page.route(commentsRoute, (route) => {
    if (route.request().method() === 'POST' && failPost) {
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' });
    }
    return route.continue();
  });
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Текст сохранён' })).toBeVisible();
  await expect(page.getByLabel('Добавить комментарий')).toHaveValue('Текст не должен пропасть');
  failPost = false;
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.locator('li').getByText('Текст не должен пропасть')).toBeVisible();
  await expect(page.getByLabel('Добавить комментарий')).toHaveValue('');

  // 2. A failed comments load is an error, not "Комментариев пока нет." Retry loads them.
  await page.unroute(commentsRoute);
  await page.route(commentsRoute, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
      : route.continue(),
  );
  await page.reload();
  await expect(page.getByText('Не удалось загрузить комментарии')).toBeVisible();
  await expect(page.getByText('Комментариев пока нет.')).toHaveCount(0);
  await page.unroute(commentsRoute);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.locator('li').getByText('Текст не должен пропасть')).toBeVisible();

  // 3. A failed board move is rolled back and the reason is shown.
  await page.getByRole('link', { name: 'К проекту' }).click();
  await expect(page).toHaveURL(/\/projects\/[^/]+$/);
  await page.goto(`${new URL(page.url()).pathname}/board`);
  await page.route('**/api/issues/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
      : route.continue(),
  );
  await page.getByLabel('Статус задачи Ошибочная задача').selectOption('IN_PROGRESS');
  await expect(page.getByText('Не удалось переместить задачу')).toBeVisible();
  await expect(page.getByLabel('Статус задачи Ошибочная задача')).toHaveValue('TODO');
  await page.unroute('**/api/issues/*');
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByLabel('Статус задачи Ошибочная задача')).toHaveValue('IN_PROGRESS');

  // 4. An expired token sends the user to login with a notice. Its 401s are expected, so the check stops here.
  expect(unexpected(), unexpected().join('\n')).toEqual([]);
  await page.evaluate(() => {
    const raw = localStorage.getItem('komus-session');
    const stored = JSON.parse(raw ?? '{}');
    stored.state.accessToken = 'expired.token.value';
    localStorage.setItem('komus-session', JSON.stringify(stored));
  });
  await page.goto('/projects');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('alert').filter({ hasText: 'Сессия истекла. Войдите снова.' })).toBeVisible();
});
