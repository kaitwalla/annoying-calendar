import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../public/ui.jsx';
import { eventColors } from './event-colors.mjs';
import { applyTheme, themeById } from './themes.mjs';
import { relativeLabel, todayAgenda } from './today.mjs';

const { joinLabel, safeUrl } = window.TaskistUI;
const { localCalendar } = window;
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const labelCase = (label) => label.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') localCalendar.hidePopover();
});

function Popover() {
  const [state, setState] = useState(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    function update(next) {
      applyTheme(next.theme);
      setState(next);
      setNow(new Date());
    }

    const unsubscribe = localCalendar.onState(update);
    localCalendar.read().then(update);
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  if (!state) return null;

  const { allDay, timed } = todayAgenda(state.events, now);
  const paletteOptions = { theme: themeById(state.theme), calendars: state.calendars };
  const nowMs = now.getTime();
  const hasRemaining = allDay.length > 0 || timed.some((event) => event.endMs > nowMs);
  const noAccess = state.access !== 'fullAccess' && !allDay.length && !timed.length;

  return (
    <main className="popover">
      <header><h1>Today · {dateFormat.format(now)}</h1></header>
      <section className="popover-agenda" aria-label="Today's meetings">
        {allDay.length > 0 && (
          <ul className="popover-chips">
            {allDay.map((event) => (
              <li key={event.id} title={event.title}>{event.title}</li>
            ))}
          </ul>
        )}
        {timed.length > 0 && (
          <ul className="popover-meetings">
            {timed.map((event) => {
              const relative = relativeLabel(event, nowMs);
              const ended = relative === 'Ended';
              const link = !ended && safeUrl(event.meetingLink);
              return (
                <li key={event.id} className={ended ? 'ended' : relative === 'Now' ? 'live' : undefined}>
                  <time dateTime={event.startTime}>{timeFormat.format(event.startMs)}</time>
                  <span className="swatch" style={{ backgroundColor: eventColors(event, paletteOptions).accent }} aria-hidden="true" />
                  <span className="popover-title" title={event.title}>{event.title}</span>
                  <span>{relative}</span>
                  {link && <a href={link} target="_blank" rel="noopener noreferrer">{labelCase(joinLabel(link))}</a>}
                </li>
              );
            })}
          </ul>
        )}
        {!hasRemaining && <p>{noAccess ? 'No calendar access' : 'No more meetings today'}</p>}
      </section>
      <footer><button type="button" onClick={() => localCalendar.openMain()}>Open Calendar</button></footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Popover />);
