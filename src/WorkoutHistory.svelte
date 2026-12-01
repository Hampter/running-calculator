<script lang="ts">
  import type { Workout } from './workout-types';

  export let workouts: Workout[];
  export let onEdit: (workout: Workout) => void;
  export let onDelete: (id: string) => void;
</script>

    <div class="history-heading">
      <h3>History</h3>
      <span>{workouts.length} {workouts.length === 1 ? 'workout' : 'workouts'}</span>
    </div>
    {#if workouts.length === 0}
      <p class="empty-history">Saved workouts will appear here.</p>
    {:else}
      <div class="history-list">
        {#each workouts as workout (workout.id)}
          <article class="history-item">
            <div class="history-title">
              <div>
                <time datetime={workout.date}>{new Date(`${workout.date}T00:00:00`).toLocaleDateString()}</time>
                <h4>{workout.description}</h4>
              </div>
              <button class="secondary-button btn btn-outline-secondary" type="button" onclick={() => onEdit(workout)}>Edit</button>
              <button
                class="remove-button btn btn-outline-danger"
                type="button"
                aria-label="Delete workout"
                title="Delete workout"
                onclick={() => onDelete(workout.id)}
              >
                &times;
              </button>
            </div>
            <p class="mileage-summary">
              Warmup: {workout.warmupMiles || '0'} mi · Other: {workout.otherMiles || '0'} mi · Cooldown: {workout.cooldownMiles || '0'} mi
            </p>
            {#if workout.striderCount || workout.strength || workout.core || workout.stretching}
              <p class="mileage-summary">
                {workout.striderCount || 0} striders{workout.strength ? ' · Strength' : ''}{workout.core ? ' · Core' : ''}{workout.stretching ? ' · Stretching' : ''}
              </p>
            {/if}
            {#if workout.feelings?.length || workout.feelingNotes}
              <p class="mileage-summary">{workout.feelings?.join(', ')}{workout.feelings?.length && workout.feelingNotes ? ': ' : ''}{workout.feelingNotes}</p>
            {/if}
            {#if workout.intervals.length > 0}
              <ul class="saved-intervals">
                {#each workout.intervals as interval, index (`${workout.id}-${index}`)}
                  <li>
                    {interval.distance}m: target {interval.target}{interval.actual ? `, actual ${interval.actual}` : ', actual not entered'}
                  </li>
                {/each}
              </ul>
            {/if}
          </article>
        {/each}
      </div>
    {/if}
