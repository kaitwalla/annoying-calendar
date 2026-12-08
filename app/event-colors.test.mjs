import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventColors } from './event-colors.mjs';
import { themeById } from './themes.mjs';

test('calendar colour never used for text', () => {
  for (const color of ['#d03a20', '#b3dc6c', '#c2c2c2']) {
    assert.deepEqual(eventColors({ color }), {
      accent: color,
      text: 'var(--black)',
      background: 'var(--white)',
    });
  }
});

test('live uses theme background, not calendar colour', () => {
  assert.equal(eventColors({ color: '#d03a20' }, { live: true }).background, 'var(--grey-sunken)');
});

test('missing or invalid colour falls back', () => {
  for (const color of [undefined, 'red', '#fff']) {
    assert.equal(eventColors({ color }).accent, 'var(--black)');
  }
});

test('eventColors maps by calendar index', () => {
  const theme = themeById('vaporwave');
  const color = '#d03a20';
  const calendars = ['a', 'b', 'c'].map((id) => ({ id, color }));
  const options = { calendars, theme };
  const accent = (calendarId) => eventColors({ calendarId, color }, options).accent;
  assert.equal(accent('b'), theme.palette[1]);
  assert.notEqual(accent('a'), accent('b'));
  assert.equal(accent('unknown'), theme.palette[0]);

  const moreCalendars = [...calendars, ...['d', 'e', 'f', 'g', 'h', 'i'].map((id) => ({ id, color }))];
  assert.equal(eventColors({ calendarId: 'i' }, { theme, calendars: moreCalendars }).accent, theme.palette[0]);
});
