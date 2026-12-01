<script lang="ts">
  import type { User } from '@supabase/supabase-js';
  import { supabase } from './supabase';

  interface RaceResult {
    id: string;
    race_date: string;
    name: string;
    distance_meters: number;
    time_seconds: number;
    created_at: string;
  }

  export let user: User | null = null;
  export let seasonStart: string;
  export let seasonEnd: string;

  const storageKey = 'running-calculator-races';
  let races: RaceResult[] = [];
  let raceDate = localDate();
  let raceName = '';
  let distance: number | string = '';
  let time = '';
  let editingId: string | null = null;
  let errorMessage = '';
  let successMessage = '';
  let loading = false;
  let previousUserId: string | null | undefined;

  $: userId = user?.id ?? null;
  $: if (userId !== previousUserId) {
    previousUserId = userId;
    races = [];
    resetForm();
    if (!supabase || userId) void loadRaces(userId);
  }
  $: seasonRaces = races
    .filter((race) => race.race_date >= seasonStart && race.race_date <= seasonEnd)
    .sort((first, second) => first.race_date.localeCompare(second.race_date) || first.created_at.localeCompare(second.created_at));
  $: comparisons = seasonRaces.map((race, index) => {
    const previous = seasonRaces.slice(0, index).reverse().find(
      (candidate) => Number(candidate.distance_meters) === Number(race.distance_meters),
    );
    return { ...race, difference: previous ? Number(race.time_seconds) - Number(previous.time_seconds) : null };
  }).reverse();

  function localDate() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function parseTime(value: string) {
    const trimmed = value.trim();
    if (!/^\d+(?::[0-5]\d(?:\.\d{1,2})?|\.\d{1,2})?$/.test(trimmed)) return NaN;
    const parts = trimmed.split(':').map(Number);
    const seconds = parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
    return seconds > 0 ? seconds : NaN;
  }

  function formatTime(value: number) {
    const hundredths = Math.round(Number(value) * 100);
    const minutes = Math.floor(hundredths / 6000);
    const seconds = (hundredths % 6000) / 100;
    return `${minutes}:${seconds.toFixed(2).padStart(5, '0')}`;
  }

  async function loadRaces(accountId: string | null) {
    loading = true;
    errorMessage = '';
    if (supabase && accountId) {
      const { data, error } = await supabase.from('race_results').select('*')
        .eq('user_id', accountId).order('race_date', { ascending: false });
      if (userId !== accountId) return;
      if (error) errorMessage = `Could not load race results: ${error.message}`;
      else races = data;
    } else {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
        races = Array.isArray(stored) ? stored : [];
      } catch {
        errorMessage = 'Could not load race results on this device.';
      }
    }
    loading = false;
  }

  function resetForm() {
    editingId = null;
    raceDate = localDate();
    raceName = '';
    distance = '';
    time = '';
    errorMessage = '';
  }

  function editRace(race: RaceResult) {
    editingId = race.id;
    raceDate = race.race_date;
    raceName = race.name;
    distance = Number(race.distance_meters);
    time = formatTime(race.time_seconds);
    errorMessage = '';
    successMessage = '';
    document.getElementById('raceDate')?.focus();
  }

  async function saveRace(event: SubmitEvent) {
    event.preventDefault();
    errorMessage = '';
    successMessage = '';
    const seconds = parseTime(time);
    if (!raceDate || !raceName.trim() || !Number.isFinite(Number(distance)) || Number(distance) <= 0 || !Number.isFinite(seconds)) {
      errorMessage = 'Enter a race name, date, distance and valid time (seconds or M:SS).';
      return;
    }
    const record = {
      race_date: raceDate,
      name: raceName.trim(),
      distance_meters: Number(distance),
      time_seconds: seconds,
    };
    if (supabase) {
      if (!userId) return;
      const query = editingId
        ? supabase.from('race_results').update(record).eq('id', editingId).eq('user_id', userId)
        : supabase.from('race_results').insert({ ...record, user_id: userId });
      const { data, error } = await query.select().single();
      if (error) {
        errorMessage = `Could not save race: ${error.message}`;
        return;
      }
      races = editingId ? races.map((race) => race.id === editingId ? data : race) : [data, ...races];
    } else {
      const existing = races.find((race) => race.id === editingId);
      const saved = { ...record, id: editingId || crypto.randomUUID(), created_at: existing?.created_at || new Date().toISOString() };
      const next = editingId ? races.map((race) => race.id === editingId ? saved : race) : [saved, ...races];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        errorMessage = 'Could not save race on this device.';
        return;
      }
      races = next;
    }
    resetForm();
    successMessage = 'Race saved.';
  }

  async function deleteRace(race: RaceResult) {
    if (!window.confirm(`Delete ${race.name}?`)) return;
    errorMessage = '';
    if (supabase) {
      const { error } = await supabase.from('race_results').delete().eq('id', race.id).eq('user_id', userId);
      if (error) {
        errorMessage = `Could not delete race: ${error.message}`;
        return;
      }
    } else {
      try {
        localStorage.setItem(storageKey, JSON.stringify(races.filter((item) => item.id !== race.id)));
      } catch {
        errorMessage = 'Could not delete race on this device.';
        return;
      }
    }
    races = races.filter((item) => item.id !== race.id);
    if (editingId === race.id) resetForm();
  }
