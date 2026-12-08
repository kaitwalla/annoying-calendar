import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import {
  defaultSelection, eventWindow, normalizeEvent, pruneSelection,
  runHelper, syncEventKit, watchEventKit,
} from './eventkit.mjs';

const calendar = { id: 'work', name: 'Work', color: '#abcdef', type: 'calDAV' };
const calendars = [calendar, { id: 'holidays', type: 'subscription' }, { id: 'birthdays', type: 'birthday' }];
const raw = {
  calendarId: calendar.id, eventId: 'event', title: 'Planning',
  start: '2026-12-05T12:00:00-08:00', end: '2026-12-06T13:00:00-08:00',
  allDay: false, organizer: '', location: '', notes: '', url: '', declined: false,
};
const now = new Date(2026, 11, 3);

function helper(t, script, fixtures = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'eventkit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, data] of Object.entries(fixtures)) {
    writeFileSync(join(dir, name), JSON.stringify(data));
  }
  const path = join(dir, 'helper');
  writeFileSync(path, '#!/bin/sh\ncd "$(dirname "$0")" || exit 2\n' + script, { mode: 0o700 });
  return path;
}

test('normalizeEvent timed event keeps ISO and computes startMs', () => {
  assert.deepEqual(normalizeEvent(raw, calendar), {
    id: '["work","event"]', calendarId: 'work', calendarName: 'Work', color: '#abcdef',
    title: 'Planning', startTime: raw.start, endTime: raw.end,
    startMs: Date.parse('2026-12-05T20:00:00Z'), endMs: Date.parse('2026-12-06T21:00:00Z'),
    organizer: '', location: '', meetingLink: '',
  });
  assert.equal(normalizeEvent({ ...raw, start: 'invalid' }, calendar), null);
});

test('normalizeEvent all-day multi-day keeps bare dates', () => {
  const event = normalizeEvent({ ...raw, start: '2026-12-04', end: '2026-12-06', allDay: true, title: '' }, calendar);
  assert.equal(event.startTime, '2026-12-04');
  assert.equal(event.endTime, '2026-12-06');
  assert.equal(event.startMs, +new Date(2026, 11, 4));
  assert.equal(event.endMs, +new Date(2026, 11, 6));
  assert.equal(event.title, '(no title)');
});

test('normalizeEvent drops declined', () => {
  assert.equal(normalizeEvent({ ...raw, declined: true }, calendar), null);
});

test('normalizeEvent finds meeting link in notes and url', () => {
  const zoom = 'https://us02web.zoom.us/j/123';
  const meet = 'https://meet.google.com/abc-defg-hij';
  assert.equal(normalizeEvent({ ...raw, notes: 'https://app.asana.com/task/42 ' + zoom }, calendar).meetingLink, zoom);
  assert.equal(normalizeEvent({ ...raw, url: meet }, calendar).meetingLink, meet);
  assert.equal(normalizeEvent({ ...raw, url: 'https://example.com' }, calendar).meetingLink, '');
});

test('defaultSelection excludes subscription and birthday', () => {
  assert.deepEqual(defaultSelection(calendars), ['work']);
});

test('pruneSelection drops ids no longer present', () => {
  assert.deepEqual(pruneSelection(['birthdays', 'deleted', 'work'], calendars), ['birthdays', 'work']);
});

test('eventWindow', () => {
  assert.deepEqual(eventWindow(now), {
    rangeStart: new Date(2026, 8, 1).toISOString(),
    rangeEnd: new Date(2027, 6, 1).toISOString(),
  });
});

test('syncEventKit returns only access when not granted', async (t) => {
  const path = helper(t, 'case "$1" in status) cat status.json;; *) exit 3;; esac', {
    'status.json': { access: 'denied' },
  });
  assert.deepEqual(await syncEventKit(path, null, now), { access: 'denied' });
});

test('syncEventKit first run selects defaults and sorts events', async (t) => {
  const earlier = { ...raw, eventId: 'early', start: '2026-12-04T11:00:00-08:00' };
  const { rangeStart, rangeEnd } = eventWindow(now);
  const path = helper(t, `case "$1" in
    status|calendars) cat "$1.json";;
    events)
      [ "$*" = "events --from ${rangeStart} --to ${rangeEnd} --ids work" ] || exit 3
      cat events.json;;
    *) exit 3;;
  esac`, {
    'status.json': { access: 'fullAccess' },
    'calendars.json': calendars,
    'events.json': [raw, earlier, { ...raw, declined: true }],
  });
  const before = Date.now();
  const { fetchedAt, ...result } = await syncEventKit(path, null, now);
  assert.ok(fetchedAt >= before && fetchedAt <= Date.now());
  assert.deepEqual(result, {
    access: 'fullAccess', calendars, selected: ['work'], rangeStart, rangeEnd,
    events: [normalizeEvent(earlier, calendar), normalizeEvent(raw, calendar)],
  });
  const empty = await syncEventKit(path, ['deleted'], now);
  assert.deepEqual(empty.selected, []);
  assert.deepEqual(empty.events, []);
});

test('runHelper rejects with helper error text', async (t) => {
  const path = helper(t, 'cat error.json; exit 1', { 'error.json': { error: 'boom' } });
  await assert.rejects(runHelper(path, ['status']), /boom/);
});

test('runHelper rejects non-JSON output', async (t) => {
  await assert.rejects(runHelper(helper(t, 'echo unexpected'), ['status']), /invalid output/);
});

test('runHelper rejects missing helper', async (t) => {
  await assert.rejects(runHelper(helper(t, '') + '-missing', ['status']), /missing/);
});

test('runHelper handles large output', async (t) => {
  const items = Array(5000).fill('x'.repeat(1024));
  const path = helper(t, 'cat large.json', { 'large.json': items });
  assert.deepEqual(await runHelper(path, ['events']), items);
});

test('watchEventKit debounces and restarts', async (t) => {
  const path = helper(t, '[ "$1" = watch ] || exit 3\nprintf "changed\\nchanged\\nchanged\\n"');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const schedule = t.mock.method(globalThis, 'setTimeout');
  const changes = t.mock.fn();
  const stop = watchEventKit(path, changes);
  const scheduled = (ms) => schedule.mock.calls.filter(({ arguments: args }) => args[1] === ms).length;
  async function waitForRestart(count) {
    for (let attempts = 0; attempts < 200 && scheduled(5000) < count; attempts++) {
      await delay(10);
    }
    assert.equal(scheduled(5000), count);
  }
  try {
    await waitForRestart(1);
    t.mock.timers.tick(1999);
    assert.equal(changes.mock.callCount(), 0);
    t.mock.timers.tick(1);
    assert.equal(changes.mock.callCount(), 1);
    t.mock.timers.tick(2999);
    assert.equal(scheduled(2000), 3);
    t.mock.timers.tick(1);
    await waitForRestart(2);
    assert.equal(scheduled(2000), 6);
    assert.equal(changes.mock.callCount(), 1);
  } finally {
    stop();
    schedule.mock.restore();
  }
  t.mock.timers.tick(5000);
  assert.equal(changes.mock.callCount(), 1);
});
