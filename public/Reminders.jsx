// ============================================================
// Taskist — full-window meeting reminders
// Driven by the 1s `now` ticker against the calendar feed. Pops a
// take-over overlay at the configured lead times (5/2/1/0 min before).
// The 5/2/1 screens offer "snooze until meeting" → skip the remaining
// lead times and re-show at start (0). "Dismiss" (or closing the desktop
// window) is permanent: that occurrence never resurfaces. In the desktop
// app it also asks the main process to surface the window.
//   reminders config: { enabled: bool, leadTimes: number[] (⊆ [5,2,1,0]) }
// ============================================================

function MeetingReminder({ reminders, events, now }) {
  const { occurrenceKeyOf } = window.TaskistData;
  const { fmtTime, useIsMobile } = window.TaskistUI;
  const isMobile = useIsMobile();
  const cfg = reminders && typeof reminders === 'object' ? reminders : { enabled: false, leadTimes: [] };
  const leadTimes = Array.isArray(cfg.leadTimes) ? cfg.leadTimes : [];
  const enabled = !!cfg.enabled && leadTimes.length > 0;

  const [active, setActive] = React.useState(null);
  const firedRef = React.useRef(new Set());   // `${occKey}@${lead}` already shown
  const snoozedRef = React.useRef(new Set());  // occKeys snoozed until start
  const leadsRef = React.useRef(leadTimes);
  leadsRef.current = leadTimes;
  const isDesktop = !!(window.taskistDesktop && window.taskistDesktop.reminderOpen);

  // Apply the user's choice (from the in-app overlay OR the desktop reminder
  // window) to the engine, keyed by occurrence so it's closure-safe.
  const applyAction = React.useCallback((action, occKey) => {
    if (occKey) {
      if (action === 'snooze') { snoozedRef.current.add(occKey); for (const l of leadsRef.current) if (l > 0) firedRef.current.add(`${occKey}@${l}`); }
      // join/dismiss are permanent: mark every lead (incl. start) fired and clear
      // any pending snooze so this occurrence never resurfaces.
      else if (action === 'join' || action === 'dismiss') { snoozedRef.current.delete(occKey); for (const l of leadsRef.current) firedRef.current.add(`${occKey}@${l}`); firedRef.current.add(`${occKey}@0`); }
    }
    setActive(null);
  }, []);

  // The desktop reminder window reports its button click back here.
  React.useEffect(() => {
    const d = window.taskistDesktop;
    if (!d || !d.onReminderAction) return undefined;
    return d.onReminderAction(({ action, occKey }) => applyAction(action, occKey));
  }, [applyAction]);

  // Demo/preview: fire the reminder for the most recent meeting on demand
  // (Settings → "Preview reminder"). Bypasses the enabled/lead-time engine and
  // uses a throwaway occurrence key + a synthetic 5-min countdown, so it shows
  // the full UI (countdown, join, snooze) without touching real reminder state.
  const eventsRef = React.useRef(events);
  eventsRef.current = events;
  React.useEffect(() => {
    const onTest = () => {
      const evs = (eventsRef.current || []).filter((e) => e && e.startMs && e.startTime && String(e.startTime).includes('T'));
      const nowMs = Date.now();
      const past = evs.filter((e) => e.startMs <= nowMs);
      const future = evs.filter((e) => e.startMs > nowMs);
      const pick = past.length ? past.reduce((a, b) => (a.startMs >= b.startMs ? a : b))
        : future.length ? future.reduce((a, b) => (a.startMs <= b.startMs ? a : b)) : null;
      const link = pick ? window.TaskistUI.safeUrl(pick.meetingLink) : '';
      const start = nowMs + 5 * 60000;
      const payload = {
        occKey: `demo-${nowMs}`, lead: 5, title: pick ? pick.title : 'Demo Meeting',
        startMs: start, endMs: start + 30 * 60000, organizer: pick ? pick.organizer : '',
        location: pick ? pick.location : '', meetingLink: link, joinLabel: link ? window.TaskistUI.joinLabel(link) : '',
      };
      setActive(payload);
      if (isDesktop) { try { window.taskistDesktop.reminderOpen(payload); } catch (e) { /* noop */ } }
    };
    window.addEventListener('taskist:test-reminder', onTest);
    return () => window.removeEventListener('taskist:test-reminder', onTest);
  }, [isDesktop]);

  const GRACE_MS = 2 * 60 * 1000; // how long after start the "starting now" alert stays eligible
  const nonZero = leadTimes.filter((l) => l > 0).sort((a, b) => a - b);
  const hasZero = leadTimes.includes(0);
  const leadKey = leadTimes.join(',');

  // Evaluate on each tick. One reminder at a time; while one is showing we don't
  // surface another. We pick the SMALLEST crossed lead per meeting (so a reload
  // mid-sequence shows only the most imminent one, never a flood of stale alerts).
  React.useEffect(() => {
    if (!enabled || active) return;
    let best = null;
    for (const ev of (events || [])) {
      if (!ev || !ev.startMs || !ev.startTime || !String(ev.startTime).includes('T')) continue; // skip all-day
      if (ev.status && /cancel/i.test(ev.status)) continue;
      const occKey = occurrenceKeyOf(ev);
      let lead = null;
      if (now < ev.startMs) {
        if (!snoozedRef.current.has(occKey)) {
          const crossed = nonZero.filter((l) => now >= ev.startMs - l * 60000);
          if (crossed.length) lead = crossed[0]; // smallest = most imminent
        }
      } else if ((hasZero || snoozedRef.current.has(occKey)) && now < ev.startMs + GRACE_MS) {
        lead = 0; // snoozed meetings always resurface at start, even if 0 isn't a configured lead
      }
      if (lead == null) continue;
      if (firedRef.current.has(`${occKey}@${lead}`)) continue;
      if (!best || ev.startMs < best.ev.startMs) best = { ev, occKey, lead };
    }
    if (best) {
      firedRef.current.add(`${best.occKey}@${best.lead}`);
      const e = best.ev;
      const link = window.TaskistUI.safeUrl(e.meetingLink);
      const payload = {
        occKey: best.occKey, lead: best.lead, title: e.title, startMs: e.startMs, endMs: e.endMs,
        organizer: e.organizer, location: e.location, meetingLink: link, joinLabel: link ? window.TaskistUI.joinLabel(link) : '',
      };
      setActive(payload);
      // Desktop: hand it to a separate full-screen window. Web: the in-app overlay below renders it.
      if (isDesktop) { try { window.taskistDesktop.reminderOpen(payload); } catch (err) { /* noop */ } }
    }
  }, [now, enabled, events, leadKey]);

  // In the desktop app the reminder is a separate full-screen window, so the
  // in-app overlay never renders there (it would be invisible under it anyway).
  if (!active || isDesktop) return null;

  const remaining = active.startMs - now;
  const started = remaining <= 0;
  const mm = Math.max(0, Math.floor(remaining / 60000));
  const ss = Math.max(0, Math.floor((remaining % 60000) / 1000));
  const countdown = started ? 'STARTING NOW' : `STARTS IN ${mm}:${String(ss).padStart(2, '0')}`;
  const showSnooze = active.lead > 0 && !started;

  const snooze = () => applyAction('snooze', active.occKey);
  const dismiss = () => applyAction('dismiss', active.occKey);
  const joined = () => applyAction('join', active.occKey);

  const mono = { fontFamily: "'Space Mono', monospace" };
  const btn = (variant) => ({
    fontFamily: "'Work Sans', sans-serif", fontWeight: 700, fontSize: 14, letterSpacing: 1.5, textTransform: 'uppercase',
    padding: '14px 22px', cursor: 'pointer', boxSizing: 'border-box', border: '3px solid var(--black)', textDecoration: 'none',
    background: variant === 'primary' ? 'var(--black)' : 'var(--white)', color: variant === 'primary' ? 'var(--white)' : 'var(--black)',
  });
  const accent = started ? '#FF0000' : 'var(--black)';

  return (
    <div role="alertdialog" aria-label="Meeting reminder" data-reminder="1"
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--white)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobile ? 16 : 24, boxSizing: 'border-box' }}>
      <div style={{ width: '100%', maxWidth: 760, maxHeight: '100%', overflowY: 'auto', border: `6px solid ${accent}`, padding: isMobile ? '28px 20px' : '44px 40px', textAlign: 'center', boxSizing: 'border-box' }}>
        <div data-reminder-countdown style={{ ...mono, fontSize: 15, fontWeight: 700, letterSpacing: 3, textTransform: 'uppercase', color: accent }}>
          {countdown}
        </div>
        <h1 style={{ fontFamily: "'Archivo Black', sans-serif", fontSize: isMobile ? 32 : 46, lineHeight: 1.05, margin: '14px 0 10px', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{active.title}</h1>
        <div style={{ ...mono, fontSize: 13, letterSpacing: 1, color: 'var(--content-secondary)', textTransform: 'uppercase' }}>
          {fmtTime(active.startMs)}{active.endMs ? `–${fmtTime(active.endMs)}` : ''}
          {active.location ? ` · ${active.location}` : ''}
        </div>
        {active.organizer ? <div style={{ ...mono, fontSize: 11, letterSpacing: 1, color: 'var(--content-tertiary)', textTransform: 'uppercase', marginTop: 6 }}>ORGANIZER {active.organizer}</div> : null}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 32 }}>
          {window.TaskistUI.safeUrl(active.meetingLink) && (
            <a href={window.TaskistUI.safeUrl(active.meetingLink)} target="_blank" rel="noopener noreferrer" aria-label="Join meeting from reminder"
              onClick={joined} style={btn('primary')}>{window.TaskistUI.joinLabel(active.meetingLink)} ↗</a>
          )}
          {showSnooze && (
            <button type="button" aria-label="Snooze until meeting" onClick={snooze} style={btn('secondary')}>SNOOZE UNTIL MEETING</button>
          )}
          <button type="button" aria-label="Dismiss reminder" onClick={dismiss} style={btn('secondary')}>DISMISS</button>
        </div>
      </div>
    </div>
  );
}

window.MeetingReminder = MeetingReminder;
