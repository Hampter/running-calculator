<script lang="ts">
  import type { Workout } from './workout-types';
  import { getDateKey, getWeekStart, getWeekEnd, sumWorkoutMiles, buildDailyMileage, buildWeeklyMileage, getIntervalResults } from './progress';

  export let workouts: Workout[];
  export let seasonStart: string;
  export let seasonEnd: string;
  export let selectedMonth: string;
  export let weekDetailsDate: string;

  $: seasonWorkouts = workouts
    .filter((workout) => workout.date >= seasonStart && workout.date <= seasonEnd)
    .sort((first, second) => second.date.localeCompare(first.date));
  $: todayDate = getDateKey(new Date());
  $: isCurrentSeason = todayDate >= seasonStart && todayDate <= seasonEnd;
  $: progressDate =
    isCurrentSeason
      ? todayDate
      : seasonWorkouts[0]?.date || seasonEnd;
  $: todayMiles = sumWorkoutMiles(seasonWorkouts.filter((workout) => workout.date === progressDate));
  $: weekStart = getWeekStart(progressDate);
  $: weekMiles = sumWorkoutMiles(
    seasonWorkouts.filter((workout) => workout.date >= weekStart && workout.date <= progressDate),
  );
  $: monthMiles = sumWorkoutMiles(
    workouts.filter((workout) => selectedMonth && workout.date.startsWith(`${selectedMonth}-`)),
  );
  $: detailsWeekStart = getWeekStart(weekDetailsDate || todayDate);
  $: detailsWeekEnd = getWeekEnd(detailsWeekStart);
  $: weekDetailsWorkouts = workouts
    .filter((workout) => workout.date >= detailsWeekStart && workout.date <= detailsWeekEnd)
    .sort((first, second) => first.date.localeCompare(second.date));
  $: weekStriders = weekDetailsWorkouts.reduce((total, workout) => total + (Number(workout.striderCount) || 0), 0);
  $: weekStrength = weekDetailsWorkouts.filter((workout) => workout.strength).length;
  $: weekCore = weekDetailsWorkouts.filter((workout) => workout.core).length;
  $: weekStretching = weekDetailsWorkouts.filter((workout) => workout.stretching).length;
  $: seasonMiles = sumWorkoutMiles(seasonWorkouts);
  $: dailyMileage = buildDailyMileage(seasonWorkouts, progressDate);
  $: weeklyMileage = buildWeeklyMileage(seasonWorkouts, progressDate);
  $: dailyChartMaximum = Math.max(0.1, ...dailyMileage.map((day) => day.miles));
  $: weeklyChartMaximum = Math.max(0.1, ...weeklyMileage.map((week) => week.miles));
  $: intervalResults = seasonWorkouts.flatMap((workout) =>
    getIntervalResults(workout).map((result) => ({
      ...result,
      id: `${workout.id}-${result.index}`,
      date: workout.date,
      description: workout.description,
    })),
  );
  $: hitIntervals = intervalResults.filter((result) => result.hit).length;
  $: hitRate = intervalResults.length ? Math.round((hitIntervals / intervalResults.length) * 100) : 0;
  $: recentWorkoutResults = seasonWorkouts
    .map((workout) => {
      const results = getIntervalResults(workout);
      const hits = results.filter((result) => result.hit).length;
      return {
        id: workout.id,
        date: workout.date,
        description: workout.description,
        hits,
        count: results.length,
        rate: results.length ? Math.round((hits / results.length) * 100) : 0,
      };
    })
    .filter((workout) => workout.count > 0)
    .slice(0, 8);

