<script lang="ts">
  import type { User } from '@supabase/supabase-js';
  import WorkoutHistory from './WorkoutHistory.svelte';
  import { supabase } from './supabase';
  import { getDateKey } from './progress';
  import { writeLocalWorkouts, fromCloudWorkout, toCloudWorkout } from './workout-storage';
  import type { Workout, WorkoutInput, WorkoutInterval } from './workout-types';

  export let workouts: Workout[];
  export let currentUser: User | null;

  let workoutDate = getDateKey(new Date());
  let workoutDescription = '';
  let warmupMiles: number | string = '';
  let otherMiles: number | string = '';
  let cooldownMiles: number | string = '';
  let striderCount: number | string = '';
  let strength = false;
  let core = false;
  let stretching = false;
  let feelings: string[] = [];
  let feelingNotes = '';
  let intervals: WorkoutInterval[] = [createInterval()];
  let workoutError = '';
  let savedMessage = '';
  let editingWorkoutId: string | null = null;
  let previousUserId = currentUser?.id;

  $: if (previousUserId !== currentUser?.id) {
    previousUserId = currentUser?.id;
    resetWorkoutForm();
    savedMessage = '';
  }

  function createInterval() {
    return { distance: '', target: '', actual: '' };
  }

  function addInterval() {
    if (intervals.length < 15) intervals = [...intervals, createInterval()];
  }

  function removeInterval(index: number) {
    intervals = intervals.filter((_, intervalIndex) => intervalIndex !== index);
    if (intervals.length === 0) intervals = [createInterval()];
  }

  function editWorkout(workout: Workout) {
    editingWorkoutId = workout.id;
    workoutDate = workout.date;
    workoutDescription = workout.description;
    warmupMiles = workout.warmupMiles ?? '';
    otherMiles = workout.otherMiles ?? '';
    cooldownMiles = workout.cooldownMiles ?? '';
    striderCount = workout.striderCount ?? '';
    strength = workout.strength ?? false;
    core = workout.core ?? false;
    stretching = workout.stretching ?? false;
    feelings = [...(workout.feelings || [])];
    feelingNotes = workout.feelingNotes ?? '';
    intervals = workout.intervals.length ? workout.intervals.map((interval) => ({ ...interval })) : [createInterval()];
    workoutError = '';
    savedMessage = '';
    document.getElementById('workoutDate')?.focus();
  }

  function resetWorkoutForm() {
    editingWorkoutId = null;
    workoutDate = getDateKey(new Date());
    workoutDescription = '';
    warmupMiles = '';
    otherMiles = '';
    cooldownMiles = '';
    striderCount = '';
    strength = false;
    core = false;
    stretching = false;
    feelings = [];
    feelingNotes = '';
    intervals = [createInterval()];
    workoutError = '';
  }

  async function saveWorkout(event: SubmitEvent) {
    event.preventDefault();
    workoutError = '';
    savedMessage = '';

    if (!workoutDate) {
      workoutError = 'Add a date to save this entry.';
      return;
    }

    const enteredIntervals = intervals.filter(
      (interval) => interval.distance || interval.target || interval.actual,
    );
    if (enteredIntervals.some((interval) => !interval.distance || !interval.target)) {
      workoutError = 'Each interval needs a distance and target time. Actual time can be added later.';
      return;
    }

    const workout: WorkoutInput = {
      date: workoutDate,
      description: workoutDescription.trim() || 'Daily check-in',
      warmupMiles: warmupMiles === '' ? '' : Number(warmupMiles),
      otherMiles: otherMiles === '' ? '' : Number(otherMiles),
      cooldownMiles: cooldownMiles === '' ? '' : Number(cooldownMiles),
      striderCount: Number(striderCount) || 0,
      strength,
      core,
      stretching,
      feelings: [...feelings],
      feelingNotes: feelingNotes.trim(),
      intervals: enteredIntervals,
    };

    if (supabase) {
      if (!currentUser) {
        workoutError = 'Sign in before saving a workout.';
        return;
      }

        const payload = toCloudWorkout(currentUser.id, workout);
      const query = editingWorkoutId
        ? supabase.from('workouts').update(payload).eq('id', editingWorkoutId).eq('user_id', currentUser.id)
        : supabase.from('workouts').insert(payload);
      const { data, error } = await query.select().single();

      if (error) {
        workoutError = `Could not save workout: ${error.message}`;
        return;
      }
      const savedWorkout = fromCloudWorkout(data);
      workouts = editingWorkoutId
        ? workouts.map((existing) => existing.id === editingWorkoutId ? savedWorkout : existing)
        : [savedWorkout, ...workouts];
    } else {
      const savedWorkout: Workout = { ...workout, id: editingWorkoutId || `${Date.now()}-${Math.random().toString(36).slice(2)}` };
      const nextWorkouts = editingWorkoutId
        ? workouts.map((existing) => existing.id === editingWorkoutId ? savedWorkout : existing)
        : [savedWorkout, ...workouts];
      try {
        writeLocalWorkouts(nextWorkouts);
      } catch {
        workoutError = 'Could not save workout on this device.';
        return;
      }
      workouts = nextWorkouts;
    }

    resetWorkoutForm();
    savedMessage = supabase ? 'Workout saved to your account.' : 'Workout saved on this device.';
  }

  async function deleteWorkout(id: string) {
    if (supabase) {
      if (!currentUser) return;
      const { error } = await supabase.from('workouts').delete().eq('id', id);
      if (error) {
        workoutError = `Could not delete workout: ${error.message}`;
        return;
      }
    }
    workouts = workouts.filter((workout) => workout.id !== id);
    if (!supabase) writeLocalWorkouts(workouts);
    if (editingWorkoutId === id) resetWorkoutForm();
  }
