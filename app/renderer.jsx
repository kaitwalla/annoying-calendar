import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { accessBanner, settingsOpenByDefault } from './view-state.mjs';
import { THEMES, applyTheme, themeById } from './themes.mjs';
import { eventColors } from './event-colors.mjs';
import '../public/ui.jsx';
import '../public/Calendar.jsx';
import '../public/Reminders.jsx';

window.React = React;
window.TaskistData = {
  occurrenceKeyOf: (event) => JSON.stringify([event.id, event.startTime]),
};
const { CalendarView, MeetingReminder, localCalendar } = window;

const leadOptions = [
  [5, '5 minutes before'], [2, '2 minutes before'],
  [1, '1 minute before'], [0, 'At meeting start'],
];

function Settings({ state, close }) {
  const { access, calendars, selected, reminders, theme, working } = state;
  const paletteOptions = { theme: themeById(theme), calendars };
  const [selection, setSelection] = useState(selected ?? []);
  const changeSelection = (id, checked) => {
    setSelection(checked ? [...selection, id] : selection.filter((item) => item !== id));
  };

  return (
    <section className="settings" aria-label="Calendar settings">
      <div className="settings-heading">
        <h2>Settings</h2>
        <button onClick={close}>Close settings</button>
      </div>
      <div className="settings-group">
        <h3>Calendar access</h3>
        {access === 'fullAccess' && <button disabled>Calendar access allowed ✓</button>}
        {access === 'notDetermined' && (
          <>
            <p>Annoying Calendar reads the calendars on this Mac. Nothing leaves your device.</p>
            <button disabled={working} onClick={() => localCalendar.requestAccess()}>Allow calendar access</button>
          </>
        )}
        {['denied', 'restricted', 'writeOnly'].includes(access) && (
          <>
            <p>Calendar access is turned off. Turn on Annoying Calendar under Privacy &amp; Security → Calendars.</p>
            <button disabled={working} onClick={() => localCalendar.openPrivacySettings()}>Open System Settings</button>
          </>
        )}
        {access === 'fullAccess' && calendars.length > 0 && (
          <fieldset disabled={working}>
            <legend>Calendars to show</legend>
            {Object.entries(Object.groupBy(calendars, (calendar) => calendar.account)).map(([account, accountCalendars]) => (
              <div className="calendar-account" key={account}>
                <h4>{account}</h4>
                {accountCalendars.map(({ id, name }) => (
                  <label key={id}>
                    <input type="checkbox" checked={selection.includes(id)} onChange={(event) => changeSelection(id, event.target.checked)} />
                    <span className="swatch" style={{ backgroundColor: eventColors({ calendarId: id }, paletteOptions).accent }} aria-hidden="true" />
                    {name}
                  </label>
                ))}
              </div>
            ))}
            <button disabled={JSON.stringify(selection) === JSON.stringify(selected ?? [])} onClick={() => localCalendar.select(selection)}>
              Save calendars
            </button>
          </fieldset>
        )}
      </div>
      <div className="settings-group">
        <h3>Meeting reminders</h3>
        <fieldset disabled={working}>
          <legend className="visually-hidden">Reminder preferences</legend>
          <label>
            <input type="checkbox" checked={reminders.enabled} onChange={(event) => {
              localCalendar.reminders({ ...reminders, enabled: event.target.checked });
            }} />
            Show full-screen meeting reminders
          </label>
          {leadOptions.map(([lead, label]) => (
            <label className="lead" key={lead}>
              <input type="checkbox" disabled={!reminders.enabled} checked={reminders.leadTimes.includes(lead)}
                onChange={(event) => {
                  const leadTimes = event.target.checked
                    ? [...reminders.leadTimes, lead]
                    : reminders.leadTimes.filter((minute) => minute !== lead);
                  localCalendar.reminders({ ...reminders, leadTimes });
                }} />
              {label}
            </label>
          ))}
        </fieldset>
        <button onClick={() => window.dispatchEvent(new Event('taskist:test-reminder'))}>Preview reminder</button>
      </div>
      <div className="settings-group">
        <h3 id="theme-heading">Theme</h3>
        <select aria-labelledby="theme-heading" value={theme} disabled={working}
          onChange={(event) => localCalendar.theme(event.target.value)}>
          {THEMES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
    </section>
  );
}

function App() {
  const [state, setState] = useState(null);
  const [settings, setSettings] = useState(null);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const unsubscribe = localCalendar.onState(setState);
    localCalendar.read().then(setState);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { unsubscribe(); clearInterval(tick); };
  }, []);

  const theme = state?.theme;
  useLayoutEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  if (!state) return null;
  const hasAccess = state.access === 'fullAccess';
  const showSettings = settings ?? settingsOpenByDefault(state);
  const banner = accessBanner(state);
  const status = state.working ? 'Working…' : state.fetchedAt
    ? `Last synced ${new Date(state.fetchedAt).toLocaleString()}`
    : 'No calendar access';
  const emptyMessage = hasAccess ? 'No upcoming meetings in the selected calendars' : 'Allow calendar access to see your meetings';
  const coverage = state.rangeStart && state.rangeEnd && (() => {
    const format = (date) => date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    return `Saved coverage · ${format(new Date(state.rangeStart))} – ${format(new Date(Date.parse(state.rangeEnd) - 1))}`;
  })();

  return (
    <main>
      <header className="toolbar">
        <div className="sync-status" role="status"
          data-sync={state.working ? 'working' : hasAccess && state.fetchedAt && !state.error ? 'ok' : 'off'}>
          {status}
          {coverage && <small>{coverage}</small>}
        </div>
        <div className="button-row">
          {hasAccess && <button disabled={state.working} onClick={() => localCalendar.refresh()}>Sync now</button>}
          <button aria-expanded={showSettings} onClick={() => setSettings(!showSettings)}>Settings</button>
        </div>
      </header>
      {banner && (
        <div className="access-banner" role="status">
          <span>{banner.message}</span>
          <button disabled={state.working} onClick={() => localCalendar[banner.action]()}>{banner.label}</button>
        </div>
      )}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {showSettings && <Settings key={JSON.stringify(state.selected)} state={state} close={() => setSettings(false)} />}
      <CalendarView calendar={state} now={now} desktop={{
        emptyMessage,
        eventColors: (event, options) => eventColors(event, { ...options, theme: themeById(theme), calendars: state.calendars }),
      }} />
      <MeetingReminder reminders={state.reminders} events={state.events} now={now} />
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