</script>

      <div class="history-heading season-heading">
        <h2>Progress</h2>
      </div>
      <p class="instructions">
        Mileage includes warmup, cooldown, other running, and logged interval distances. Intervals count as on target when the actual time is at or under target.
      </p>

      <div class="summary-grid">
        <article class="summary-item">
          <span>{isCurrentSeason ? 'Today' : 'Latest logged day'}</span>
          <strong>{todayMiles.toFixed(1)} mi</strong>
          <small>{progressDate}</small>
        </article>
        <article class="summary-item">
          <span>{isCurrentSeason ? 'This week' : 'Latest logged week'}</span>
          <strong>{weekMiles.toFixed(1)} mi</strong>
          <small>Week of {weekStart}</small>
        </article>
        <article class="summary-item">
          <span>Selected season</span>
          <strong>{seasonMiles.toFixed(1)} mi</strong>
          <small>{seasonWorkouts.length} {seasonWorkouts.length === 1 ? 'workout' : 'workouts'}</small>
        </article>
      </div>

      <section class="progress-section" aria-labelledby="monthlyMileageTitle" aria-label="Monthly mileage">
        <div class="history-heading">
          <h3 id="monthlyMileageTitle">Monthly mileage</h3>
          <div class="month-selector">
            <label for="selectedMonth">Month</label>
            <input class="form-control" id="selectedMonth" type="month" bind:value={selectedMonth} />
          </div>
        </div>
        <p class="mileage-summary"><strong>{monthMiles.toFixed(1)} mi</strong></p>
        <p class="storage-note">Workout entries only; race results are not included.</p>
      </section>

      <details class="progress-section weekly-details" aria-label="Weekly details">
        <summary>Weekly details</summary>
        <div class="field-group weekly-date">
          <label for="weekDetailsDate">Choose a day in the week</label>
          <input class="form-control" id="weekDetailsDate" type="date" bind:value={weekDetailsDate} />
        </div>
        <p class="mileage-summary">{detailsWeekStart} to {detailsWeekEnd}</p>
        <p class="mileage-summary">
          {weekStriders} striders · Sessions: Strength: {weekStrength} · Core: {weekCore} · Stretching: {weekStretching}
        </p>
        {#if weekDetailsWorkouts.length === 0}
          <p class="empty-history">No entries for this week.</p>
        {:else}
          <ul class="weekly-entries">
            {#each weekDetailsWorkouts as workout (workout.id)}
              <li>
                <strong>{workout.date}: {workout.description}</strong>
                {#if workout.feelings?.length}<span>{workout.feelings.join(', ')}</span>{/if}
                {#if workout.feelingNotes}<span>{workout.feelingNotes}</span>{/if}
                {#if workout.striderCount || workout.strength || workout.core || workout.stretching}
                  <span>
                    {workout.striderCount || 0} striders{workout.strength ? ' · Strength' : ''}{workout.core ? ' · Core' : ''}{workout.stretching ? ' · Stretching' : ''}
                  </span>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </details>

      <section class="progress-section" aria-labelledby="dailyMileageTitle">
        <div class="history-heading">
          <h3 id="dailyMileageTitle">Daily mileage</h3>
          <span>Last 7 days</span>
        </div>
        <div class="bar-chart daily-chart" role="list" aria-label="Daily mileage for the last seven days">
          {#each dailyMileage as day (day.date)}
            <div class="bar-column" role="listitem" title={`${day.date}: ${day.miles.toFixed(1)} miles`}>
              <span class="bar-value">{day.miles ? day.miles.toFixed(1) : '0'}</span>
              <div class="bar-track">
                <span class="bar-fill" style={`height: ${(day.miles / dailyChartMaximum) * 100}%`}></span>
              </div>
              <span class="bar-label"><span class="d-none d-sm-inline">{day.label}</span><span class="d-sm-none">{day.label.split(' ')[1]}</span></span>
            </div>
          {/each}
        </div>
      </section>

      <section class="progress-section" aria-labelledby="weeklyMileageTitle">
        <div class="history-heading">
          <h3 id="weeklyMileageTitle">Weekly mileage</h3>
          <span>Monday through Sunday</span>
        </div>
        <div class="bar-chart weekly-chart" role="list" aria-label="Weekly mileage for the last eight weeks">
          {#each weeklyMileage as week (week.date)}
            <div class="bar-column" role="listitem" title={`Week of ${week.date}: ${week.miles.toFixed(1)} miles`}>
              <span class="bar-value">{week.miles ? week.miles.toFixed(1) : '0'}</span>
              <div class="bar-track">
                <span class="bar-fill weekly-fill" style={`height: ${(week.miles / weeklyChartMaximum) * 100}%`}></span>
              </div>
              <span class="bar-label">{week.label}</span>
            </div>
          {/each}
        </div>
      </section>

      <section class="progress-section" aria-labelledby="targetProgressTitle">
        <div class="history-heading">
          <h3 id="targetProgressTitle">Interval targets</h3>
          <span>
            {#if intervalResults.length > 0}
              {hitIntervals}/{intervalResults.length} on target · {hitRate}%
            {:else}
              No actual interval times recorded
            {/if}
          </span>
        </div>
        {#if recentWorkoutResults.length === 0}
          <p class="empty-history">Add actual interval times to see target progress.</p>
        {:else}
          <div class="target-progress-list">
            {#each recentWorkoutResults as workout (workout.id)}
              <div class="target-progress-item">
                <div class="target-progress-label">
                  <div>
                    <time datetime={workout.date}>{new Date(`${workout.date}T00:00:00`).toLocaleDateString()}</time>
                    <strong>{workout.description}</strong>
                  </div>
                  <span>{workout.hits}/{workout.count} on target</span>
                </div>
                <div
                  class="target-meter"
                  role="img"
                  aria-label={`${workout.hits} of ${workout.count} recorded intervals at or under target`}
                >
                  <span style={`width: ${workout.rate}%`}></span>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </section>
