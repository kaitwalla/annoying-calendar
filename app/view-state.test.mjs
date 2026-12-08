import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessBanner, settingsOpenByDefault } from './view-state.mjs';

const calendars = [{ id: 'a' }];

test('settingsOpenByDefault: first run opens', () => {
  assert.equal(settingsOpenByDefault({ access: 'notDetermined', calendars: [] }), true);
});

test('settingsOpenByDefault: returning user after update stays closed', () => {
  assert.equal(settingsOpenByDefault({ access: 'notDetermined', calendars }), false);
});

test('settingsOpenByDefault: granted stays closed', () => {
  assert.equal(settingsOpenByDefault({ access: 'fullAccess', calendars: [] }), false);
});

test('accessBanner renew after update', () => {
  assert.deepEqual(accessBanner({ access: 'notDetermined', calendars }), {
    kind: 'renew',
    message: 'Calendar access needs renewing after this update.',
    action: 'requestAccess',
    label: 'Allow',
  });
});

test('accessBanner off for denied/restricted/writeOnly', () => {
  for (const access of ['denied', 'restricted', 'writeOnly']) {
    assert.deepEqual(accessBanner({ access, calendars }), {
      kind: 'off',
      message: 'Calendar access is turned off. Showing your last sync.',
      action: 'openPrivacySettings',
      label: 'Open System Settings',
    }, access);
  }
});

test('accessBanner null when granted or first run', () => {
  assert.equal(accessBanner({ access: 'fullAccess', calendars }), null);
  assert.equal(accessBanner({ access: 'notDetermined', calendars: [] }), null);
});
