import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

const moduleUrl = new URL('./today.mjs', import.meta.url).href;

function inLosAngeles(code) {
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { todayAgenda } from ${JSON.stringify(moduleUrl)};
    ${code}
  `], { env: { ...process.env, TZ: 'America/Los_Angeles' } });
}

test('single-day all-day only on its day', async () => {
  const { todayAgenda } = await import(moduleUrl);
  const event = { startTime: '2026-12-04', endTime: '2026-12-05' };
  assert.deepEqual(todayAgenda([event], new Date(2026, 11, 4, 12)).allDay, [event]);
  assert.deepEqual(todayAgenda([event], new Date(2026, 11, 5, 12)).allDay, []);
});

test('multi-day all-day covers each day until exclusive end', async () => {
  const { todayAgenda } = await import(moduleUrl);
  const event = { startTime: '2026-12-03', endTime: '2026-12-06' };
  for (const day of [3, 4, 5]) {
    assert.deepEqual(todayAgenda([event], new Date(2026, 11, day, 12)).allDay, [event]);
  }
  assert.deepEqual(todayAgenda([event], new Date(2026, 11, 6, 12)).allDay, []);
});

test('all-day uses local date, not UTC', () => {
  inLosAngeles(`
    const event = { startTime: '2026-12-04', endTime: '2026-12-05' };
    assert.deepEqual(todayAgenda([event], new Date(2026, 11, 4, 20)).allDay, [event]);
  `);
});

test('overnight timed event included, one ending at midnight excluded', async () => {
  const { todayAgenda } = await import(moduleUrl);
  const ongoing = { startMs: +new Date(2026, 11, 3, 23), endMs: +new Date(2026, 11, 4, 1) };
  const ended = { ...ongoing, endMs: +new Date(2026, 11, 4) };
  assert.deepEqual(todayAgenda([ended, ongoing], new Date(2026, 11, 4, 12)).timed, [ongoing]);
});

test('DST day boundary', () => {
  inLosAngeles(`
    const event = { startMs: +new Date(2026, 10, 1, 23, 30), endMs: +new Date(2026, 10, 2) };
    const tomorrow = { startMs: event.endMs, endMs: +new Date(2026, 10, 2, 1) };
    assert.deepEqual(todayAgenda([tomorrow, event], new Date(2026, 10, 1, 12)).timed, [event]);
  `);
});

test('relativeLabel covers ongoing, upcoming, and ended events', async () => {
  const { relativeLabel } = await import(moduleUrl);
  const event = { startMs: 3 * 60 * 60_000, endMs: 4 * 60 * 60_000 };
  assert.equal(relativeLabel(event, event.startMs), 'Now');
  assert.equal(relativeLabel(event, event.startMs - 250_000), 'in 5 min');
  assert.equal(relativeLabel(event, event.startMs - 60 * 60_000), 'in 60 min');
  assert.equal(relativeLabel(event, event.startMs - 125 * 60_000), 'in 2h 5m');
  assert.equal(relativeLabel(event, 0), 'in 3h');
  assert.equal(relativeLabel(event, event.endMs), 'Ended');
});

test('timed sorted by start then title', async () => {
  const { todayAgenda } = await import(moduleUrl);
  const now = new Date(2026, 11, 4, 12);
  const first = { title: 'Alpha', startMs: +now, endMs: +now + 60_000 };
  const second = { ...first, title: 'Beta' };
  const third = { ...first, startMs: first.endMs, endMs: first.endMs + 60_000 };
  assert.deepEqual(todayAgenda([third, second, first], now).timed, [first, second, third]);
});