</script>

    <h2 id="workoutLogTitle">Workout Log</h2>
    <p class="instructions">Record a completed workout, including interval targets and actual times.</p>

    <form onsubmit={saveWorkout}>
      <div class="form-grid">
        <div class="field-group">
          <label for="workoutDate">Workout date</label>
          <input class="form-control" id="workoutDate" type="date" bind:value={workoutDate} required />
        </div>
        <div class="field-group">
          <label for="workoutDescription">Workout</label>
          <textarea class="form-control"
            id="workoutDescription"
            bind:value={workoutDescription}
            placeholder="e.g. 2x(300m, 400m, 200m) at threshold"
            rows="2"
          ></textarea>
        </div>
        <div class="field-group">
          <label for="warmupMiles">Warmup (miles)</label>
          <input class="form-control" id="warmupMiles" type="number" min="0" step="0.1" bind:value={warmupMiles} />
        </div>
        <div class="field-group">
          <label for="cooldownMiles">Cooldown (miles)</label>
          <input class="form-control" id="cooldownMiles" type="number" min="0" step="0.1" bind:value={cooldownMiles} />
        </div>
        <div class="field-group">
          <label for="otherMiles">Other running (miles)</label>
          <input class="form-control" id="otherMiles" type="number" min="0" step="0.1" bind:value={otherMiles} />
        </div>
        <div class="field-group">
          <label for="striderCount">Striders (repetitions)</label>
          <input class="form-control" id="striderCount" type="number" min="0" step="1" bind:value={striderCount} aria-describedby="striderDistanceHint" />
          <small id="striderDistanceHint">Strider distance is not included in mileage totals.</small>
        </div>
      </div>

      <fieldset class="check-group">
        <legend>Supplemental training</legend>
        <div class="check-options">
          <label><input class="form-check-input" type="checkbox" bind:checked={strength} /> Strength</label>
          <label><input class="form-check-input" type="checkbox" bind:checked={core} /> Core</label>
          <label><input class="form-check-input" type="checkbox" bind:checked={stretching} /> Stretching</label>
        </div>
      </fieldset>
      <fieldset class="check-group">
        <legend>How did you feel?</legend>
        <div class="check-options">
          {#each ['Good', 'Not good', 'Tired', 'Cramp'] as feeling (feeling)}
            <label><input class="form-check-input" type="checkbox" bind:group={feelings} value={feeling} /> {feeling}</label>
          {/each}
        </div>
      </fieldset>
      <div class="field-group">
        <label for="feelingNotes">Feeling notes</label>
        <textarea class="form-control" id="feelingNotes" bind:value={feelingNotes} rows="2"></textarea>
      </div>

      <div class="interval-heading">
        <div>
          <h3>Intervals</h3>
          <p>Enter one row per rep, up to 15. Actual time is optional.</p>
        </div>
        <button class="secondary-button btn btn-outline-secondary" type="button" onclick={addInterval} disabled={intervals.length >= 15}>
          Add interval
        </button>
      </div>

      <div class="interval-list">
        {#each intervals as interval, index (index)}
          <div class="interval-row">
            <span class="interval-number">{index + 1}</span>
            <div>
              <label for={`intervalDistance-${index}`}>Distance (m)</label>
              <input class="form-control"
                id={`intervalDistance-${index}`}
                type="number"
                min="1"
                step="1"
                bind:value={interval.distance}
                placeholder="400"
              />
            </div>
            <div>
              <label for={`intervalTarget-${index}`}>Target time</label>
              <input class="form-control"
                id={`intervalTarget-${index}`}
                type="text"
                bind:value={interval.target}
                placeholder="e.g. 1:15"
              />
            </div>
            <div>
              <label for={`intervalActual-${index}`}>Actual time</label>
              <input class="form-control"
                id={`intervalActual-${index}`}
                type="text"
                bind:value={interval.actual}
                placeholder="e.g. 1:14"
              />
            </div>
            <button
              class="remove-button btn btn-outline-danger"
              type="button"
              aria-label={`Remove interval ${index + 1}`}
              title="Remove interval"
              onclick={() => removeInterval(index)}
            >
              &times;
            </button>
          </div>
        {/each}
      </div>

      {#if workoutError}<p class="form-message error" role="alert">{workoutError}</p>{/if}
      {#if savedMessage}<p class="form-message success" role="status">{savedMessage}</p>{/if}
      <button class="calculate-button save-button btn btn-primary" type="submit">{editingWorkoutId ? 'Update workout' : 'Save workout'}</button>
      {#if editingWorkoutId}
        <button class="secondary-button btn btn-outline-secondary" type="button" onclick={resetWorkoutForm}>Cancel editing</button>
      {/if}
    </form>

    <WorkoutHistory {workouts} onEdit={editWorkout} onDelete={deleteWorkout} />
    <p class="storage-note">
      {supabase ? 'Workouts are saved to your account.' : 'These entries are stored only in this browser on this device.'}
    </p>
