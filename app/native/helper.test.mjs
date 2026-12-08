import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const binary = fileURLToPath(new URL('../dist/app/eventkit-helper', import.meta.url));
const skip = process.platform !== 'darwin';

function run(args, exitCode = 0) {
  const result = spawnSync(binary, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.ok(!result.error, 'Could not run the EventKit helper');
  assert.equal(result.status, exitCode);
  try {
    return JSON.parse(result.stdout);
  } catch {
    assert.fail('Helper stdout was not valid JSON');
  }
}

function assertError(args) {
  const result = run(args, 1);
  assert.equal(typeof result.error, 'string');
  assert.ok(result.error.length > 0);
  assert.deepEqual(Object.keys(result), ['error']);
}

test('status reports Calendar authorization', { skip }, () => {
  const status = run(['status']);
  assert.deepEqual(Object.keys(status), ['access']);
  assert.ok(['notDetermined', 'fullAccess', 'denied', 'restricted', 'writeOnly'].includes(status.access));
});

test('unknown subcommands return a JSON error', { skip }, () => {
  assertError(['bogus']);
});

test('events requires --from', { skip }, () => {
  assertError(['events', '--to', '2026-12-05T00:00:00Z', '--ids', 'example']);
});

test('calendars requires full access and returns calendar metadata when granted', { skip }, () => {
  if (run(['status']).access !== 'fullAccess') {
    assertError(['calendars']);
    return;
  }

  const calendars = run(['calendars']);
  assert.ok(Array.isArray(calendars));
  for (const calendar of calendars) {
    assert.deepEqual(Object.keys(calendar).sort(), ['account', 'color', 'id', 'name', 'type']);
    for (const key of ['id', 'name', 'account']) assert.equal(typeof calendar[key], 'string');
    assert.match(calendar.color, /^#[0-9a-f]{6}$/);
    assert.ok(['local', 'calDAV', 'exchange', 'subscription', 'birthday'].includes(calendar.type));
  }
});

test('events return exclusive all-day ends and ordered timed dates', { skip }, (t) => {
  if (run(['status']).access !== 'fullAccess') {
    t.skip('Full Calendar access required');
    return;
  }

  const ids = run(['calendars']).map(({ id }) => id).join(',');
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const from = new Date(year, month - 2, 1).toISOString();
  const to = new Date(year, month + 3, 1).toISOString();
  const events = run(['events', '--from', from, '--to', to, '--ids', ids]);
  assert.ok(Array.isArray(events), 'Expected an events array');

  const bareDate = /^\d{4}-\d{2}-\d{2}$/;
  for (const { allDay, start, end } of events) {
    if (allDay) {
      assert.ok(bareDate.test(start) && bareDate.test(end), 'Expected bare all-day dates');
      assert.ok(end > start, 'Expected all-day end after start');
    } else {
      assert.ok(Date.parse(end) >= Date.parse(start), 'Expected timed end at or after start');
    }
  }
});
