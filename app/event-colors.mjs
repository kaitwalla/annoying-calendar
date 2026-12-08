export function eventColors(ev, { live = false, theme, calendars = [] } = {}) {
  const palette = theme?.palette;
  const accent = palette
    ? palette[Math.max(0, calendars.findIndex(({ id }) => id === ev.calendarId)) % palette.length]
    : typeof ev.color === 'string' && /^#[0-9a-f]{6}$/i.test(ev.color) ? ev.color : 'var(--black)';
  return {
    accent,
    text: 'var(--black)',
    background: live ? 'var(--grey-sunken)' : 'var(--white)',
  };
}
