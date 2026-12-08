import assert from 'node:assert/strict';
import test from 'node:test';
import { popoverPosition } from './popover-position.mjs';

const trayBounds = { x: 1000, y: 0, width: 24, height: 24 };
const workArea = { x: 0, y: 25, width: 1920, height: 1055 };
const size = { width: 360, height: 480 };

test('centres under the icon', () => {
  assert.deepEqual(popoverPosition({ trayBounds, workArea, ...size }), { x: 832, y: 28 });
});

test('clamps at right edge', () => {
  assert.equal(popoverPosition({ trayBounds: { ...trayBounds, x: 1900 }, workArea, ...size }).x, 1554);
});

test('clamps at left edge of a secondary display', () => {
  assert.equal(popoverPosition({
    trayBounds: { ...trayBounds, x: -1430 },
    workArea: { x: -1440, y: 25, width: 1440, height: 875 },
    ...size,
  }).x, -1434);
});

test('clamps y into workArea', () => {
  assert.equal(popoverPosition({ trayBounds: { ...trayBounds, y: -10 }, workArea, ...size }).y, 25);
});
