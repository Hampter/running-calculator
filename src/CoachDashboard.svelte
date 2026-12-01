<script lang="ts">
  import type { User } from '@supabase/supabase-js';
  import { supabase } from './supabase';
  import { loadCoachOverview, summarizeRunner, type CoachOverview, type CoachUser } from './coach-data';
  import { sumWorkoutMiles } from './progress';

  export let user: User;

  let overview: CoachOverview | null = null;
  let selectedUserId: string | null = null;
  let deleteConfirmation = '';
  let confirmingDelete = false;
  let busy = false;
  let loading = true;
  let errorMessage = '';
  let successMessage = '';

  $: selectedUser = overview?.users.find((runner) => runner.id === selectedUserId) ?? null;
  $: selectedWorkouts = overview?.workouts.filter((workout) => workout.userId === selectedUserId)
    .sort((first, second) => second.date.localeCompare(first.date)) ?? [];
  $: selectedRaces = overview?.races.filter((race) => race.user_id === selectedUserId)
    .sort((first, second) => second.race_date.localeCompare(first.race_date)) ?? [];
  $: selectedSeason = overview?.seasons.find((season) => season.user_id === selectedUserId) ?? null;
  $: teamMiles = overview ? sumWorkoutMiles(overview.workouts) : 0;

  void refresh();

  async function refresh() {
    if (!supabase) return;
    loading = true;
    errorMessage = '';
    try {
      overview = await loadCoachOverview(supabase);
    } catch (error) {
      overview = null;
      errorMessage = `Could not load coach data: ${error instanceof Error ? error.message : 'Please try again.'}`;
    } finally {
      loading = false;
    }
  }

  async function invokeAction(body: Record<string, string>) {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.functions.invoke('coach-users', { body });
    if (error) {
      let message = error.message;
      if (error.context instanceof Response) {
        try {
          const result = await error.context.clone().json();
          if (typeof result.message === 'string') message = result.message;
        } catch {}
      }
      throw new Error(message);
    }
    return data as { message: string };
  }

  async function approveRunner(runner: CoachUser) {
    busy = true;
    errorMessage = '';
    successMessage = '';
    try {
      await invokeAction({ action: 'approve', userId: runner.id });
      successMessage = `${runner.email || 'Runner'} approved.`;
      await refresh();
    } catch (error) {
      errorMessage = `Could not approve runner: ${error instanceof Error ? error.message : 'Please try again.'}`;
    } finally {
      busy = false;
    }
  }

  function selectRunner(runner: CoachUser) {
    selectedUserId = runner.id;
    confirmingDelete = false;
    deleteConfirmation = '';
    errorMessage = '';
    successMessage = '';
  }

  async function deleteRunner(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedUser?.email || selectedUser.is_coach || selectedUser.id === user.id) return;
    if (deleteConfirmation.trim().toLowerCase() !== selectedUser.email.toLowerCase()) {
      errorMessage = 'Enter the runner’s email address to confirm deletion.';
      return;
    }
    busy = true;
    errorMessage = '';
    successMessage = '';
    try {
      await invokeAction({ action: 'delete', userId: selectedUser.id, email: deleteConfirmation.trim() });
      selectedUserId = null;
      confirmingDelete = false;
      deleteConfirmation = '';
      successMessage = 'Runner and account data deleted.';
      await refresh();
    } catch (error) {
      errorMessage = `Could not delete runner: ${error instanceof Error ? error.message : 'Please try again.'}`;
    } finally {
      busy = false;
    }
  }

  function formatRaceTime(totalSeconds: number) {
    const hundredths = Math.round(Number(totalSeconds) * 100);
    return `${Math.floor(hundredths / 6000)}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')}`;
  }
</script>

