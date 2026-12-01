import type { SupabaseClient } from '@supabase/supabase-js';

export interface SeasonRange {
  start: string;
  end: string;
}

export async function loadSeason(client: SupabaseClient, userId: string): Promise<SeasonRange | null> {
  const { data, error } = await client.from('season_settings')
    .select('season_start, season_end')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? { start: data.season_start, end: data.season_end } : null;
}

export async function saveSeason(client: SupabaseClient, userId: string, range: SeasonRange): Promise<void> {
  const { error } = await client.from('season_settings').upsert({
    user_id: userId,
    season_start: range.start,
    season_end: range.end,
  });
  if (error) throw error;
}