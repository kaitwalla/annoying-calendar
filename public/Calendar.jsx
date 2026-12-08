// ============================================================
// Taskist — Calendar view (read-only feed): LIST · MONTH
// The calendar feed is read-only and covers ~the next two weeks, so LIST
// (upcoming, grouped by day) fits best; MONTH renders the full grid but only
// the feed's window is populated. Events are colored by source — work (URL
// feed) in black, personal (Fastmail) in purple. Clicking a meeting opens a
// detail popover with JOIN + a link into that meeting's note. Cancelled
// meetings are hidden; multi-day events show on their start day.
// ============================================================

function CalendarView({ calendar, now, onOpenNote, mode, desktop }) {
  const { fmtTime, fmtDayHeader, dayKey, MONTHS, DAYS, joinLabel, safeUrl, useIsMobile, PERSONAL } = window.TaskistUI;
  const { seriesKeyOf, occurrenceKeyOf } = window.TaskistData;

  const isMobile = useIsMobile();
  const [view, setView] = React.useState('list'); // 'list' | 'month'
  // The 7-column MONTH grid can't fit a phone; force the agenda LIST there.
  const effView = isMobile ? 'list' : view;
  const [anchor, setAnchor] = React.useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); });
  const [selection, setSelected] = React.useState(null); // event shown in the popover

  // View mode scopes the calendar the same way it scopes tasks: personal shows
  // only Fastmail (personal) events, work only the URL feed, both shows all.
  const rawCount = calendar && Array.isArray(calendar.events) ? calendar.events.length : 0;
  const events = React.useMemo(() => {
    const all = calendar && Array.isArray(calendar.events) ? calendar.events : [];
    if (mode === 'personal') return all.filter((ev) => ev.source === 'fastmail');
    if (mode === 'work') return all.filter((ev) => ev.source !== 'fastmail');
    return all;
  }, [calendar, mode]);
  const selected = desktop && selection
    ? events.find((event) => occurrenceKeyOf(event) === occurrenceKeyOf(selection))
    : selection;
  // Per-source errors so one broken source (e.g. Fastmail) is labelled as such
  // and never reads as — or hides — the other (URL feed). Falls back to the
  // legacy combined `error` for older server responses.
  const errFeed = !desktop && calendar && (calendar.errors ? calendar.errors.feed : calendar.error);
  const errFastmail = !desktop && calendar && calendar.errors ? calendar.errors.fastmail : null;

  // ---- date helpers (local-time) ----
  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (ts, n) => { const d = startOfDay(ts); d.setDate(d.getDate() + n); return d.getTime(); };
  const isAllDay = (ev) => !!(ev.startTime && !String(ev.startTime).includes('T'));
  // The local day an event belongs to. All-day events carry a date-only string
  // (parse the parts so a UTC-midnight startMs can't shift them a day in local tz).
  const eventDayStart = (ev) => {
    if (isAllDay(ev)) { const [y, m, d] = ev.startTime.split('-').map(Number); if (y && m && d) return new Date(y, m - 1, d); }
    if (ev.startMs) return startOfDay(ev.startMs);
    return null;
  };
  const byStart = (a, b) => { const aa = isAllDay(a), ba = isAllDay(b); if (aa !== ba) return aa ? -1 : 1; return (a.startMs || 0) - (b.startMs || 0); };
  const isLive = (ev) => !isAllDay(ev) && ev.startMs && ev.endMs && now >= ev.startMs && now <= ev.endMs;
  // Personal (Fastmail) events read purple; work (URL feed) events read black.
  const isPersonal = (ev) => ev.source === 'fastmail';
  const evColor = (ev) => (desktop && ev.color ? ev.color : isPersonal(ev) ? PERSONAL : 'var(--black)');
  const hasPersonal = events.some(isPersonal);
  const hasWork = events.some((ev) => !isPersonal(ev));
  const todayKey = dayKey(now);

  const placeable = (ev) => !(ev.status && /cancel/i.test(ev.status)) && !!eventDayStart(ev);

  // events keyed by local day (for the week/month cells)
  const byDay = React.useMemo(() => {
    const m = new Map();
    for (const ev of events) {
      if (!placeable(ev)) continue;
      const k = dayKey(eventDayStart(ev).getTime());
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(ev);
    }
    for (const arr of m.values()) arr.sort(byStart);
    return m;
  }, [events]);

  // upcoming (from the start of today), flat + sorted, for the LIST view
  const upcoming = React.useMemo(() => {
    const bound = startOfDay(Date.now()).getTime();
    return events.filter((ev) => placeable(ev) && eventDayStart(ev).getTime() >= bound)
      .sort((a, b) => (eventDayStart(a).getTime() - eventDayStart(b).getTime()) || byStart(a, b));
  }, [events]);

  const bodyFont = "var(--cal-font-body, 'Work Sans', sans-serif)";
  const displayFont = "var(--cal-font-display, 'Archivo Black', sans-serif)";
  const monoFont = "var(--cal-font-mono, 'Space Mono', monospace)";
  const tracking = 'var(--cal-tracking, 1px)';
  const calendarCase = 'var(--cal-case, uppercase)';
  const radius = 'var(--cal-radius, 0)';
  const pillRadius = 'var(--cal-radius-pill, 0)';
  const liveGlow = 'var(--cal-glow-live, none)';
  const labelCase = (label) => desktop
    ? label.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    : label;
  const timeLabel = (ev) => (isAllDay(ev) ? labelCase('ALL DAY') : `${fmtTime(ev.startMs)}${ev.endMs ? `–${fmtTime(ev.endMs)}` : ''}`);

  const btn = (primary) => ({
    fontFamily: bodyFont, fontWeight: 700, fontSize: 13, letterSpacing: 'calc(var(--cal-tracking, 1px) * 1.5)', textTransform: calendarCase,
    padding: '11px 16px', cursor: 'pointer', boxSizing: 'border-box', border: 'var(--cal-border-3, 3px) solid var(--black)', textDecoration: 'none', borderRadius: pillRadius,
    background: primary ? 'var(--black)' : 'var(--white)', color: primary ? 'var(--white)' : 'var(--black)',
  });

  // ---- one meeting chip (month cells): time on its own line above the title,
  // colored by source (work=black, personal=purple) ----
  const chip = (ev) => {
    const live = isLive(ev);
    const colors = desktop?.eventColors?.(ev, { live });
    const c = colors?.accent ?? evColor(ev);
    return (
      <button className={live ? "cal-chip cal-chip--live" : "cal-chip"} key={occurrenceKeyOf(ev)} onClick={() => setSelected(ev)} title={`${timeLabel(ev)} · ${ev.title || ''}`}
        style={{
          display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', boxSizing: 'border-box',
          border: `var(--cal-border-2, 2px) solid ${c}`,
          borderRadius: radius, boxShadow: live ? liveGlow : undefined,
          ...(colors && { borderLeft: `var(--cal-stripe, 4px) solid ${c}` }),
          background: colors?.background ?? (live ? c : 'var(--white)'),
          color: colors?.text ?? (live ? 'var(--white)' : c),
          padding: '3px 5px', marginBottom: 4, fontFamily: bodyFont, fontSize: 11, fontWeight: 700, lineHeight: 1.3,
        }}>
        <span className="cal-time" style={{ textTransform: desktop ? calendarCase : undefined, display: 'block', fontFamily: monoFont, fontSize: 10, letterSpacing: 'calc(var(--cal-tracking, 1px) * 0.5)' }}>{timeLabel(ev)}</span>
        <span className="cal-event-title" style={{ display: 'block', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{ev.title || '(no title)'}</span>
      </button>
    );
  };

  // ---- LIST ----
  const renderList = () => {
    if (!upcoming.length) {
      const msg = desktop ? desktop.emptyMessage : rawCount === 0
        ? 'NO CALENDAR FEED — CONNECT ONE IN SETTINGS'
        : events.length === 0
          ? `NO ${mode === 'personal' ? 'PERSONAL' : 'WORK'} MEETINGS`
          : 'NO UPCOMING MEETINGS';
      return (
        <div className="cal-empty" style={{ fontFamily: monoFont, fontSize: 13, color: 'var(--content-tertiary)', padding: '40px 0', textAlign: 'center', letterSpacing: tracking }}>
          {msg}
        </div>
      );
    }
    const groups = [];
    let cur = null;
    for (const ev of upcoming) {
      const k = dayKey(eventDayStart(ev).getTime());
      if (!cur || cur.k !== k) { cur = { k, ts: eventDayStart(ev).getTime(), items: [] }; groups.push(cur); }
      cur.items.push(ev);
    }
    return groups.map((g) => (
      <div className="cal-day" key={g.k} style={{ marginBottom: 22 }}>
        <div className="cal-day-header" style={{ fontFamily: monoFont, fontSize: 12, fontWeight: 700, letterSpacing: tracking, textTransform: calendarCase, color: g.k === todayKey ? 'var(--black)' : 'var(--content-secondary)', borderBottom: 'var(--cal-border-2, 2px) solid var(--black)', paddingBottom: 6, marginBottom: 6 }}>
          {labelCase(fmtDayHeader(g.ts))}
        </div>
        {g.items.map((ev) => {
          const link = safeUrl(ev.meetingLink);
          const live = isLive(ev);
          const colors = desktop?.eventColors?.(ev);
          const c = colors?.accent ?? evColor(ev);
          return (
            <button className={live ? "cal-row cal-row--live" : "cal-row"} key={occurrenceKeyOf(ev)} onClick={() => setSelected(ev)}
              style={{ display: 'flex', alignItems: 'baseline', gap: 14, width: '100%', textAlign: 'left', cursor: 'pointer', boxShadow: live ? liveGlow : undefined, background: live ? 'var(--grey-sunken)' : 'transparent', border: 'none', borderLeft: `var(--cal-stripe, 4px) solid ${c}`, borderBottom: 'var(--cal-border-1, 1px) solid var(--grey-border)', padding: '10px 6px 10px 10px', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
              <span className="cal-time" style={{ textTransform: desktop ? calendarCase : undefined, fontFamily: monoFont, fontSize: 13, fontWeight: 700, minWidth: isMobile ? 84 : 116, color: colors?.text ?? c }}>{timeLabel(ev)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="cal-event-title" style={{ fontFamily: bodyFont, fontWeight: 700, fontSize: 15 }}>{ev.title || '(no title)'}</span>
                {ev.location ? <span className="cal-location" style={{ fontFamily: monoFont, fontSize: 11, color: 'var(--content-tertiary)', marginLeft: 10 }}>{ev.location}</span> : null}
              </span>
              {live ? <span className="cal-now" style={{ textTransform: desktop ? calendarCase : undefined, fontFamily: monoFont, fontSize: 10, color: 'var(--danger, #FF0000)', letterSpacing: tracking }}>{labelCase('● NOW')}</span> : null}
              {link ? <span className="cal-join" style={{ textTransform: desktop ? calendarCase : undefined, borderRadius: pillRadius, fontFamily: monoFont, fontSize: 10, letterSpacing: tracking, border: 'var(--cal-border-2, 2px) solid var(--black)', padding: '2px 6px', whiteSpace: 'nowrap' }}>{labelCase(joinLabel(link))} ↗</span> : null}
            </button>
          );
        })}
      </div>
    ));
  };

  // ---- MONTH (6-week grid) ----
  const renderMonth = () => {
    const d0 = new Date(anchor);
    const first = new Date(d0.getFullYear(), d0.getMonth(), 1);
    const gridStart = addDays(first.getTime(), -first.getDay());
    const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    const monthIdx = d0.getMonth();
    return (
      <div className="cal-month" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderTop: 'var(--cal-border-3, 3px) solid var(--black)', borderLeft: 'var(--cal-border-3, 3px) solid var(--black)' }}>
        {DAYS.map((dn) => (
          <div className="cal-weekday" key={dn} style={{ borderRight: 'var(--cal-border-3, 3px) solid var(--black)', borderBottom: 'var(--cal-border-3, 3px) solid var(--black)', padding: '6px 8px', textAlign: 'center', fontFamily: monoFont, fontSize: 10, letterSpacing: tracking, textTransform: desktop ? calendarCase : undefined }}>{labelCase(dn)}</div>
        ))}
        {cells.map((ts) => {
          const d = new Date(ts);
          const inMonth = d.getMonth() === monthIdx;
          const isToday = dayKey(ts) === todayKey;
          const evs = byDay.get(dayKey(ts)) || [];
          return (
            <div className={`cal-cell${isToday ? " cal-cell--today" : ""}${inMonth ? "" : " cal-cell--outside"}`} key={ts} style={{ borderRight: 'var(--cal-border-3, 3px) solid var(--black)', borderBottom: 'var(--cal-border-3, 3px) solid var(--black)', minHeight: 108, padding: 6, boxSizing: 'border-box', background: inMonth ? 'var(--white)' : 'var(--grey-sunken)', opacity: inMonth ? 1 : 0.5 }}>
              <div style={{ textAlign: 'right', marginBottom: 4 }}>
                <span style={{ display: 'inline-block', fontFamily: monoFont, fontSize: 12, fontWeight: 700, minWidth: 22, height: 22, lineHeight: '22px', textAlign: 'center', borderRadius: pillRadius, background: isToday ? 'var(--black)' : 'transparent', color: isToday ? 'var(--white)' : 'var(--black)' }}>{d.getDate()}</span>
              </div>
              {evs.map(chip)}
            </div>
          );
        })}
      </div>
    );
  };

  // ---- detail popover ----
  const renderPopover = () => {
    if (!selected) return null;
    const ev = selected;
    const link = safeUrl(ev.meetingLink);
    const openNote = () => { setSelected(null); if (onOpenNote) onOpenNote({ tab: 'meetings', key: seriesKeyOf(ev), occ: occurrenceKeyOf(ev) }); };
    return (
      <div className="cal-scrim" onClick={() => setSelected(null)} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box' }}>
        <div className="cal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Meeting details" data-cal-popover="1"
          style={{ width: '100%', maxWidth: 460, borderRadius: radius, boxShadow: 'var(--cal-shadow-dialog, none)', maxHeight: '90vh', overflowY: 'auto', background: 'var(--white)', color: 'var(--black)', border: 'var(--cal-border-4, 4px) solid var(--black)', padding: '20px 22px 18px', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ fontFamily: monoFont, fontSize: 11, letterSpacing: tracking, color: 'var(--content-tertiary)', textTransform: calendarCase }}>{labelCase(fmtDayHeader(eventDayStart(ev).getTime()))}</div>
            <button className="cal-btn" onClick={() => setSelected(null)} aria-label="Close" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: monoFont, fontSize: 18, lineHeight: 1, color: 'var(--black)' }}>×</button>
          </div>
          <h2 style={{ fontFamily: displayFont, fontSize: 26, lineHeight: 1.05, margin: '6px 0 10px', wordBreak: 'break-word' }}>{ev.title || '(no title)'}</h2>
          <div style={{ fontFamily: monoFont, fontSize: 13, letterSpacing: 'calc(var(--cal-tracking, 1px) * 0.5)', color: 'var(--content-secondary)', textTransform: calendarCase }}>
            {timeLabel(ev)}{ev.location ? ` · ${ev.location}` : ''}
          </div>
          {desktop && ev.calendarName ? <p>{ev.calendarName}</p> : null}
          {ev.organizer ? <div style={{ fontFamily: monoFont, fontSize: 11, letterSpacing: tracking, color: 'var(--content-tertiary)', textTransform: calendarCase, marginTop: 6 }}>{labelCase('ORGANIZER')} {ev.organizer}</div> : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
            {link ? <a className="cal-btn cal-btn--primary cal-join" href={link} target="_blank" rel="noopener noreferrer" aria-label="Join meeting" style={btn(true)}>{labelCase(joinLabel(link))} ↗</a> : null}
            {onOpenNote ? <button className="cal-btn" type="button" onClick={openNote} style={btn(false)}>OPEN NOTE →</button> : null}
            {desktop && safeUrl(ev.htmlLink) ? <a className="cal-btn" href={ev.htmlLink} target="_blank" rel="noopener noreferrer" style={btn(false)}>OPEN IN GOOGLE ↗</a> : null}
          </div>
        </div>
      </div>
    );
  };

  const viewModes = [{ key: 'list', label: 'LIST' }, { key: 'month', label: 'MONTH' }];
  const subtitle = effView === 'list'
    ? `${upcoming.length} UPCOMING`
    : (() => { const d = new Date(anchor); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; })();

  const shift = (delta) => {
    const d = new Date(anchor);
    setAnchor(new Date(d.getFullYear(), d.getMonth() + delta, 1).getTime());
  };
  const goToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); setAnchor(d.getTime()); };

  const navBtn = { fontFamily: monoFont, fontSize: 12, fontWeight: 700, letterSpacing: tracking, textTransform: calendarCase, padding: '7px 12px', borderRadius: pillRadius, cursor: 'pointer', boxSizing: 'border-box', border: 'var(--cal-border-2, 2px) solid var(--black)', background: 'var(--white)', color: 'var(--black)' };

  return (
    <div>
      <div className="cal-header" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
        <div>
          <h1 className="cal-title" style={{ textTransform: desktop ? calendarCase : undefined, fontFamily: displayFont, fontSize: 52, lineHeight: 1, margin: 0 }}>{labelCase('CALENDAR')}</h1>
          <div className="cal-subtitle" style={{ fontFamily: monoFont, fontSize: 12, letterSpacing: tracking, color: 'var(--content-tertiary)', marginTop: 8, textTransform: calendarCase }}>{labelCase(subtitle)}</div>
          {(hasPersonal && hasWork) && (
            <div style={{ display: 'flex', gap: 16, marginTop: 8 }}>
              {[['WORK', 'var(--black)'], ['PERSONAL', PERSONAL]].map(([lbl, c]) => (
                <span key={lbl} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: monoFont, fontSize: 10, fontWeight: 700, letterSpacing: tracking, color: 'var(--content-secondary)' }}>
                  <span style={{ width: 12, height: 12, border: `var(--cal-border-2, 2px) solid ${c}`, background: c, boxSizing: 'border-box' }} />{lbl}
                </span>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 12 }}>
          {effView !== 'list' && (
            <div className="cal-nav" data-cal-nav="1" style={{ display: 'flex', gap: 8 }}>
              <button className="cal-btn" onClick={() => shift(-1)} aria-label="Previous" style={navBtn}>{labelCase('‹ PREV')}</button>
              <button className="cal-btn" onClick={goToday} aria-label="Today" style={navBtn}>{labelCase('TODAY')}</button>
              <button className="cal-btn" onClick={() => shift(1)} aria-label="Next" style={navBtn}>{labelCase('NEXT ›')}</button>
            </div>
          )}
          <div className="cal-view-toggle" style={{ display: isMobile ? 'none' : 'flex' }}>
            {viewModes.map((m, i) => {
              const sel = view === m.key;
              return (
                <button className={sel ? "cal-btn cal-btn--primary" : "cal-btn"} key={m.key} aria-label={desktop ? m.label : undefined} onClick={() => setView(m.key)}
                  style={{ fontFamily: monoFont, fontSize: 11, fontWeight: 700, letterSpacing: tracking, textTransform: calendarCase, padding: '8px 16px', borderRadius: i ? `0 ${radius} ${radius} 0` : `${radius} 0 0 ${radius}`, cursor: 'pointer', boxSizing: 'border-box', border: 'var(--cal-border-2, 2px) solid var(--black)', borderLeft: i ? 'none' : 'var(--cal-border-2, 2px) solid var(--black)', background: sel ? 'var(--black)' : 'var(--white)', color: sel ? 'var(--white)' : 'var(--black)' }}>
                  {labelCase(m.label)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {errFeed ? <div style={{ fontFamily: monoFont, fontSize: 12, color: '#FF0000', border: 'var(--cal-border-2, 2px) solid #FF0000', padding: '8px 10px', marginBottom: 16 }}>URL FEED ERROR · {String(errFeed)}</div> : null}
      {errFastmail ? <div style={{ fontFamily: monoFont, fontSize: 12, color: '#FF0000', border: 'var(--cal-border-2, 2px) solid #FF0000', padding: '8px 10px', marginBottom: 16 }}>FASTMAIL ERROR · {String(errFastmail)}</div> : null}

      <div data-calendar-view={effView}>
        {effView === 'list' && renderList()}
        {effView === 'month' && renderMonth()}
      </div>

      {renderPopover()}
    </div>
  );
}

window.CalendarView = CalendarView;
