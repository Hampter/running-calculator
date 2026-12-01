<script lang="ts">
  import { buildRows, type PaceMode } from './pace';

  const distances = [
    { value: 5000, label: '5K (5000m)' },
    { value: 3200, label: '3200m' },
    { value: 1600, label: '1600m / Mile' },
    { value: 800, label: '800m' },
    { value: 400, label: '400m' },
    { value: 200, label: '200m' },
    { value: 100, label: '100m' },
    { value: 55, label: '55m' },
  ];
  const percentages = [0, 50, 70, 80, 85, 90];

  let raceDistance = '1600';
  let raceTime = '5:00';
  let percentage = '0';
  let activeMode: PaceMode = 'distance';
  let rows = buildRows(raceDistance, raceTime, percentage, activeMode) ?? [];

  function calculateSplits() {
    const nextRows = buildRows(raceDistance, raceTime, percentage, activeMode);
    if (!nextRows) {
      window.alert('Please enter a valid time (e.g., 5:00).');
      return false;
    }
    rows = nextRows;
    return true;
  }

  function changePercentage() {
    calculateSplits();
  }

  function selectMode(mode: PaceMode) {
    const previousMode = activeMode;
    activeMode = mode;
    if (!calculateSplits()) {
      activeMode = previousMode;
      return false;
    }
    return true;
  }

  function handleTabKeydown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const mode =
      event.key === 'Home'
        ? 'distance'
        : event.key === 'End'
          ? 'sprint'
          : activeMode === 'distance'
            ? 'sprint'
            : 'distance';
    if (selectMode(mode)) {
      document.getElementById(mode === 'sprint' ? 'sprintTab' : 'distanceTab')?.focus();
    }
  }

</script>

      <h2>Pace Calculator</h2>
      <p class="instructions">
        Select your race distance and enter your race time to calculate your workout splits. The
        selected percentage adds time to race pace for all intervals: 50% means a split takes 50%
        longer. The VO2 Max, Threshold, Tempo, and Easy percentages are applied to that adjusted pace.
      </p>

  <div class="field-group">
    <label for="distanceSelect">Race Distance</label>
    <select class="form-select" id="distanceSelect" bind:value={raceDistance}>
      {#each distances as distance (distance.value)}
        <option value={String(distance.value)}>{distance.label}</option>
      {/each}
    </select>
  </div>

  <div class="field-group">
    <label for="timeInput">Race Time (MM:SS)</label>
    <input class="form-control"
      type="text"
      id="timeInput"
      bind:value={raceTime}
      placeholder="e.g. 5:00"
      aria-describedby="timeHint"
    />
    <span id="timeHint" class="visually-hidden">Enter a time in minutes and seconds.</span>
  </div>

  <div class="field-group">
    <label for="percentageSelect">Percentage of Race Pace</label>
    <select class="form-select" id="percentageSelect" bind:value={percentage} onchange={changePercentage}>
      {#each percentages as value (value)}
        <option value={String(value)}>
          {value === 0 ? '100% (race pace)' : `${value}%`}
        </option>
      {/each}
    </select>
  </div>

  <button class="calculate-button btn btn-primary" onclick={calculateSplits}>Calculate Splits</button>

  <div class="tabs" role="tablist" aria-label="Interval type">
    <button
      type="button"
      id="distanceTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeMode === 'distance'}
      aria-controls="intervalPanel"
      tabindex={activeMode === 'distance' ? 0 : -1}
      onclick={() => selectMode('distance')}
      onkeydown={handleTabKeydown}
    >
      Distance
    </button>
    <button
      type="button"
      id="sprintTab"
      class="tab btn btn-outline-primary"
      role="tab"
      aria-selected={activeMode === 'sprint'}
      aria-controls="intervalPanel"
      tabindex={activeMode === 'sprint' ? 0 : -1}
      onclick={() => selectMode('sprint')}
      onkeydown={handleTabKeydown}
    >
      Sprinters
    </button>
  </div>

  <p class="table-scroll-hint d-sm-none">Scroll horizontally to see all columns.</p>
  <div
    class="table-container"
    id="intervalPanel"
    role="tabpanel"
    aria-labelledby={activeMode === 'sprint' ? 'sprintTab' : 'distanceTab'}
    tabindex="0"
  >
    <table class="table table-bordered align-middle">
      <thead>
        <tr>
          <th scope="col">Rep<br />Dist</th>
          <th scope="col">Adjusted Race Pace<br />(100%)</th>
          <th scope="col">VO2 Max<br />(106%)</th>
          <th scope="col">Threshold<br />(115%)</th>
          {#if activeMode === 'distance'}
            <th scope="col">Tempo<br />(125%)</th>
            <th scope="col">Easy<br />(140%)</th>
            <th scope="col">Selected Pace<br />per 1600m</th>
          {/if}
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.distance)}
          <tr>
            <td>{row.distance}</td>
            {#each row.times as time, index (`${row.distance}-${index}`)}
              <td>{time}</td>
            {/each}
            {#if row.selectedPace !== null}<td>{row.selectedPace}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
