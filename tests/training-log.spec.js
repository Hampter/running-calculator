import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-04-15T12:00:00') });
  await page.goto('/');
});

test('switches themes and remembers the selection', async ({ page }) => {
  const toggle = page.getByRole('button', { name: 'Dark mode' });
  const root = page.locator('html');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle.locator('svg')).toHaveAttribute('data-icon', 'moon');
  await expect(root).toHaveAttribute('data-bs-theme', 'light');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle.locator('svg')).toHaveAttribute('data-icon', 'sun');
  await expect(root).toHaveAttribute('data-bs-theme', 'dark');
  await expect(page.getByLabel('Workout', { exact: true })).toHaveCSS('background-color', 'rgb(33, 37, 41)');

  await page.reload();
  await expect(root).toHaveAttribute('data-bs-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await page.reload();
  await expect(root).toHaveAttribute('data-bs-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('saves and edits a workout and updates progress', async ({ page }) => {
  await expect(page.getByText('These entries are stored only in this browser on this device.')).toBeVisible();
  await page.getByLabel('Workout', { exact: true }).fill('Threshold reps');
  await page.getByLabel('Warmup (miles)').fill('1');
  await page.getByLabel('Cooldown (miles)').fill('1');
  await page.getByLabel('Other running (miles)').fill('1');
  await page.getByLabel('Distance (m)').fill('400');
  await page.getByLabel('Target time').fill('1:30');
  await page.getByRole('button', { name: 'Save workout' }).click();

  await page.reload();
  await page.getByRole('article').filter({ hasText: 'Threshold reps' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Actual time').fill('1:25');
  await page.getByRole('button', { name: 'Update workout' }).click();
  await expect(page.getByText('400m: target 1:30, actual 1:25')).toBeVisible();

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.locator('.summary-item').first()).toContainText('3.2 mi');
  await expect(page.getByText('1/1 on target · 100%')).toBeVisible();

  await page.reload();
  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByText('1/1 on target · 100%')).toBeVisible();
});

