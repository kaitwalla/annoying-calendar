import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySync, initialState, migrateState } from './state.mjs';

test('migrateState wipes Google install but keeps reminders', () => {
  const reminders = { enabled: true, leadTimes: [2] };
  const stored = {
    encryptedCredentials: 'legacy',
    calendars: [{ id: 'old' }],
    events: [{ calendarId: 'old' }],
    selected: ['old'],
    reminders,
  };
  assert.deepEqual(migrateState(stored), { ...initialState, reminders });
  assert.deepEqual(migrateState({ encryptedCredentials: null, events: stored.events }), initialState);
});

test('migrateState keeps EventKit state', () => {
  const stored = {
    access: 'fullAccess',
    calendars: [{ id: 'current' }],
    selected: [],
    events: [],
    fetchedAt: 123,
  };
  assert.deepEqual(migrateState(stored), { ...initialState, ...stored });
});

test('applySync access-only result keeps cached events', () => {
  const state = {
    ...initialState,
    access: 'fullAccess',
    calendars: [{ id: 'current' }],
    events: [{ id: 'one' }, { id: 'two' }],
  };
  assert.deepEqual(applySync(state, { access: 'denied' }), { ...state, access: 'denied' });
});

test('migrateState drops unknown theme', () => {
  assert.equal(initialState.theme, 'default');
  assert.equal(migrateState({ theme: 'unknown' }).theme, 'default');
  assert.equal(migrateState({ theme: 'nord' }).theme, 'nord');
});

test('migrateState keeps theme on Google wipe', () => {
  assert.deepEqual(migrateState({ encryptedCredentials: null, theme: 'nord' }), {
    ...initialState, theme: 'nord',
  });
});
