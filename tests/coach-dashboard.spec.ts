import { expect, test, type BrowserContext } from '@playwright/test';
import { handleCoachUsers, type CoachUserService } from '../supabase/functions/coach-users/handler';

const coachId = '11111111-1111-4111-8111-111111111111';
const runnerId = '22222222-2222-4222-8222-222222222222';
const unconfirmedId = '44444444-4444-4444-8444-444444444444';

test('coach can inspect training data, approve a runner, and delete an account', async ({ browser, viewport, isMobile }) => {
  let users = [
    { id: coachId, email: 'coach@example.test', created_at: '2026-01-01', is_coach: true, is_approved: false, email_confirmed: true },
    { id: runnerId, email: 'runner@example.test', created_at: '2026-01-02', is_coach: false, is_approved: false, email_confirmed: true },
    { id: unconfirmedId, email: 'unconfirmed@example.test', created_at: '2026-01-03', is_coach: false, is_approved: false, email_confirmed: false },
  ];
  let workouts = [{
    id: 'workout-1', user_id: runnerId, workout_date: '2026-04-15', description: 'Threshold',
    warmup_miles: 1, other_miles: 2, cooldown_miles: 1, strider_count: 4, strength: true,
    core: false, stretching: true, feelings: ['Tired'], feeling_notes: 'Heavy legs',
    intervals: [{ distance: 400, target: '1:30', actual: '1:25' }],
  }];
  let races = [{ id: 'race-1', user_id: runnerId, race_date: '2026-04-16', name: '5K', distance_meters: 5000, time_seconds: 1200 }];
  let seasons = [{ user_id: runnerId, season_start: '2026-01-01', season_end: '2026-12-31' }];
  const approvals: string[] = [];
  const runnerEmail = `runner-${'x'.repeat(48)}@example.test`;

  const service: CoachUserService = {
    authenticate: async (token) => token === 'coach-token' ? coachId : token === 'runner-token' ? runnerId : null,
    isCoach: async (userId) => userId === coachId,
    getUser: async (userId) => {
      const user = users.find((account) => account.id === userId);
      return user ? { id: user.id, email: user.email, emailConfirmed: user.email_confirmed } : null;
    },
    approveUser: async (userId) => {
      approvals.push(userId);
      users = users.map((user) => user.id === userId ? { ...user, is_approved: true } : user);
    },
    deleteUser: async (userId) => {
      users = users.filter((user) => user.id !== userId);
      workouts = workouts.filter((workout) => workout.user_id !== userId);
      races = races.filter((race) => race.user_id !== userId);
      seasons = seasons.filter((season) => season.user_id !== userId);
    },
  };

  async function configure(context: BrowserContext, role: 'coach' | 'runner') {
    const userId = role === 'coach' ? coachId : runnerId;
    await context.addInitScript(({ id, accountRole, email }) => {
      localStorage.setItem('sb-supabase-test-auth-token', JSON.stringify({
        access_token: `${accountRole}-token`, refresh_token: `${accountRole}-refresh`, token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id, email, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
      }));
    }, { id: userId, accountRole: role, email: role === 'runner' ? runnerEmail : 'coach@example.test' });
    await context.route('https://supabase-test.invalid/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
      if (url.pathname === '/rest/v1/rpc/is_coach') return route.fulfill({ json: role === 'coach' });
      if (url.pathname === '/rest/v1/rpc/has_runner_access') return route.fulfill({ json: role === 'coach' || Boolean(users.find((account) => account.id === userId)?.is_approved) });
      if (url.pathname === '/rest/v1/rpc/coach_list_users') {
        return route.fulfill(role === 'coach' ? { json: users } : { status: 403, json: { message: 'Coach access required' } });
      }
      if (url.pathname === '/rest/v1/workouts') return route.fulfill({ json: url.searchParams.has('user_id') ? workouts.filter((workout) => workout.user_id === userId) : role === 'coach' ? workouts : [] });
      if (url.pathname === '/rest/v1/race_results') return route.fulfill({ json: role === 'coach' ? races : races.filter((race) => race.user_id === userId) });
      if (url.pathname === '/rest/v1/season_settings') return route.fulfill({ json: url.searchParams.has('user_id') ? seasons.filter((season) => season.user_id === userId) : role === 'coach' ? seasons : [] });
      if (url.pathname === '/functions/v1/coach-users') {
        const result = await handleCoachUsers(new Request(url, { method: request.method(), headers: await request.allHeaders(), body: request.postData() }), service);
        return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: await result.text() });
      }
      return route.fulfill({ status: 404, json: { message: 'Unknown request' } });
    });
  }

  const coachContext = await browser.newContext({ viewport, isMobile, hasTouch: isMobile });
  const runnerContext = await browser.newContext({ viewport, isMobile, hasTouch: isMobile });
  try {
    await configure(coachContext, 'coach');
    await configure(runnerContext, 'runner');
    const runnerPage = await runnerContext.newPage();
    await runnerPage.setViewportSize({ width: 320, height: 720 });
    await runnerPage.goto('http://127.0.0.1:4200/');
    const runnerAccount = runnerPage.getByRole('region', { name: 'Runner account' });
    await expect(runnerAccount).toContainText(`Signed in as ${runnerEmail}`);
    await expect(runnerAccount).toContainText('Waiting for coach approval.');
    await expect(runnerAccount.getByText('Coach', { exact: true })).toHaveCount(0);
    expect(await runnerPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(runnerPage.getByLabel('Workout', { exact: true })).not.toBeVisible();
    await expect(runnerPage.getByRole('tab', { name: 'Coach' })).toHaveCount(0);
    const status = await runnerPage.evaluate(async (id) => {
      const response = await fetch('https://supabase-test.invalid/functions/v1/coach-users', {
        method: 'POST', headers: { Authorization: 'Bearer runner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', userId: id }),
      });
      return response.status;
    }, runnerId);
    expect(status).toBe(403);
    const page = await coachContext.newPage();
    await page.goto('http://127.0.0.1:4200/');
    const coachAccount = page.getByRole('region', { name: 'Runner account' });
    await expect(coachAccount).toContainText('Signed in as coach@example.test');
    await expect(coachAccount.getByText('Coach', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Coach' }).click();
    await expect(page.getByLabel('Team totals')).toContainText('4.2 mi');
    await expect(page.getByRole('row').filter({ hasText: 'unconfirmed@example.test' })).toContainText('Email unconfirmed');
    await expect(page.getByRole('button', { name: 'Approve unconfirmed@example.test' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'View coach@example.test' }).click();
    await expect(page.getByRole('button', { name: 'Delete runner' })).toHaveCount(0);
    await page.getByRole('button', { name: 'View runner@example.test' }).click();
    await expect(page.getByRole('heading', { name: 'runner@example.test' })).toBeVisible();
    await expect(page.getByText('Heavy legs')).toBeVisible();
    await expect(page.getByText('400m: target 1:30, actual 1:25')).toBeVisible();
    await expect(page.getByText('20:00.00')).toBeVisible();
    await expect(page.getByText('Season: 2026-01-01 to 2026-12-31')).toBeVisible();

    await page.getByRole('button', { name: 'Approve runner@example.test' }).click();
    await expect(page.getByText('runner@example.test approved.')).toBeVisible();
    expect(approvals).toEqual([runnerId]);
    await runnerPage.getByRole('button', { name: 'Check approval' }).click();
    await expect(runnerPage.getByLabel('Workout', { exact: true })).toBeVisible();
    await expect(runnerPage.getByRole('heading', { name: 'Threshold' })).toBeVisible();

    await page.getByRole('button', { name: 'Delete runner' }).click();
    await page.getByLabel('Confirm runner email').fill('wrong@example.test');
    await page.getByRole('button', { name: 'Delete account and data' }).click();
    await expect(page.getByRole('alert')).toContainText('confirm deletion');
    expect(users).toHaveLength(3);
    await page.getByLabel('Confirm runner email').fill('runner@example.test');
    await page.getByRole('button', { name: 'Delete account and data' }).click();
    await expect(page.getByText('Runner and account data deleted.')).toBeVisible();
    expect(users).toHaveLength(2);
    expect(workouts).toHaveLength(0);
    expect(races).toHaveLength(0);
    expect(seasons).toHaveLength(0);

    await coachAccount.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
  } finally {
    await coachContext.close();
    await runnerContext.close();
  }
});

test('sign-in requests allow new runners to sign up', async ({ page }) => {
  let requestBody: Record<string, unknown> | null = null;
  await page.route('https://supabase-test.invalid/auth/v1/otp**', async (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    requestBody = route.request().postDataJSON();
    await route.fulfill({ headers, json: {} });
  });
  await page.goto('http://127.0.0.1:4200/');
  await page.getByLabel('Email', { exact: true }).fill('runner@example.test');
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText('Check your email for a sign-in link.')).toBeVisible();
  expect(requestBody).toMatchObject({ email: 'runner@example.test', create_user: true });
});