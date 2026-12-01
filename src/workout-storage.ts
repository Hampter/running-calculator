import type { Workout, WorkoutInput, WorkoutInterval } from './workout-types';

const storageKey = 'running-calculator-workouts';

interface CloudWorkout {
  id: string;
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
  intervals: WorkoutInterval[];
}

export function readLocalWorkouts(): Workout[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function writeLocalWorkouts(workouts: Workout[]): void {
  localStorage.setItem(storageKey, JSON.stringify(workouts));
}

export function fromCloudWorkout(row: CloudWorkout): Workout {
  return {
    id: row.id,
    date: row.workout_date,
    description: row.description,
    warmupMiles: Number(row.warmup_miles),
    otherMiles: Number(row.other_miles),
    cooldownMiles: Number(row.cooldown_miles),
    striderCount: row.strider_count ?? 0,
    strength: row.strength ?? false,
    core: row.core ?? false,
    stretching: row.stretching ?? false,
    feelings: Array.isArray(row.feelings) ? row.feelings : [],
    feelingNotes: row.feeling_notes ?? '',
    intervals: Array.isArray(row.intervals) ? row.intervals : [],
  };
}

export function toCloudWorkout(userId: string, workout: WorkoutInput) {
  return {
    user_id: userId,
    workout_date: workout.date,
    description: workout.description,
    warmup_miles: Number(workout.warmupMiles) || 0,
    other_miles: Number(workout.otherMiles) || 0,
    cooldown_miles: Number(workout.cooldownMiles) || 0,
    strider_count: Number(workout.striderCount) || 0,
    strength: Boolean(workout.strength),
    core: Boolean(workout.core),
    stretching: Boolean(workout.stretching),
    feelings: workout.feelings || [],
    feeling_notes: workout.feelingNotes || '',
    intervals: workout.intervals || [],
  };
}