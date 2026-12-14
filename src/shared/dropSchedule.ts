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

export interface RoomAvailabilitySnapshot {
  active: boolean;
  availableCount: number;
  totalCount: number;
}

/**
 * Picks the best drop room to open automatically when a user visits the app root:
 * 1. Currently inside a scheduled 60-minute live window.
 * 2. Room with the most available unclaimed books right now.
 * 3. Active room with posted books or host open.
 * 4. Soonest upcoming scheduled drop.
 */
export function pickDefaultDropGroup(
  nowInput: Date | number,
  groupStats?: Partial<Record<DropGroupId, RoomAvailabilitySnapshot>>
): DropGroupId {
  const nextScheduled = getNextScheduledDrop(nowInput, null);
  if (nextScheduled.isLiveWindow) {
    return nextScheduled.group.id;
  }

  if (groupStats) {
    const scored = DROP_GROUPS.map((group) => {
      const stats = groupStats[group.id];
      const available = stats?.active ? Math.max(0, stats.availableCount) : 0;
      const active = Boolean(stats?.active);
      const isSoonest = group.id === nextScheduled.group.id ? 1 : 0;
      return {
        id: group.id,
        available,
        active: active ? 1 : 0,
        isSoonest,
      };
    });

    scored.sort((a, b) => {
      if (b.available !== a.available) return b.available - a.available;
      if (b.active !== a.active) return b.active - a.active;
      return b.isSoonest - a.isSoonest;
    });

    if (scored[0] && (scored[0].available > 0 || scored[0].active > 0)) {
      return scored[0].id;
    }
  }

  return nextScheduled.group.id;
}

function formatIcsLocalDateTime(date: Date): string {
  const yyyy = date.getFullYear().toString().padStart(4, '0');
  const mm = (date.getMonth() + 1).toString().padStart(2, '0');
  const dd = date.getDate().toString().padStart(2, '0');
  const hh = date.getHours().toString().padStart(2, '0');
  const min = date.getMinutes().toString().padStart(2, '0');
  const ss = date.getSeconds().toString().padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}`;
}

function formatIcsUtcStamp(date: Date): string {
  const yyyy = date.getUTCFullYear().toString().padStart(4, '0');
  const mm = (date.getUTCMonth() + 1).toString().padStart(2, '0');
  const dd = date.getUTCDate().toString().padStart(2, '0');
  const hh = date.getUTCHours().toString().padStart(2, '0');
  const min = date.getUTCMinutes().toString().padStart(2, '0');
  const ss = date.getUTCSeconds().toString().padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}Z`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildDropCalendarIcs(params: {
  groupId: DropGroupId;
  roomUrl: string;
  nowInput?: Date | number;
}): string {
  const now = params.nowInput ? new Date(params.nowInput) : new Date();
  const next = getNextScheduledDrop(now, params.groupId);
  const startDate = new Date(next.targetMs);
  const endDate = new Date(next.targetMs + LIVE_WINDOW_MS);
  const cleanUrl = params.roomUrl.trim();
  const summary = `Book Store for tiny reader (${next.group.name})`;
  const description = [
    `Live book drop for ${next.group.name} (${next.group.daysLabel}).`,
    `Open the live room in 1 tap: ${cleanUrl}`,
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Book Store for tiny reader//Live Drop Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:bookstore-${next.group.id}-mwf@tinyreader`,
    `DTSTAMP:${formatIcsUtcStamp(now)}`,
    `DTSTART:${formatIcsLocalDateTime(startDate)}`,
    `DTEND:${formatIcsLocalDateTime(endDate)}`,
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `URL:${cleanUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT5M',
    `DESCRIPTION:${escapeIcsText(`${next.group.name} live book drop starts in 5 minutes`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return lines.join('\r\n');
}
