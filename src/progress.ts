import type { Workout } from './workout-types';

export function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getWeekStart(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function getWeekEnd(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

export function sumWorkoutMiles(workouts: Workout[]): number {
  return workouts.reduce((total, workout) => {
    const warmup = Number(workout.warmupMiles) || 0;
    const other = Number(workout.otherMiles) || 0;
    const cooldown = Number(workout.cooldownMiles) || 0;
    const intervalMeters = workout.intervals.reduce(
      (sum, interval) => sum + (Number(interval.distance) || 0),
      0,
    );
    return total + warmup + other + cooldown + intervalMeters / 1609.344;
  }, 0);
}

export function buildDailyMileage(workouts: Workout[], endDate: string) {
  const end = new Date(`${endDate}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (6 - index));
    const dateKey = date.toISOString().slice(0, 10);
    const miles = sumWorkoutMiles(workouts.filter((workout) => workout.date === dateKey));
    return {
      date: dateKey,
      label: `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getUTCDay()]} ${date.getUTCMonth() + 1}/${date.getUTCDate()}`,
      miles,
    };
  });
}

export function buildWeeklyMileage(workouts: Workout[], endDate: string) {
  const finalWeek = new Date(`${getWeekStart(endDate)}T00:00:00Z`);
  const totals = new Map<string, number>();
  for (const workout of workouts) {
    const start = getWeekStart(workout.date);
    totals.set(start, (totals.get(start) || 0) + sumWorkoutMiles([workout]));
  }

  return Array.from({ length: 8 }, (_, index) => {
    const start = new Date(finalWeek);
    start.setUTCDate(finalWeek.getUTCDate() - (7 * (7 - index)));
    const dateKey = start.toISOString().slice(0, 10);
    return { date: dateKey, label: `${start.getUTCMonth() + 1}/${start.getUTCDate()}`, miles: totals.get(dateKey) || 0 };
  });
}

function parseWorkoutTime(time: string): number {
  if (typeof time !== 'string' || !time.trim()) return Number.NaN;
  const parts = time.trim().split(':');
  if (parts.length === 1) {
    const seconds = Number(parts[0]);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : Number.NaN;
  }
  if (parts.length !== 2) return Number.NaN;
  const minutes = Number(parts[0]);
  const seconds = Number(parts[1]);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || minutes < 0 || seconds < 0 || seconds >= 60) {
    return Number.NaN;
  }
  return minutes * 60 + seconds;
}

export function getIntervalResults(workout: Workout) {
  return workout.intervals
    .map((interval, index) => {
      const target = parseWorkoutTime(interval.target);
      const actual = parseWorkoutTime(interval.actual);
      return { index, target, actual, hit: actual <= target };
    })
    .filter((result) => Number.isFinite(result.target) && Number.isFinite(result.actual));
}