// ============================================================
// Taskist — shared UI primitives + formatters (RawBlock)
// ============================================================

// ---- time / date formatting ----
function pad(n) { return String(n).padStart(2, '0'); }
function fmtTime(ts) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function fmtDate(ts) {
  const d = new Date(ts);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}
function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function fmtDayHeader(ts) {
  const d = new Date(ts);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(ts); that.setHours(0, 0, 0, 0);
  const diff = Math.round((today - that) / 86400000);
  let rel = '';
  if (diff === 0) rel = 'TODAY · ';
  else if (diff === 1) rel = 'YESTERDAY · ';
  return `${rel}${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}
// returns {text, overdue} for a due timestamp
function dueMeta(ts) {
  if (!ts) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(ts); that.setHours(0, 0, 0, 0);
  const diff = Math.round((that - today) / 86400000);
  if (diff < 0) return { text: `OVERDUE ${-diff}D`, overdue: true };
  if (diff === 0) return { text: 'DUE TODAY', overdue: false, soon: true };
  if (diff === 1) return { text: 'DUE TMRW', overdue: false, soon: true };
  return { text: `DUE ${fmtDate(ts)}`, overdue: false };
}

// ---- Personal-task purple. Deep purple delineates personal tasks; the
// brighter "electric" purple is reserved for P0 personals (the do-first ones).
const PERSONAL = '#8000FF';
const PERSONAL_P0 = '#BF00FF';

// The app-wide view mode ('personal' | 'both' | 'work') filters which tasks are
// shown. Work = everything that isn't personal (Slack/Asana + work-local tasks).
function matchesMode(task, mode) {
  if (mode === 'personal') return task.kind === 'personal';
  if (mode === 'work') return task.kind !== 'personal';
  return true; // 'both'
}

// ---- SourceTag: SLACK = filled, ASANA = outlined, LOCAL = dashed ----
// (structural distinction, no color). Personal local tasks are the exception:
// they read PERSONAL in purple so they stand apart from work everywhere.
function SourceTag({ source, kind }) {
  const personal = kind === 'personal';
  const variants = {
    slack: { background: 'var(--black)', color: 'var(--white)', border: '2px solid var(--black)' },
    asana: { background: 'var(--white)', color: 'var(--black)', border: '2px solid var(--black)' },
    local: { background: 'var(--white)', color: 'var(--black)', border: '2px dashed var(--black)' },
  };
  const v = personal
    ? { background: 'var(--white)', color: PERSONAL, border: `2px dashed ${PERSONAL}` }
    : (variants[source] || variants.asana);
  return (
    <span style={{
      fontFamily: "'Space Mono', monospace", fontSize: 10, fontWeight: 700,
      letterSpacing: 1, textTransform: 'uppercase', padding: '2px 7px',
      lineHeight: 1, whiteSpace: 'nowrap', ...v,
    }}>
      {personal ? 'personal' : source}
    </span>
  );
}

// ---- Priority: P0 (red, do-first) → P4 (faint), null = unprioritized ----
// P0 is the one colored signifier (urgent). P1→P4 are weight-graded black
// outlines that use currentColor, so they stay legible on hovered/inverted
// (black) rows and on the white detail panel alike.
const PRIORITY_ORDER = [null, 0, 1, 2, 3, 4]; // cycle order; null first so one click on an unset task → P0
function nextPriority(level) {
  const i = PRIORITY_ORDER.indexOf(level == null ? null : level);
  return PRIORITY_ORDER[(i + 1) % PRIORITY_ORDER.length];
}
// P0 is the one colored priority signifier: red for work, electric purple for
// personal. P1→P4 stay neutral (currentColor) so they invert cleanly on hover.
function priorityBoxStyle(level, personal) {
  if (level === 0) { const c = personal ? PERSONAL_P0 : '#FF0000'; return { border: `3px solid ${c}`, color: c }; }
  if (level === 1) return { border: '3px solid currentColor' };
  if (level === 2) return { border: '2px solid currentColor' };
  if (level === 3) return { border: '1px solid currentColor' };
  return { border: '1px solid currentColor', opacity: 0.5 }; // P4
}
function PriorityTag({ level, onClick, title, personal }) {
  const interactive = !!onClick;
  const base = {
    fontFamily: "'Space Mono', monospace", fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
    width: 34, height: 24, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    boxSizing: 'border-box', userSelect: 'none', cursor: interactive ? 'pointer' : 'default',
    background: 'transparent',
  };
  if (level == null) {
    if (!interactive) return null;
    return (
      <span onClick={onClick} title={title || 'Click to set priority'}
        style={{ ...base, border: '1px dashed var(--grey-border)', color: 'var(--grey-border)' }}>+</span>
    );
  }
  return (
    <span onClick={onClick} title={title || (interactive ? 'Click to change priority' : undefined)}
      style={{ ...base, ...priorityBoxStyle(level, personal) }}>P{level}</span>
  );
}

// ---- PrioritySelect: segmented NONE + P0–P4 picker ----
// Shared by the new-task composer, inbox triage, and the detail panel so the
// priority control looks and behaves identically everywhere. `value` is the
// priority level (0–4) or null for unprioritized.
const PRIORITY_OPTIONS = [
  { v: null, label: 'NONE' }, { v: 0, label: 'P0' }, { v: 1, label: 'P1' },
  { v: 2, label: 'P2' }, { v: 3, label: 'P3' }, { v: 4, label: 'P4' },
];
function PrioritySelect({ value, onChange, size = 'md', personal }) {
  const h = size === 'sm' ? 38 : 42;
  const p0Color = personal ? PERSONAL_P0 : '#FF0000';
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {PRIORITY_OPTIONS.map((o) => {
        const sel = (value == null ? null : value) === o.v;
        const isP0 = o.v === 0;
        return (
          <button key={String(o.v)} type="button" onClick={() => onChange(o.v)}
            style={{
              fontFamily: "'Space Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: 1,
              padding: '0 16px', height: h, cursor: 'pointer', boxSizing: 'border-box',
              border: `3px solid ${isP0 ? p0Color : 'var(--black)'}`,
              background: sel ? (isP0 ? p0Color : 'var(--black)') : 'var(--white)',
              color: sel ? 'var(--white)' : (isP0 ? p0Color : 'var(--black)'),
            }}>{o.label}</button>
        );
      })}
    </div>
  );
}

// ---- DeptTag: 1px outlined mono (lighter than the 2px source tag) ----
function DeptTag({ dept }) {
  if (!dept) return null;
  return (
    <span style={{
      fontFamily: "'Space Mono', monospace", fontSize: 10, fontWeight: 700,
      letterSpacing: 1, textTransform: 'uppercase', padding: '2px 7px',
      border: '1px solid var(--black)', color: 'var(--black)', background: 'var(--white)',
      lineHeight: 1, whiteSpace: 'nowrap',
    }}>{dept}</span>
  );
}

// ---- Meta label (mono, tracked, grey) ----
function Meta({ children, dim, style }) {
  return (
    <span style={{
      fontFamily: "'Space Mono', monospace", fontSize: 11, letterSpacing: 1,
      textTransform: 'uppercase', color: dim ? 'var(--content-tertiary)' : 'var(--black)', ...style,
    }}>
      {children}
    </span>
  );
}

// ---- SourceLink: blue hyperlink back to the original Slack/Asana item ----
// Blue (#0000FF) is reserved for links in RawBlock — this is its home.
function SourceLink({ url, source, compact, onClick, color }) {
  if (!url) return null;
  const label = source === 'slack' ? 'OPEN IN SLACK' : 'OPEN IN ASANA';
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      onClick={(e) => { e.stopPropagation(); if (onClick) onClick(e); }}
      style={{
        fontFamily: "'Space Mono', monospace", fontSize: compact ? 11 : 13,
        fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase',
        color: color || 'var(--link)', textDecoration: 'underline', whiteSpace: 'nowrap',
      }}>
      {compact ? 'OPEN ↗' : `${label} ↗`}
    </a>
  );
}

// ---- Description: collapsible block for the source description ----
// (Asana task notes / Slack message text). Preserves line breaks.
function Description({ text, label = 'DESCRIPTION', defaultOpen = true, style }) {
  const [open, setOpen] = React.useState(defaultOpen);
  if (!text) return null;
  return (
    <div style={{ border: '3px solid var(--black)', ...style }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          cursor: 'pointer', boxSizing: 'border-box', padding: '9px 14px', textAlign: 'left',
          border: 'none', borderBottom: open ? '3px solid var(--black)' : 'none',
          background: open ? 'var(--black)' : 'var(--white)', color: open ? 'var(--white)' : 'var(--black)',
          fontFamily: "'Space Mono', monospace", fontSize: 11, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase',
        }}>
        <span>{label}</span>
        <span style={{ fontFamily: "'Archivo Black', sans-serif", fontSize: 13, lineHeight: 1 }}>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div style={{
          fontFamily: "'Work Sans', sans-serif", fontSize: 15, lineHeight: 1.6, color: 'var(--black)',
          whiteSpace: 'pre-wrap', wordBreak: 'break-word', padding: '14px 16px', background: 'var(--white)',
        }}>
          {text}
        </div>
      )}
    </div>
  );
}

// ---- Attachments: files + links carried over from the source message ----
function Attachments({ items, label = 'ATTACHMENTS & LINKS' }) {
  const list = (items || []).filter((a) => a && a.url);
  if (!list.length) return null;
  const imgExt = /\.(png|jpe?g|gif|webp|bmp|svg)(\?|#|$)/i;
  // Slack file bytes are token-gated → route through the server proxy. A direct
  // image link can be shown as-is.
  const imageSrc = (a) => {
    if (a.image && a.preview) return `/api/slack/image?u=${encodeURIComponent(a.preview)}`;
    if (a.type === 'link' && imgExt.test(a.url)) return a.url;
    return null;
  };
  const tagStyle = (a) => ({
    fontFamily: "'Space Mono', monospace", fontSize: 10, fontWeight: 700, letterSpacing: 1,
    textTransform: 'uppercase', padding: '2px 7px', lineHeight: 1, whiteSpace: 'nowrap',
    border: '2px solid var(--black)',
    background: a.type === 'file' ? 'var(--black)' : 'var(--white)',
    color: a.type === 'file' ? 'var(--white)' : 'var(--black)',
  });
  const linkLabelStyle = { fontFamily: "'Work Sans', sans-serif", fontSize: 14, color: 'var(--link)', textDecoration: 'underline', wordBreak: 'break-word', minWidth: 0 };
  return (
    <div style={{ marginTop: 18, border: '3px solid var(--black)' }}>
      <div style={{
        fontFamily: "'Space Mono', monospace", fontSize: 11, fontWeight: 700, letterSpacing: 2,
        textTransform: 'uppercase', padding: '9px 14px', borderBottom: '3px solid var(--black)',
        background: 'var(--black)', color: 'var(--white)',
      }}>{label} [{list.length}]</div>
      <div>
        {list.map((a, i) => {
          const src = imageSrc(a);
          const border = i ? '1px solid var(--grey-border)' : 'none';
          // Image: show the thumbnail, with the openable link below it.
          if (src) {
            return (
              <div key={a.url + i} style={{ padding: '12px 14px', borderTop: border }}>
                <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ display: 'block' }}>
                  <img src={src} alt={a.title || ''} loading="lazy"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    style={{ display: 'block', maxWidth: '100%', maxHeight: 320, border: '2px solid var(--black)' }} />
                </a>
                <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, textDecoration: 'none' }}>
                  <span style={tagStyle(a)}>{a.type === 'file' ? 'FILE' : 'LINK'}</span>
                  <span style={linkLabelStyle}>{a.title || a.url}</span>
                </a>
              </div>
            );
          }
          return (
            <a key={a.url + i} href={a.url} target="_blank" rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderTop: border, textDecoration: 'none' }}>
              <span style={tagStyle(a)}>{a.type === 'file' ? 'FILE' : 'LINK'}</span>
              <span style={linkLabelStyle}>{a.title || a.url}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

// ---- thin section rule / label ----
function SectionLabel({ children, count }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'baseline', gap: 12,
      fontFamily: "'Space Mono', monospace", fontSize: 12, letterSpacing: 2,
      textTransform: 'uppercase', color: 'var(--black)', padding: '0 0 8px',
    }}>
      <span>{children}</span>
      {count != null && <span style={{ color: 'var(--content-tertiary)' }}>[{count}]</span>}
    </div>
  );
}

// Only allow http(s) links to be rendered as clickable hrefs (guards against a
// javascript:/data: scheme sneaking in via imported state or the unauthenticated
// PUT). Returns '' for anything else.
function safeUrl(url) {
  return (typeof url === 'string' && /^https?:\/\//i.test(url)) ? url : '';
}

// Short label for a JOIN button, by conferencing platform (shared by the Notes
// pane and the meeting-reminder overlay).
function joinLabel(url) {
  if (/zoom\.us/i.test(url)) return 'JOIN ZOOM';
  if (/teams\.(?:microsoft|live)\.com/i.test(url)) return 'JOIN TEAMS';
  if (/meet\.google\.com/i.test(url)) return 'JOIN MEET';
  if (/webex\.com/i.test(url)) return 'JOIN WEBEX';
  if (/whereby\.com/i.test(url)) return 'JOIN WHEREBY';
  if (/doxy\.me/i.test(url)) return 'JOIN VISIT';
  return 'JOIN MEETING';
}

// ---- useIsMobile: true below the 720px breakpoint (matches index.html CSS) ----
// Lets components restructure (not just restyle) for phones — the bottom nav,
// the calendar's list-only mode, per-task reorder buttons, full-bleed panels.
function useIsMobile(bp = 720) {
  const q = `(max-width: ${bp}px)`;
  // Guard matchMedia: absent under jsdom / non-browser hosts (→ treat as desktop).
  const hasMM = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const [m, setM] = React.useState(() => (hasMM ? window.matchMedia(q).matches : false));
  React.useEffect(() => {
    if (!hasMM) return undefined;
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); };
  }, [q]);
  return m;
}

window.TaskistUI = {
  fmtTime, fmtDate, fmtDayHeader, dayKey, dueMeta, useIsMobile,
  SourceTag, PriorityTag, PrioritySelect, nextPriority, DeptTag, SourceLink, Meta, SectionLabel, Description, Attachments, MONTHS, DAYS, joinLabel, safeUrl,
  PERSONAL, PERSONAL_P0, matchesMode,
};
