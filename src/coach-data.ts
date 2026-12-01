import type { SupabaseClient } from '@supabase/supabase-js';
import { fromCloudWorkout } from './workout-storage';
import { sumWorkoutMiles } from './progress';
import type { Workout } from './workout-types';

export interface CoachUser {
  id: string;
  email: string | null;
  created_at: string;
  is_coach: boolean;
  is_approved: boolean;
  email_confirmed: boolean;
}

export interface CoachRace {
  id: string;
  user_id: string;
  race_date: string;
  name: string;
  distance_meters: number;
  time_seconds: number;
}

export interface CoachSeason {
  user_id: string;
  season_start: string;
  season_end: string;
}

export interface CoachWorkout extends Workout {
  userId: string;
}

export interface CoachOverview {
  users: CoachUser[];
  workouts: CoachWorkout[];
  races: CoachRace[];
  seasons: CoachSeason[];
}

interface CloudWorkoutRow {
  id: string;
  user_id: string;
  workout_date: string;
  description: string;
  warmup_miles: number;
  other_miles: number;
  cooldown_miles: number;
  strider_count?: number;
  strength?: boolean;
  core?: boolean;
  stretching?: boolean;
  feelings?: string[];
  feeling_notes?: string;
  intervals: Workout['intervals'];
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null; count: number | null }>;

async function loadPages<T>(getPage: (start: number, end: number) => Page<T>): Promise<T[]> {
  const pageSize = 500;
  const rows: T[] = [];
  while (true) {
    const { data, error, count } = await getPage(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Unable to load coach data.');
    if (data.length === 0 && count !== null && rows.length < count) {
      throw new Error('Unable to load all coach data.');
    }
    rows.push(...data);
    if (count !== null ? rows.length >= count : data.length < pageSize) return rows;
  }
}

export async function loadCoachOverview(client: SupabaseClient): Promise<CoachOverview> {
  const [users, workoutRows, races, seasons] = await Promise.all([
    loadPages<CoachUser>((start, end) => client.rpc('coach_list_users', {}, { count: 'exact' }).range(start, end)),
    loadPages<CloudWorkoutRow>((start, end) => client.from('workouts').select('*', { count: 'exact' }).order('id').range(start, end)),
    loadPages<CoachRace>((start, end) => client.from('race_results').select('*', { count: 'exact' }).order('id').range(start, end)),
    loadPages<CoachSeason>((start, end) => client.from('season_settings').select('*', { count: 'exact' }).order('user_id').range(start, end)),
  ]);
  return {
    users,
    workouts: workoutRows.map((row) => ({ ...fromCloudWorkout(row), userId: row.user_id })),
    races,
    seasons,
  };
}

export function summarizeRunner(overview: CoachOverview, userId: string) {
  const workouts = overview.workouts.filter((workout) => workout.userId === userId);
  const races = overview.races.filter((race) => race.user_id === userId);
  return {
    workouts: workouts.length,
    races: races.length,
    miles: sumWorkoutMiles(workouts),
    latest: workouts.reduce((date, workout) => workout.date > date ? workout.date : date, ''),
  };
}