test('compares, edits, and deletes races within the selected season', async ({ page }) => {
  await page.getByRole('tab', { name: 'Races' }).click();
  await page.getByLabel('Race date').fill('2026-03-01');
  await page.getByLabel('Race', { exact: true }).fill('First 5K');
  await page.getByRole('tabpanel', { name: 'Races' }).getByLabel('Distance (m)').fill('5000');
  await page.getByLabel('Time (M:SS or seconds)').fill('20:00');
  await page.getByRole('button', { name: 'Save race' }).click();

  await page.getByLabel('Race date').fill('2026-04-01');
  await page.getByLabel('Race', { exact: true }).fill('Second 5K');
  await page.getByRole('tabpanel', { name: 'Races' }).getByLabel('Distance (m)').fill('5000');
  await page.getByLabel('Time (M:SS or seconds)').fill('19:30');
  await page.getByRole('button', { name: 'Save race' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Second 5K' })).toContainText('-30.00s');

  await page.getByRole('row').filter({ hasText: 'Second 5K' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Time (M:SS or seconds)').fill('19:20');
  await page.getByRole('button', { name: 'Update race' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Second 5K' })).toContainText('-40.00s');

  await page.getByLabel('Season start').fill('2026-03-15');
  await page.getByRole('button', { name: 'Apply season' }).click();
  await expect(page.getByText('First 5K')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('running-calculator-season'))).toBeNull();
  await page.reload();
  await page.getByRole('tab', { name: 'Races' }).click();
  await expect(page.getByLabel('Season start')).toHaveValue('2026-01-01');
  await expect(page.getByRole('row').filter({ hasText: 'Second 5K' })).toContainText('19:20.00');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('row').filter({ hasText: 'Second 5K' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Second 5K')).toHaveCount(0);
  await expect(page.getByText('First 5K')).toBeVisible();
});

test('supports keyboard navigation and a mobile-width layout', async ({ page }) => {
  await page.getByRole('tab', { name: 'Workout Log' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Progress' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Races' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Pace Calculator' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Calculate Splits' })).toBeVisible();
  for (const view of ['Pace Calculator', 'Workout Log', 'Progress', 'Races']) {
    await page.getByRole('tab', { name: view }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('keeps interval controls and chart labels usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const remove = await page.getByRole('button', { name: 'Remove interval 1' }).boundingBox();
  const distance = await page.getByLabel('Distance (m)').boundingBox();
  expect(remove.y).toBeLessThan(distance.y);

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByLabel('Month', { exact: true })).toHaveCSS('width', '200px');
  const clippedLabels = await page.locator('.daily-chart .bar-label').evaluateAll((labels) =>
    labels.filter((label) => label.scrollWidth > label.clientWidth).length,
  );
  expect(clippedLabels).toBe(0);

  await page.getByRole('tab', { name: 'Pace Calculator' }).click();
  await expect(page.getByText('Scroll horizontally to see all columns.')).toBeVisible();
  const table = page.locator('#intervalPanel');
  await table.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test('calculates pace splits and switches interval modes', async ({ page }) => {
  await page.getByRole('tab', { name: 'Pace Calculator' }).click();
  await expect(page.locator('#workoutPanel')).not.toBeVisible();
  await page.getByLabel('Race Time (MM:SS)').fill('6:00');
  await page.getByRole('button', { name: 'Calculate Splits' }).click();
  await expect(page.getByRole('row').filter({ hasText: '400m' }).first()).toContainText('1:30.0');
  await page.getByRole('tab', { name: 'Sprinters' }).click();
  await expect(page.getByRole('row').filter({ hasText: '100m' }).first()).toContainText('0:22.5');
  await page.getByRole('tab', { name: 'Workout Log' }).click();
  await page.getByRole('tab', { name: 'Pace Calculator' }).click();
  await expect(page.getByLabel('Race Time (MM:SS)')).toHaveValue('6:00');
  await expect(page.getByRole('tab', { name: 'Sprinters' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Sprinters' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Distance', exact: true })).toBeFocused();
});

test('preserves an unfinished workout while switching tabs', async ({ page }) => {
  await page.getByLabel('Workout', { exact: true }).fill('Unfinished run');
  await page.getByRole('tab', { name: 'Progress' }).click();
  await page.getByRole('tab', { name: 'Workout Log' }).click();
  await expect(page.getByLabel('Workout', { exact: true })).toHaveValue('Unfinished run');
});

test('tracks monthly mileage, weekly training, and daily feelings', async ({ page }) => {
  await page.getByLabel('Workout', { exact: true }).fill('Easy run');
  await page.getByLabel('Other running (miles)').fill('3');
  await page.getByLabel('Striders (repetitions)').fill('4');
  await page.getByLabel('Strength', { exact: true }).check();
  await page.getByLabel('Core', { exact: true }).check();
  await page.getByLabel('Stretching', { exact: true }).check();
  await page.getByLabel('Tired', { exact: true }).check();
  await page.getByLabel('Cramp', { exact: true }).check();
  await page.getByLabel('Feeling notes').fill('Legs felt heavy');
  await page.getByRole('button', { name: 'Save workout' }).click();
  await page.reload();

  const entry = page.getByRole('article').filter({ hasText: 'Easy run' });
  await expect(entry).toContainText('Tired');
  await expect(entry).toContainText('Cramp');
  await entry.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByLabel('Striders (repetitions)')).toHaveValue('4');
  await expect(page.getByLabel('Tired', { exact: true })).toBeChecked();
  await page.getByLabel('Striders (repetitions)').fill('6');
  await page.getByRole('button', { name: 'Update workout' }).click();

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByText('3.0 mi', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Monthly mileage')).toContainText('3.0 mi');
  await page.getByText('Weekly details', { exact: true }).click();
  await expect(page.getByLabel('Weekly details')).toContainText('6 striders');
  await expect(page.getByLabel('Weekly details')).toContainText('Strength: 1');
  await expect(page.getByLabel('Weekly details')).toContainText('Tired, Cramp');
  await expect(page.getByLabel('Weekly details')).toContainText('Legs felt heavy');
});

test('handles older workouts, rest-day check-ins, and month and week boundaries', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('running-calculator-workouts', JSON.stringify([
      { id: 'old', date: '2026-03-31', description: 'Older run', otherMiles: 2, intervals: [] },
      { id: 'recent', date: '2026-04-13', description: 'Recent run', otherMiles: 4, intervals: [] },
    ]));
  });
  await page.reload();
  await page.getByLabel('Good', { exact: true }).check();
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Daily check-in' })).toContainText('Good');

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByLabel('Monthly mileage')).toContainText('4.0 mi');
  await page.getByLabel('Month', { exact: true }).fill('2026-03');
  await expect(page.getByLabel('Monthly mileage')).toContainText('2.0 mi');
  await page.getByText('Weekly details', { exact: true }).click();
  await expect(page.getByLabel('Weekly details')).toContainText('Recent run');
  await expect(page.getByLabel('Weekly details')).toContainText('Daily check-in');
  await expect(page.getByLabel('Weekly details')).not.toContainText('Older run');
  await page.getByLabel('Choose a day in the week').fill('2026-03-31');
  await expect(page.getByLabel('Weekly details')).toContainText('Older run');
  await expect(page.getByLabel('Weekly details')).not.toContainText('Recent run');
});