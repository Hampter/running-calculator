export type PaceMode = 'distance' | 'sprint';

export interface PaceRow {
  distance: string;
  times: string[];
  selectedPace: string | null;
}

function parseTimeToSeconds(time: string): number | null {
  const parts = time.trim().split(':');
  if (parts.length === 2) {
    return parseInt(parts[0], 10) * 60 + parseFloat(parts[1]);
  }
  if (parts.length === 1) return parseFloat(parts[0]);
  return null;
}

function formatTime(totalSeconds: number): string {
  const tenths = Math.round(totalSeconds * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

export function buildRows(distance: string, time: string, pacePercentage: string, mode: PaceMode): PaceRow[] | null {
  const raceDistanceMeters = Number.parseInt(distance, 10);
  const totalSeconds = parseTimeToSeconds(time);
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds <= 0) return null;

  const isSprint = mode === 'sprint';
  const intervalDistances = isSprint
    ? [55, 100, 150, 200, 250, 300, 350]
    : [200, 400, 500, 600, 800, 1000, 1200, 1600];
  const effortModifiers = isSprint
    ? [1, 1.06, 1.15]
    : [1, 1.06, 1.15, 1.25, 1.4];
  const basePace = totalSeconds / raceDistanceMeters;
  const selectedModifier = 1 + Number(pacePercentage) / 100;

  return intervalDistances.map((distanceMeters) => ({
    distance: `${distanceMeters}m`,
    times: effortModifiers.map((modifier) =>
      formatTime(basePace * selectedModifier * distanceMeters * modifier),
    ),
    selectedPace: isSprint
      ? null
      : formatTime(basePace * selectedModifier * 1600),
  }));
}