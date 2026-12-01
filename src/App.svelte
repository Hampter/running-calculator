<script lang="ts">
  import { onMount } from 'svelte';
  import type { User } from '@supabase/supabase-js';
  import type { Workout } from './workout-types';
  import { supabase } from './supabase';
  import RaceLog from './RaceLog.svelte';
  import PaceCalculator from './PaceCalculator.svelte';
  import ProgressDashboard from './ProgressDashboard.svelte';
  import WorkoutLog from './WorkoutLog.svelte';
  import CoachDashboard from './CoachDashboard.svelte';
  import { getDateKey } from './progress';
  import { readLocalWorkouts, fromCloudWorkout } from './workout-storage';
  import { loadSeason, saveSeason, type SeasonRange } from './season-storage';


  type View = 'workouts' | 'progress' | 'races' | 'calculator' | 'coach';

  let activeView: View = 'workouts';
  let darkMode = false;
  let seasonStart = `${new Date().getFullYear()}-01-01`;
  let seasonEnd = `${new Date().getFullYear()}-12-31`;
  let seasonStartDraft = seasonStart;
  let seasonEndDraft = seasonEnd;
  let selectedMonth = getDateKey(new Date()).slice(0, 7);
  let weekDetailsDate = getDateKey(new Date());
  let workouts: Workout[] = [];
  let currentUser: User | null = null;
  let isCoach = false;
  let hasAccess = false;
  let accessError = '';
  let coachError = '';
  let authReady = false;
  let authEmail = '';
  let authMessage = '';
  let authError = '';
  let authLoading = false;
  let seasonSaving = false;
  let seasonError = '';
  let seasonMessage = '';
  let accountLoadVersion = 0;
  let seasonRevision = 0;

  onMount(() => {
    try {
      darkMode = localStorage.getItem('running-calculator-theme') === 'dark';
    } catch (error) {
      console.warn('Could not load theme preference:', error);
    }
    document.documentElement.dataset.bsTheme = darkMode ? 'dark' : 'light';
  });

  function toggleTheme() {
    darkMode = !darkMode;
    const theme = darkMode ? 'dark' : 'light';
    document.documentElement.dataset.bsTheme = theme;
    try {
      localStorage.setItem('running-calculator-theme', theme);
    } catch (error) {
      console.warn('Could not save theme preference:', error);
    }
  }

  onMount(() => {
    if (supabase) {
      let mounted = true;
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (currentUser?.id !== session?.user?.id) {
          workouts = [];
          isCoach = false;
          hasAccess = false;
          accessError = '';
          coachError = '';
          if (activeView === 'coach') activeView = 'workouts';
          seasonRevision++;
          resetSeason();
          seasonError = '';
          seasonMessage = '';
        }
        currentUser = session?.user ?? null;
        authError = '';
        if (!currentUser) {
          accountLoadVersion++;
          workouts = [];
          authReady = true;
          return;
        }

        authReady = false;
        const userId = currentUser.id;
        window.setTimeout(() => {
          if (mounted && currentUser?.id === userId) void loadCloudWorkouts(userId);
        }, 0);
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    }

    try {
      workouts = readLocalWorkouts();
    } catch {
      workouts = [];
    }
    authReady = true;
  });

  function resetSeason() {
    seasonStart = seasonStartDraft = `${new Date().getFullYear()}-01-01`;
    seasonEnd = seasonEndDraft = `${new Date().getFullYear()}-12-31`;
  }

  function errorText(error: unknown): string {
    if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
      return error.message;
    }
    return 'Please try again.';
  }

  async function loadCloudWorkouts(userId: string) {
    if (!supabase) return;
    const requestVersion = ++accountLoadVersion;
    const loadedSeasonRevision = seasonRevision;
    const [workoutsResult, seasonResult, coachResult, accessResult] = await Promise.all([
      supabase.from('workouts')
        .select('*')
        .eq('user_id', userId)
        .order('workout_date', { ascending: false })
        .order('created_at', { ascending: false }),
      loadSeason(supabase, userId).then((range) => ({ range, error: null })).catch((error: unknown) => ({ range: null, error })),
      supabase.rpc('is_coach'),
      supabase.rpc('has_runner_access'),
    ]);

    if (currentUser?.id !== userId || requestVersion !== accountLoadVersion) return;
    hasAccess = !accessResult.error && accessResult.data === true;
    accessError = accessResult.error ? `Could not verify access: ${accessResult.error.message}` : '';
    if (coachResult.error) {
      isCoach = false;
      coachError = `Could not verify coach access: ${coachResult.error.message}`;
    } else {
      isCoach = coachResult.data === true;
      coachError = '';
    }
    if (!isCoach && activeView === 'coach') activeView = 'workouts';
    if (workoutsResult.error) {
      authError = `Could not load workouts: ${workoutsResult.error.message}`;
      workouts = [];
    } else {
      authError = '';
      workouts = workoutsResult.data.map(fromCloudWorkout);
    }
    if (seasonResult && loadedSeasonRevision === seasonRevision && !seasonSaving) {
      if (seasonResult.error) {
        seasonError = `Could not load season dates: ${errorText(seasonResult.error)}`;
      } else {
        seasonError = '';
        if (seasonResult.range) {
          seasonStart = seasonStartDraft = seasonResult.range.start;
          seasonEnd = seasonEndDraft = seasonResult.range.end;
        } else {
          resetSeason();
        }
      }
    }
    authReady = true;
  }

  async function requestSignIn(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    authError = '';
    authMessage = '';
    authLoading = true;
    const { error } = await supabase.auth.signInWithOtp({
      email: authEmail.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}${window.location.pathname}` },
    });
    authLoading = false;
    if (error) authError = error.message;
    else authMessage = 'Check your email for a sign-in link. New accounts need coach approval.';
  }

  function checkApproval() {
    if (!currentUser) return;
    authReady = false;
    void loadCloudWorkouts(currentUser.id);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) authError = error.message;
  }

  function handleViewTabKeydown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const views: View[] = ['workouts', 'progress', 'races', 'calculator', ...(isCoach ? ['coach' as const] : [])];
    const currentIndex = views.indexOf(activeView);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? views.length - 1
          : (currentIndex + (event.key === 'ArrowRight' ? 1 : views.length - 1)) % views.length;
    activeView = views[nextIndex];
    document.getElementById(`${activeView}Tab`)?.focus();
  }

  async function persistSeason(range: SeasonRange) {
    seasonError = '';
    seasonMessage = '';

    if (supabase) {
      if (!currentUser) return;
      const userId = currentUser.id;
      seasonSaving = true;
      seasonRevision++;
      try {
        await saveSeason(supabase, userId, range);
        if (currentUser?.id !== userId) return;
        seasonRevision++;
        seasonMessage = 'Season dates saved to your account.';
      } catch (error) {
        if (currentUser?.id === userId) seasonError = `Could not save season dates: ${errorText(error)}`;
        return;
      } finally {
        seasonSaving = false;
      }
    } else {
      seasonMessage = 'Season dates apply until this page is reloaded.';
    }

    seasonStart = seasonStartDraft = range.start;
    seasonEnd = seasonEndDraft = range.end;
  }

  function applySeason(event: SubmitEvent) {
    event.preventDefault();
    if (seasonStartDraft && seasonEndDraft && seasonStartDraft <= seasonEndDraft) {
      void persistSeason({ start: seasonStartDraft, end: seasonEndDraft });
    }
  }

</script>

<svelte:head>
  <meta name="description" content="Log running workouts and calculate training splits." />
</svelte:head>

<main class="container">
  <div class="app-header d-flex align-items-center justify-content-between gap-2 mb-2">
    <h1 class="mb-0">Running Training Log</h1>
    <button
      class="btn btn-outline-secondary"
      type="button"
      aria-label="Dark mode"
      aria-pressed={darkMode}
      title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
      onclick={toggleTheme}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-icon={darkMode ? 'sun' : 'moon'}>
        {#if darkMode}
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        {:else}
          <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
        {/if}
      </svg>
    </button>
  </div>
  <p class="instructions">
    Keep track of workouts, interval times, and training paces.
  </p>

  {#if supabase}
    <section class="account-bar" aria-label="Runner account">
      {#if !authReady}
        <p class="instructions">Loading account...</p>
      {:else if currentUser}
        <div class="account-status">
          <div class="account-identity">
            <span class="account-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M5 21a7 7 0 0 1 14 0" />
              </svg>
            </span>
            <div class="account-details">
              <div class="account-name"><span>Signed in as</span> <strong>{currentUser.email}</strong></div>
              {#if isCoach}<span class="badge text-bg-secondary">Coach</span>{/if}
            </div>
          </div>
          <button class="secondary-button btn btn-outline-secondary" type="button" onclick={signOut}>Sign out</button>
        </div>
      {:else}
        <form class="sign-in-form" onsubmit={requestSignIn}>
          <div>
            <label for="authEmail">Email</label>
            <input class="form-control" id="authEmail" type="email" autocomplete="email" bind:value={authEmail} required />
          </div>
          <button class="secondary-button btn btn-outline-secondary" type="submit" disabled={authLoading}>
            {authLoading ? 'Sending link...' : 'Email me a sign-in link'}
          </button>
        </form>
      {/if}
      {#if authError}<p class="form-message error" role="alert">{authError}</p>{/if}
      {#if coachError}<p class="form-message error" role="alert">{coachError}</p>{/if}
      {#if accessError}<p class="form-message error" role="alert">{accessError}</p>{/if}
      {#if authMessage}<p class="form-message success" role="status">{authMessage}</p>{/if}
      {#if authReady && currentUser && !hasAccess}
        {#if !accessError}<p class="storage-note">Waiting for coach approval.</p>{/if}
        <button class="secondary-button btn btn-outline-secondary" type="button" onclick={checkApproval}>Check approval</button>
      {/if}
    </section>
  {/if}

  <div class="tabs" role="tablist" aria-label="Training tools">
    <button
      type="button"
      id="workoutsTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeView === 'workouts'}
      aria-controls="workoutPanel"
      tabindex={activeView === 'workouts' ? 0 : -1}
      onclick={() => (activeView = 'workouts')}
      onkeydown={handleViewTabKeydown}
    >
      Workout Log
    </button>
    <button
      type="button"
      id="progressTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeView === 'progress'}
      aria-controls="progressPanel"
      tabindex={activeView === 'progress' ? 0 : -1}
      onclick={() => (activeView = 'progress')}
      onkeydown={handleViewTabKeydown}
    >
      Progress
    </button>
    <button
      type="button"
      id="racesTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeView === 'races'}
      aria-controls="racesPanel"
      tabindex={activeView === 'races' ? 0 : -1}
      onclick={() => (activeView = 'races')}
      onkeydown={handleViewTabKeydown}
    >
      Races
    </button>
    <button
      type="button"
      id="calculatorTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeView === 'calculator'}
      aria-controls="calculatorPanel"
      tabindex={activeView === 'calculator' ? 0 : -1}
      onclick={() => (activeView = 'calculator')}
      onkeydown={handleViewTabKeydown}
    >
      Pace Calculator
    </button>
    {#if isCoach && currentUser}
      <button
        type="button"
        id="coachTab"
        class="tab btn btn-outline-primary"
        role="tab"
        aria-selected={activeView === 'coach'}
        aria-controls="coachPanel"
        tabindex={activeView === 'coach' ? 0 : -1}
        onclick={() => (activeView = 'coach')}
        onkeydown={handleViewTabKeydown}
      >
        Coach
      </button>
    {/if}
  </div>

  {#if (activeView === 'progress' || activeView === 'races') && (!supabase || (authReady && currentUser && hasAccess))}
    <form class="season-range" onsubmit={applySeason}>
      <div class="field-group">
        <label for="seasonStart">Season start</label>
        <input class="form-control" id="seasonStart" type="date" bind:value={seasonStartDraft} max={seasonEndDraft} required />
      </div>
      <div class="field-group">
        <label for="seasonEnd">Season end</label>
        <input class="form-control" id="seasonEnd" type="date" bind:value={seasonEndDraft} min={seasonStartDraft} required />
      </div>
      <button class="secondary-button btn btn-outline-secondary" type="submit" disabled={seasonSaving}>Apply season</button>
    </form>
    {#if seasonError}<p class="form-message error" role="alert">{seasonError}</p>{/if}
    {#if seasonMessage}<p class="form-message success" role="status">{seasonMessage}</p>{/if}
  {/if}

  <div id="calculatorPanel" role="tabpanel" aria-labelledby="calculatorTab" tabindex="0" hidden={activeView !== 'calculator'}>
    <PaceCalculator />
  </div>

  {#if activeView === 'coach' && isCoach && currentUser}
    <div id="coachPanel" class="progress-view" role="tabpanel" aria-labelledby="coachTab" tabindex="0">
      <CoachDashboard user={currentUser} />
    </div>
  {:else if activeView === 'races'}
    <div id="racesPanel" class="progress-view" role="tabpanel" aria-labelledby="racesTab" tabindex="0">
      {#if supabase && (!authReady || !currentUser || !hasAccess)}
        <h2>Race Results</h2>
        <p class="instructions">{!authReady ? 'Loading your account...' : !currentUser ? 'Sign in to record and view your races.' : accessError ? 'Unable to verify access.' : 'Waiting for coach approval.'}</p>
      {:else}
        <RaceLog user={currentUser} {seasonStart} {seasonEnd} />
      {/if}
    </div>
  {:else if activeView === 'progress'}
    <div id="progressPanel" class="progress-view" role="tabpanel" aria-labelledby="progressTab" tabindex="0">
      {#if supabase && (!authReady || !currentUser || !hasAccess)}
        <h2>Progress</h2>
        <p class="instructions">
          {!authReady ? 'Loading your training data...' : !currentUser ? 'Sign in to view your training progress.' : accessError ? 'Unable to verify access.' : 'Waiting for coach approval.'}
        </p>
      {:else}
      <ProgressDashboard {workouts} {seasonStart} {seasonEnd} bind:selectedMonth bind:weekDetailsDate />
      {/if}
    </div>
  {/if}

  <div class="workout-log" id="workoutPanel" role="tabpanel" aria-labelledby="workoutsTab" tabindex="0" hidden={activeView !== 'workouts'}>
    {#if supabase && (!authReady || !currentUser || !hasAccess)}
      <h2>Workout Log</h2>
      <p class="instructions">{!authReady ? 'Loading your workouts...' : !currentUser ? 'Sign in to record and view your workouts.' : accessError ? 'Unable to verify access.' : 'Waiting for coach approval.'}</p>
    {/if}
    {#if !supabase || currentUser}
      <div hidden={!!supabase && (!authReady || !hasAccess)}>
        <WorkoutLog bind:workouts {currentUser} />
      </div>
    {/if}
  </div>
</main>

