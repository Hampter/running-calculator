import { expect, test, type BrowserContext } from '@playwright/test';

type SeasonRow = { user_id: string; season_start: string; season_end: string };

async function configureAccount(
  context: BrowserContext,
  userId: string,
  seasons: Map<string, SeasonRow>,
  options: { legacy?: { start: string; end: string }; failSaves?: boolean; failLoads?: boolean; failAccess?: boolean } = {},
) {
  await context.addInitScript(({ accountId, legacy }) => {
    const user = { id: accountId, email: `${accountId}@example.test`, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    localStorage.setItem('sb-supabase-test-auth-token', JSON.stringify({
      access_token: `${accountId}-token`,
      refresh_token: `${accountId}-refresh`,
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    }));
    if (legacy && !localStorage.getItem('legacy-season-test-initialized')) {
      localStorage.setItem('running-calculator-season', JSON.stringify(legacy));
      localStorage.setItem('legacy-season-test-initialized', 'yes');
    }
  }, { accountId: userId, legacy: options.legacy });

  await context.route('https://supabase-test.invalid/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/rest/v1/rpc/is_coach') {
      await route.fulfill({ json: false });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/has_runner_access') {
      await route.fulfill(options.failAccess ? { status: 403, json: { message: 'Access unavailable' } } : { json: true });
      return;
    }
    if (url.pathname === '/rest/v1/workouts' || url.pathname === '/rest/v1/race_results') {
      await route.fulfill({ json: [] });
      return;
    }
    if (url.pathname === '/rest/v1/season_settings') {
      if (request.method() === 'GET') {
        if (options.failLoads || url.searchParams.get('user_id') !== `eq.${userId}`) {
          await route.fulfill({ status: 403, json: { message: 'Wrong account' } });
          return;
        }
        const season = seasons.get(userId);
        await route.fulfill({ json: season ? [season] : [] });
        return;
      }
      if (request.method() === 'POST') {
        const row = request.postDataJSON() as SeasonRow;
        if (options.failSaves || row.user_id !== userId) {
          await route.fulfill({ status: 403, json: { message: 'Permission denied' } });
          return;
        }
        seasons.set(userId, row);
        await route.fulfill({ status: 201, body: '' });
        return;
      }
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${url.pathname}` } });
  });
}

test('syncs season dates across browsers without crossing accounts', async ({ browser }) => {
  const seasons = new Map<string, SeasonRow>();
  const first = await browser.newContext();
  const second = await browser.newContext();
  const otherRunner = await browser.newContext();
  try {
    await configureAccount(first, 'runner-one', seasons);
    await configureAccount(second, 'runner-one', seasons);
    await configureAccount(otherRunner, 'runner-two', seasons, { failSaves: true });

    const firstPage = await first.newPage();
    await firstPage.goto('http://127.0.0.1:4200/');
    await expect(firstPage.getByText('Signed in as runner-one@example.test')).toBeVisible();
    await firstPage.getByRole('tab', { name: 'Progress' }).click();
    expect(seasons.has('runner-one')).toBe(false);
    await firstPage.getByLabel('Season end').fill('2027-03-01');
    await firstPage.getByLabel('Season start').fill('2026-08-01');
    await firstPage.getByRole('button', { name: 'Apply season' }).click();
    await expect(firstPage.getByText('Season dates saved to your account.')).toBeVisible();
    expect(await firstPage.evaluate(() => localStorage.getItem('running-calculator-season'))).toBeNull();

    const secondPage = await second.newPage();
    await secondPage.goto('http://127.0.0.1:4200/');
    await expect(secondPage.getByText('Signed in as runner-one@example.test')).toBeVisible();
    await secondPage.getByRole('tab', { name: 'Progress' }).click();
    await expect(secondPage.getByLabel('Season start')).toHaveValue('2026-08-01');
    await expect(secondPage.getByLabel('Season end')).toHaveValue('2027-03-01');
    await secondPage.getByLabel('Season start').fill('2026-09-01');
    await secondPage.getByRole('button', { name: 'Apply season' }).click();
    await expect(secondPage.getByText('Season dates saved to your account.')).toBeVisible();
    await firstPage.reload();
    await expect(firstPage.getByText('Signed in as runner-one@example.test')).toBeVisible();
    await firstPage.getByRole('tab', { name: 'Progress' }).click();
    await expect(firstPage.getByLabel('Season start')).toHaveValue('2026-09-01');

    const otherPage = await otherRunner.newPage();
    await otherPage.goto('http://127.0.0.1:4200/');
    await expect(otherPage.getByText('Signed in as runner-two@example.test')).toBeVisible();
    await otherPage.getByRole('tab', { name: 'Races' }).click();
    const defaultStart = await otherPage.getByLabel('Season start').inputValue();
    const defaultEnd = await otherPage.getByLabel('Season end').inputValue();
    expect(defaultStart).not.toBe('2026-09-01');
    await otherPage.getByLabel('Season start').fill(`${defaultStart.slice(0, 4)}-02-01`);
    await otherPage.getByRole('button', { name: 'Apply season' }).click();
    await expect(otherPage.getByRole('alert')).toContainText('Could not save season dates');
    await expect(otherPage.getByRole('heading', { name: `Results for ${defaultStart} to ${defaultEnd}` })).toBeVisible();
    expect(seasons.has('runner-two')).toBe(false);
    expect(await otherPage.evaluate(() => localStorage.getItem('running-calculator-season'))).toBeNull();
  } finally {
    await first.close();
    await second.close();
    await otherRunner.close();
  }
});

test('does not import or delete old browser data', async ({ browser }) => {
  const seasons = new Map<string, SeasonRow>();
  const context = await browser.newContext();
  try {
    const legacy = { start: '2025-08-01', end: '2026-03-01' };
    await configureAccount(context, 'runner-one', seasons, { legacy, failSaves: true });
    await context.addInitScript(() => {
      localStorage.setItem('running-calculator-workouts', JSON.stringify([{ id: 'old', date: '2025-08-01', description: 'Old run', intervals: [] }]));
    });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4200/');
    await expect(page.getByText('Signed in as runner-one@example.test')).toBeVisible();
    await page.getByRole('tab', { name: 'Progress' }).click();
    await expect(page.getByRole('button', { name: /import/i })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('running-calculator-season') || 'null'))).toEqual(legacy);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('running-calculator-workouts') || 'null'))).toHaveLength(1);
    expect(seasons.has('runner-one')).toBe(false);
  } finally {
    await context.close();
  }
});

test('reports an inaccessible season settings table', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    await configureAccount(context, 'runner-one', new Map(), { failLoads: true });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4200/');
    await expect(page.getByText('Signed in as runner-one@example.test')).toBeVisible();
    await page.getByRole('tab', { name: 'Progress' }).click();
    await expect(page.getByRole('alert')).toContainText('Could not load season dates');
  } finally {
    await context.close();
  }
});

test('fails closed when runner approval cannot be checked', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    await configureAccount(context, 'runner-one', new Map(), { failAccess: true });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4200/');
    await expect(page.getByRole('alert')).toContainText('Could not verify access');
    await expect(page.getByLabel('Workout', { exact: true })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Check approval' })).toBeVisible();
  } finally {
    await context.close();
  }
});