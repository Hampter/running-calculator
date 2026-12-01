import { expect, test } from '@playwright/test';
import { fromCloudWorkout, toCloudWorkout } from '../src/workout-storage';
import type { Workout } from '../src/workout-types';

test('preserves workout details in the cloud storage mapping', () => {
  const workout: Workout = {
    id: 'workout-1',
    date: '2026-04-15',
    description: 'Threshold reps',
    warmupMiles: 1,
    otherMiles: 2,
    cooldownMiles: 0.5,
    striderCount: 4,
    strength: true,
    core: true,
    stretching: false,
    feelings: ['Tired', 'Cramp'],
    feelingNotes: 'Legs felt heavy',
    intervals: [{ distance: 400, target: '1:30', actual: '1:25' }],
  };

  const row = toCloudWorkout('runner-1', workout);
  expect(row.user_id).toBe('runner-1');
  expect(fromCloudWorkout({ ...row, id: workout.id })).toEqual(workout);
});

test('provides defaults for older workouts in the cloud mapping', () => {
  const row = toCloudWorkout('runner-1', {
    date: '2026-04-15',
    description: 'Older run',
    intervals: [],
  });

  expect(row).toMatchObject({
    warmup_miles: 0,
    other_miles: 0,
    cooldown_miles: 0,
    strider_count: 0,
    strength: false,
    core: false,
    stretching: false,
    feelings: [],
    feeling_notes: '',
  });
});