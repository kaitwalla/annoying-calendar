const { normalizeEvent } = require('../eventkit.mjs');
const { initialState } = require('../state.mjs');

function fixtureState(nowMs, theme) {
  const calendars = [
    { id: 'studio', name: 'Studio', color: '#d03a20', account: 'Work', type: 'calDAV' },
    { id: 'projects', name: 'Projects', color: '#b3dc6c', account: 'Work', type: 'calDAV' },
    { id: 'personal', name: 'Personal', color: '#4986e7', account: 'Personal', type: 'local' },
  ];
  const [studio, projects, personal] = calendars;
  const minute = 60_000;
  const now = new Date(nowMs);
  const dayAt = (offset, hour = 0) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour);
  const dateOnly = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
  const event = (calendar, eventId, title, start, end, details = {}) =>
    normalizeEvent({ calendarId: calendar.id, eventId, title, start, end, organizer: '', location: '', ...details }, calendar);
  const timed = (calendar, id, title, start, end, details) =>
    event(calendar, id, title, new Date(start).toISOString(), new Date(end).toISOString(), details);
  const allDay = (calendar, id, title, days) =>
    event(calendar, id, title, dateOnly(dayAt(0)), dateOnly(dayAt(days)), { allDay: true });

  const today = +dayAt(0);
  const endedAt = nowMs - Math.min(45 * minute, Math.max(1, Math.floor((nowMs - today) / 2)));
  const events = [
    allDay(personal, 'studio-day', 'Studio day', 1),
    allDay(projects, 'planning', 'Planning retreat', 2),
    timed(studio, 'standup', 'Team standup', Math.min(endedAt - 1, Math.max(today, endedAt - 30 * minute)), endedAt),
    timed(studio, 'review', 'Design review', Math.max(today, nowMs - 12 * minute), nowMs + 28 * minute, {
      url: 'https://meet.google.com/abc-defg-hij',
      location: 'Studio 2',
      organizer: 'Alex Sample',
    }),
    timed(projects, 'sync', '1:1 sync', nowMs + 20 * minute, nowMs + 40 * minute, {
      url: 'https://zoom.us/j/00000000000',
    }),
    timed(personal, 'workshop', 'Workshop on redesigning the neighborhood library and making the community reading room easier to use on busy weekends',
      nowMs + 55 * minute, nowMs + 100 * minute),
    timed(studio, 'critique', 'Portfolio critique', dayAt(1, 9), dayAt(1, 10)),
    timed(projects, 'planning-review', 'Review the spring exhibition plan, gallery layout and accessibility updates',
      dayAt(1, 11), dayAt(1, 12)),
    timed(personal, 'lunch', 'Lunch with friends', dayAt(1, 12), dayAt(1, 13)),
    timed(projects, 'handoff', 'Prototype handoff', dayAt(1, 15), dayAt(1, 16)),
  ];

  return {
    ...initialState,
    access: 'fullAccess',
    calendars,
    selected: calendars.map(({ id }) => id),
    events: events.sort((a, b) => a.startMs - b.startMs),
    fetchedAt: nowMs,
    theme,
    reminders: { enabled: true, leadTimes: [5, 1, 0] },
  };
}

module.exports = { fixtureState };