<section aria-labelledby="coachTitle">
  <h2 id="coachTitle">Coach</h2>

  {#if errorMessage}<p class="form-message error" role="alert">{errorMessage}</p>{/if}
  {#if successMessage}<p class="form-message success" role="status">{successMessage}</p>{/if}

  {#if loading}
    <p>Loading coach data...</p>
  {:else if overview}
    <h3 class="section-title">Team overview</h3>
    <div class="summary-grid" aria-label="Team totals">
      <article class="summary-item"><span>Accounts</span><strong>{overview.users.length}</strong></article>
      <article class="summary-item"><span>Workouts</span><strong>{overview.workouts.length}</strong></article>
      <article class="summary-item"><span>Races</span><strong>{overview.races.length}</strong></article>
      <article class="summary-item"><span>Workout miles</span><strong>{teamMiles.toFixed(1)} mi</strong></article>
    </div>

    <h3 class="section-title">Runners</h3>
    {#if overview.users.length === 0}
      <p class="empty-history">No accounts yet.</p>
    {:else}
      <p class="table-scroll-hint d-sm-none">Scroll horizontally to see all columns.</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard users to scroll the table.) -->
      <div class="table-container" role="region" aria-label="Runners table" tabindex="0">
        <table class="coach-table table table-bordered align-middle">
          <thead><tr><th scope="col">Account</th><th scope="col">Access</th><th scope="col">Workouts</th><th scope="col">Races</th><th scope="col">Miles</th><th scope="col">Latest workout</th><th scope="col">Details</th></tr></thead>
          <tbody>
            {#each overview.users as runner (runner.id)}
              {@const summary = summarizeRunner(overview, runner.id)}
              <tr>
                <td>{runner.email || runner.id}{runner.is_coach ? ' (coach)' : ''}</td>
                <td>
                  {#if runner.is_coach}
                    Coach
                  {:else if !runner.email_confirmed}
                    Email unconfirmed
                  {:else if runner.is_approved}
                    Approved
                  {:else}
                    <button class="secondary-button btn btn-outline-secondary" type="button" disabled={busy} aria-label={`Approve ${runner.email || runner.id}`} onclick={() => approveRunner(runner)}>Approve</button>
                  {/if}
                </td>
                <td>{summary.workouts}</td><td>{summary.races}</td><td>{summary.miles.toFixed(1)}</td><td>{summary.latest || '—'}</td>
                <td><button class="secondary-button btn btn-outline-secondary" type="button" aria-label={`View ${runner.email || runner.id}`} onclick={() => selectRunner(runner)}>View</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}

    {#if selectedUser}
      <section class="runner-details" aria-labelledby="runnerDetailsTitle">
        <div class="history-heading">
          <h3 id="runnerDetailsTitle">{selectedUser.email || selectedUser.id}</h3>
          <button class="secondary-button btn btn-outline-secondary" type="button" onclick={() => (selectedUserId = null)}>Close</button>
        </div>
        <p class="mileage-summary">Season: {selectedSeason ? `${selectedSeason.season_start} to ${selectedSeason.season_end}` : 'Not set'}</p>
        <h3 class="section-title">Workouts</h3>
        {#if selectedWorkouts.length === 0}
          <p class="empty-history">No workouts.</p>
        {:else}
          <div class="history-list">
            {#each selectedWorkouts as workout (workout.id)}
              <article class="history-item">
                <strong>{workout.date}: {workout.description}</strong>
                <p class="mileage-summary">Warmup: {workout.warmupMiles || 0} mi · Other: {workout.otherMiles || 0} mi · Cooldown: {workout.cooldownMiles || 0} mi</p>
                <p class="mileage-summary">{workout.striderCount || 0} striders{workout.strength ? ' · Strength' : ''}{workout.core ? ' · Core' : ''}{workout.stretching ? ' · Stretching' : ''}</p>
                {#if workout.feelings?.length || workout.feelingNotes}
                  <p class="mileage-summary">{workout.feelings?.join(', ')}{workout.feelings?.length && workout.feelingNotes ? ': ' : ''}{workout.feelingNotes}</p>
                {/if}
                {#if workout.intervals.length}
                  <ul class="saved-intervals">
                    {#each workout.intervals as interval, index (index)}
                      <li>{interval.distance}m: target {interval.target}{interval.actual ? `, actual ${interval.actual}` : ', actual not entered'}</li>
                    {/each}
                  </ul>
                {/if}
              </article>
            {/each}
          </div>
        {/if}
        <h3 class="section-title">Race results</h3>
        {#if selectedRaces.length === 0}
          <p class="empty-history">No race results.</p>
        {:else}
          <p class="table-scroll-hint d-sm-none">Scroll horizontally to see all columns.</p>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard users to scroll the table.) -->
          <div class="table-container" role="region" aria-label="Runner race results table" tabindex="0">
            <table class="coach-table table table-bordered align-middle">
              <thead><tr><th scope="col">Date</th><th scope="col">Race</th><th scope="col">Distance</th><th scope="col">Time</th></tr></thead>
              <tbody>{#each selectedRaces as race (race.id)}<tr><td>{race.race_date}</td><td>{race.name}</td><td>{race.distance_meters}m</td><td>{formatRaceTime(race.time_seconds)}</td></tr>{/each}</tbody>
            </table>
          </div>
        {/if}
        {#if !selectedUser.is_coach && selectedUser.id !== user.id && selectedUser.email}
          {#if confirmingDelete}
            <form class="delete-form" onsubmit={deleteRunner}>
              <p>Permanently delete this account and its workouts, races, and season settings.</p>
              <label for="deleteConfirmation">Confirm runner email</label>
              <input class="form-control" id="deleteConfirmation" type="email" bind:value={deleteConfirmation} required />
              <div class="delete-actions">
                <button class="danger-button btn btn-outline-danger" type="submit" disabled={busy}>Delete account and data</button>
                <button class="secondary-button btn btn-outline-secondary" type="button" disabled={busy} onclick={() => (confirmingDelete = false)}>Cancel</button>
              </div>
            </form>
          {:else}
            <button class="danger-button delete-trigger btn btn-outline-danger" type="button" onclick={() => (confirmingDelete = true)}>Delete runner</button>
          {/if}
        {/if}
      </section>
    {/if}
  {:else}
    <button class="secondary-button btn btn-outline-secondary" type="button" onclick={refresh}>Retry</button>
  {/if}
</section>

<style>
  .section-title { margin: 24px 0 12px; }
  .coach-table { text-align: left; }
  .runner-details { margin-top: 28px; padding-top: 4px; border-top: 1px solid #d1d5db; overflow-wrap: anywhere; }
  .delete-trigger, .delete-form { margin-top: 24px; }
  .delete-form { max-width: 400px; }
  .delete-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
</style>