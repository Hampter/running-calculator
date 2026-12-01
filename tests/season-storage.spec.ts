import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadSeason, saveSeason } from '../src/season-storage';

test('loads and saves season dates for the specified user', async () => {
  const requests: unknown[] = [];
  const client = {
    from(table: string) {
      expect(table).toBe('season_settings');
      return {
        select(columns: string) {
          expect(columns).toBe('season_start, season_end');
          return {
            eq(field: string, value: string) {
              requests.push({ field, value });
              return { maybeSingle: async () => ({ data: { season_start: '2026-08-01', season_end: '2027-03-01' }, error: null }) };
            },
          };
        },
        upsert(values: unknown) {
          requests.push(values);
          return Promise.resolve({ error: null });
        },
      };
    },
  } as unknown as SupabaseClient;

  expect(await loadSeason(client, 'runner-1')).toEqual({ start: '2026-08-01', end: '2027-03-01' });
  await saveSeason(client, 'runner-1', { start: '2026-08-01', end: '2027-03-01' });
  expect(requests).toEqual([
    { field: 'user_id', value: 'runner-1' },
    { user_id: 'runner-1', season_start: '2026-08-01', season_end: '2027-03-01' },
  ]);
});

test('propagates season storage errors', async () => {
  const client = {
    from() {
      return { upsert: async () => ({ error: new Error('Permission denied') }) };
    },
  } as unknown as SupabaseClient;
  await expect(saveSeason(client, 'runner-1', { start: '2026-01-01', end: '2026-12-31' })).rejects.toThrow('Permission denied');
});