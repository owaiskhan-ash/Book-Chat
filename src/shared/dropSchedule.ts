import { DROP_GROUPS, type DropGroupConfig, type DropGroupId } from './dropEngine';

// Monday = 1, Wednesday = 3, Friday = 5 (JS Date.getDay())
export const DROP_WEEKDAYS: readonly number[] = [1, 3, 5] as const;

export const GROUP_START_HOUR: Record<DropGroupId, number> = {
  'group-12pm': 12,
  'group-10pm': 22,
};

// Keep a 60-minute live window after each scheduled drop start
export const LIVE_WINDOW_MS = 60 * 60 * 1000;

export interface ScheduledDropCountdown {
  group: DropGroupConfig;
  targetMs: number;
  remainingMs: number;
  isLiveWindow: boolean;
  formattedCountdown: string;
  compactLabel: string;
  fullLabel: string;
}

export function formatDropCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  const hh = hours.toString().padStart(2, '0');
  const mm = minutes.toString().padStart(2, '0');
  const ss = seconds.toString().padStart(2, '0');

  if (days > 0) {
    return `${days}d ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

function getNextOccurrenceForGroup(
  now: Date,
  group: DropGroupConfig
): { targetMs: number; isLiveWindow: boolean } {
  const nowMs = now.getTime();
  const startHour = GROUP_START_HOUR[group.id];

  // Check up to 8 days ahead (and today) in local time
  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + dayOffset,
      startHour,
      0,
      0,
      0
    );

    if (!DROP_WEEKDAYS.includes(candidate.getDay())) {
      continue;
    }

    const startMs = candidate.getTime();
    if (nowMs >= startMs && nowMs < startMs + LIVE_WINDOW_MS) {
      return { targetMs: startMs, isLiveWindow: true };
    }
    if (startMs > nowMs) {
      return { targetMs: startMs, isLiveWindow: false };
    }
  }

  // Fallback (unreachable since 3 days/week always occur within 7 days)
  const fallback = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    startHour,
    0,
    0,
    0
  );
  return { targetMs: fallback.getTime(), isLiveWindow: false };
}

export function getNextScheduledDrop(
  nowInput: Date | number,
  scopedGroupId: DropGroupId | null = null
): ScheduledDropCountdown {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const nowMs = now.getTime();

  const candidateGroups = scopedGroupId
    ? DROP_GROUPS.filter((g) => g.id === scopedGroupId)
    : [...DROP_GROUPS];

  let chosenGroup = candidateGroups[0];
  let chosenTargetMs = Number.POSITIVE_INFINITY;
  let chosenIsLive = false;

  for (const group of candidateGroups) {
    const next = getNextOccurrenceForGroup(now, group);
    if (next.isLiveWindow) {
      chosenGroup = group;
      chosenTargetMs = next.targetMs;
      chosenIsLive = true;
      break;
    }
    if (next.targetMs < chosenTargetMs) {
      chosenGroup = group;
      chosenTargetMs = next.targetMs;
      chosenIsLive = false;
    }
  }

  const remainingMs = chosenIsLive ? 0 : Math.max(0, chosenTargetMs - nowMs);
  const formattedCountdown = formatDropCountdown(remainingMs);

  const compactLabel = chosenIsLive
    ? `${chosenGroup.shortLabel} live now`
    : scopedGroupId
      ? `Opens in ${formattedCountdown}`
      : `${chosenGroup.shortLabel} in ${formattedCountdown}`;

  const fullLabel = chosenIsLive
    ? `${chosenGroup.name} is live now`
    : scopedGroupId
      ? `Next drop in ${formattedCountdown}`
      : `Next drop (${chosenGroup.shortLabel}) in ${formattedCountdown}`;

  return {
    group: chosenGroup,
    targetMs: chosenTargetMs,
    remainingMs,
    isLiveWindow: chosenIsLive,
    formattedCountdown,
    compactLabel,
    fullLabel,
  };
}
