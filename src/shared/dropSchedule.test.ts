import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDropCalendarIcs,
  formatDropCountdown,
  getNextScheduledDrop,
  pickDefaultDropGroup,
} from './dropSchedule';

test('formatDropCountdown formats under-24h as HH:MM:SS and multi-day as Xd HH:MM:SS', () => {
  assert.equal(formatDropCountdown(0), '00:00:00');
  assert.equal(formatDropCountdown(45_000), '00:00:45');
  assert.equal(formatDropCountdown((2 * 3600 + 5 * 60 + 9) * 1000), '02:05:09');
  assert.equal(
    formatDropCountdown((24 * 3600 + 3 * 3600 + 14 * 60 + 5) * 1000),
    '1d 03:14:05'
  );
});

test('getNextScheduledDrop picks Monday 12 PM when queried Monday at 11:30 AM', () => {
  // 2026-12-14 is a Monday
  const mon1130 = new Date(2026, 11, 14, 11, 30, 0, 0);
  const nextAll = getNextScheduledDrop(mon1130, null);
  assert.equal(nextAll.group.id, 'group-12pm');
  assert.equal(nextAll.isLiveWindow, false);
  assert.equal(nextAll.formattedCountdown, '00:30:00');

  const next10pm = getNextScheduledDrop(mon1130, 'group-10pm');
  assert.equal(next10pm.group.id, 'group-10pm');
  assert.equal(next10pm.formattedCountdown, '10:30:00');
});

test('getNextScheduledDrop marks 60-minute live window during scheduled drop', () => {
  // Monday 12:20 PM
  const mon1220 = new Date(2026, 11, 14, 12, 20, 0, 0);
  const live12 = getNextScheduledDrop(mon1220, 'group-12pm');
  assert.equal(live12.isLiveWindow, true);
  assert.equal(live12.remainingMs, 0);

  // Monday 10:15 PM
  const mon2215 = new Date(2026, 11, 14, 22, 15, 0, 0);
  const live10 = getNextScheduledDrop(mon2215, null);
  assert.equal(live10.group.id, 'group-10pm');
  assert.equal(live10.isLiveWindow, true);
});

test('getNextScheduledDrop skips non-drop days (Tue/Thu/Sat/Sun)', () => {
  // Monday 11:30 PM -> next drop is Wednesday 12:00 PM (36h 30m away = 1d 12:30:00)
  const mon2330 = new Date(2026, 11, 14, 23, 30, 0, 0);
  const nextWed = getNextScheduledDrop(mon2330, null);
  assert.equal(nextWed.group.id, 'group-12pm');
  assert.equal(nextWed.isLiveWindow, false);
  assert.equal(nextWed.formattedCountdown, '1d 12:30:00');

  // Friday 2026-12-18 at 11:30 PM -> next drop is Monday 2026-12-21 at 12:00 PM (60h 30m = 2d 12:30:00)
  const fri2330 = new Date(2026, 11, 18, 23, 30, 0, 0);
  const nextMon = getNextScheduledDrop(fri2330, null);
  assert.equal(nextMon.group.id, 'group-12pm');
  assert.equal(nextMon.formattedCountdown, '2d 12:30:00');
});

test('pickDefaultDropGroup prefers live window, then available books, then active room, then soonest drop', () => {
  const mon2215 = new Date(2026, 11, 14, 22, 15, 0, 0);
  assert.equal(
    pickDefaultDropGroup(mon2215, {
      'group-12pm': { active: true, availableCount: 4, totalCount: 6 },
      'group-10pm': { active: true, availableCount: 0, totalCount: 0 },
    }),
    'group-10pm'
  );

  const tue1000 = new Date(2026, 11, 15, 10, 0, 0, 0);
  assert.equal(
    pickDefaultDropGroup(tue1000, {
      'group-12pm': { active: true, availableCount: 0, totalCount: 2 },
      'group-10pm': { active: true, availableCount: 3, totalCount: 5 },
    }),
    'group-10pm'
  );

  const mon1500 = new Date(2026, 11, 14, 15, 0, 0, 0);
  assert.equal(
    pickDefaultDropGroup(mon1500, {
      'group-12pm': { active: false, availableCount: 0, totalCount: 0 },
      'group-10pm': { active: false, availableCount: 0, totalCount: 0 },
    }),
    'group-10pm'
  );
});

test('buildDropCalendarIcs generates valid recurring Mon/Wed/Fri reminder with room URL', () => {
  const mon1130 = new Date(2026, 11, 14, 11, 30, 0, 0);
  const ics = buildDropCalendarIcs({
    groupId: 'group-12pm',
    roomUrl: 'https://bookstore.example/?group=group-12pm',
    nowInput: mon1130,
  });

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'));
  assert.ok(ics.includes('DTSTART:20261214T120000'));
  assert.ok(ics.includes('DTEND:20261214T130000'));
  assert.ok(ics.includes('TRIGGER:-PT5M'));
  assert.ok(ics.includes('URL:https://bookstore.example/?group=group-12pm'));
  assert.ok(ics.includes('END:VCALENDAR'));
  assert.equal(ics.includes('\u2014'), false);
});
