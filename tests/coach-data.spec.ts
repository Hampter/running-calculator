import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadCoachOverview, summarizeRunner, type CoachOverview } from '../src/coach-data';

test('summarizes only the selected runner using the existing mileage calculation', () => {
  const overview: CoachOverview = {
    users: [],
    seasons: [],
    workouts: [
      { id: '1', userId: 'runner-a', date: '2026-03-01', description: 'First', otherMiles: 2, intervals: [] },
      { id: '2', userId: 'runner-a', date: '2026-03-02', description: 'Second', warmupMiles: 1, intervals: [{ distance: 1609.344, target: '5:00', actual: '5:00' }] },
      { id: '3', userId: 'runner-b', date: '2026-03-03', description: 'Other', otherMiles: 10, intervals: [] },
    ],
    races: [{ id: 'r1', user_id: 'runner-a', race_date: '2026-03-03', name: '5K', distance_meters: 5000, time_seconds: 1200 }],
  };

  expect(summarizeRunner(overview, 'runner-a')).toEqual({ workouts: 2, races: 1, miles: 4, latest: '2026-03-02' });
  expect(summarizeRunner(overview, 'runner-b')).toEqual({ workouts: 1, races: 0, miles: 10, latest: '2026-03-03' });
});

test('loads every row when the server imposes a smaller page limit', async () => {
  const users = [
    { id: '1', email: 'one@example.test', created_at: '2026-01-01', is_coach: false, is_approved: true, email_confirmed: true },
    { id: '2', email: 'two@example.test', created_at: '2026-01-02', is_coach: false, is_approved: false, email_confirmed: true },
    { id: '3', email: 'three@example.test', created_at: '2026-01-03', is_coach: false, is_approved: false, email_confirmed: false },
  ];
  const offsets: number[] = [];
  const emptyTable = {
    select: () => ({ order: () => ({ range: async () => ({ data: [], count: 0, error: null }) }) }),
  };
  const client = {
    rpc: () => ({
      range: async (start: number) => {
        offsets.push(start);
        return { data: users.slice(start, start + 2), count: users.length, error: null };
      },
    }),
    from: () => emptyTable,
  } as unknown as SupabaseClient;

  expect((await loadCoachOverview(client)).users).toEqual(users);
  expect(offsets).toEqual([0, 2]);
});