</script>

<section aria-labelledby="raceTitle">
  <h2 id="raceTitle">Race Results</h2>
  <form onsubmit={saveRace}>
    <div class="race-fields">
      <div><label for="raceDate">Race date</label><input class="form-control" id="raceDate" type="date" bind:value={raceDate} required /></div>
      <div><label for="raceName">Race</label><input class="form-control" id="raceName" type="text" bind:value={raceName} required /></div>
      <div><label for="raceDistanceMeters">Distance (m)</label><input class="form-control" id="raceDistanceMeters" type="number" min="1" step="0.01" bind:value={distance} required /></div>
      <div><label for="raceResultTime">Time (M:SS or seconds)</label><input class="form-control" id="raceResultTime" type="text" bind:value={time} placeholder="e.g. 18:30" required /></div>
    </div>
    {#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}
    {#if successMessage}<p class="success" role="status">{successMessage}</p>{/if}
    <button class="primary btn btn-primary" type="submit">{editingId ? 'Update race' : 'Save race'}</button>
    {#if editingId}<button class="secondary btn btn-outline-secondary" type="button" onclick={resetForm}>Cancel editing</button>{/if}
  </form>

  <h3>Results for {seasonStart} to {seasonEnd}</h3>
  {#if loading}
    <p>Loading race results...</p>
  {:else if comparisons.length === 0}
    <p>No race results in this season.</p>
  {:else}
    <p class="table-scroll-hint d-sm-none">Scroll horizontally to see all columns.</p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard users to scroll the table.) -->
    <div class="results-table" role="region" aria-label="Race results table" tabindex="0">
      <table class="table table-bordered align-middle">
        <thead><tr><th>Date</th><th>Race</th><th>Distance</th><th>Time</th><th>Since previous</th><th>Actions</th></tr></thead>
        <tbody>
          {#each comparisons as race (race.id)}
            <tr>
              <td>{race.race_date}</td><td>{race.name}</td><td>{race.distance_meters}m</td><td>{formatTime(race.time_seconds)}</td>
              <td>{race.difference === null ? 'First at distance' : `${race.difference > 0 ? '+' : race.difference < 0 ? '-' : ''}${Math.abs(race.difference).toFixed(2)}s`}</td>
              <td><button class="secondary btn btn-outline-secondary" type="button" onclick={() => editRace(race)}>Edit</button> <button class="secondary btn btn-outline-secondary" type="button" onclick={() => deleteRace(race)}>Delete</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  h3 { margin: 1.75rem 0 .75rem; }
  .primary { width: 100%; margin: 1rem 0; }
</style>