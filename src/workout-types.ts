export interface WorkoutInterval {
  distance: number | string;
  target: string;
  actual: string;
}

export interface Workout {
  id: string;
  date: string;
  description: string;
  warmupMiles?: number | string;
  otherMiles?: number | string;
  cooldownMiles?: number | string;
  striderCount?: number | string;
  strength?: boolean;
  core?: boolean;
  stretching?: boolean;
  feelings?: string[];
  feelingNotes?: string;
  intervals: WorkoutInterval[];
}

export type WorkoutInput = Omit<Workout, 'id'>;