import { execFile, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { pickMeetingLink } from './meeting-link.mjs';

export function runHelper(helperPath, args) {
  return new Promise((resolve, reject) => {
    execFile(helperPath, args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 }, (error, stdout) => {
      if (error?.code === 'ENOENT') {
        reject(new Error('Calendar helper is missing.'));
        return;
      }
      let result;
      try {
        result = JSON.parse(stdout);
      } catch {
        reject(new Error('Calendar helper returned invalid output.'));
        return;
      }
      if (typeof result?.error === 'string') reject(new Error(result.error));
      else if (error) reject(new Error(error.message));
      else resolve(result);
    });
  });
}

const JOIN_HOST = /^(?:meet\.google\.com|teams\.(?:microsoft|live)\.com|(?:[\w-]+\.)*(?:copilot\.clari\.com|zoom\.us|webex\.com|doxy\.me)|whereby\.com|(?:www\.)?gotomeet(?:ing)?\.(?:me|com))$/i;

function knownJoinUrl(value) {
  const url = URL.parse(value);
  return url && /^https?:$/.test(url.protocol) && JOIN_HOST.test(url.hostname) ? value : '';
}

export function normalizeEvent(raw, calendar) {
  const { calendarId, eventId, start, end, allDay, organizer, location, notes, url } = raw;
  const startMs = Date.parse(allDay ? start + 'T00:00:00' : start);
  if (raw.declined || !Number.isFinite(startMs)) return null;
  return {
    id: JSON.stringify([calendarId, eventId]),
    calendarId,
    calendarName: calendar.name,
    color: calendar.color,
    title: raw.title || '(no title)',
    startTime: start,
    endTime: end,
    startMs,
    endMs: Date.parse(allDay ? end + 'T00:00:00' : end),
    organizer,
    location,
    meetingLink: pickMeetingLink({ location, description: notes, meetLink: knownJoinUrl(url) }),
  };
}

export function defaultSelection(calendars) {
  return calendars.filter(({ type }) => type !== 'subscription' && type !== 'birthday').map(({ id }) => id);
}

export function pruneSelection(selected, calendars) {
  const ids = new Set(calendars.map(({ id }) => id));
  return selected.filter((id) => ids.has(id));
}

export function eventWindow(now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  return {
    rangeStart: new Date(year, month - 3, 1).toISOString(),
    rangeEnd: new Date(year, month + 7, 1).toISOString(),
  };
}

export async function syncEventKit(helperPath, previousSelection, now = new Date()) {
  const { access } = await runHelper(helperPath, ['status']);
  if (access !== 'fullAccess') return { access };

  const calendars = await runHelper(helperPath, ['calendars']);
  const selected = previousSelection === null ? defaultSelection(calendars) : pruneSelection(previousSelection, calendars);
  const { rangeStart, rangeEnd } = eventWindow(now);
  const byId = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  const rawEvents = selected.length
    ? await runHelper(helperPath, ['events', '--from', rangeStart, '--to', rangeEnd, '--ids', selected.join(',')])
    : [];
  const events = rawEvents
    .map((raw) => normalizeEvent(raw, byId.get(raw.calendarId)))
    .filter(Boolean)
    .sort((a, b) => a.startMs - b.startMs);
  return { access, calendars, selected, events, rangeStart, rangeEnd, fetchedAt: Date.now() };
}

export function watchEventKit(helperPath, onChange) {
  const initialDelay = 5000;
  let restartDelay = initialDelay;
  let restartTimer;
  let changeTimer;
  let child;
  let stopped = false;

  function start() {
    child = spawn(helperPath, ['watch'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const lines = createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      if (stopped) return;
      restartDelay = initialDelay;
      if (line !== 'changed') return;
      clearTimeout(changeTimer);
      changeTimer = setTimeout(onChange, 2000);
    });
    // A spawn failure emits error before close.
    child.on('error', () => {});
    child.once('close', () => {
      child = undefined;
      if (stopped) return;
      restartTimer = setTimeout(start, restartDelay);
      restartDelay = Math.min(restartDelay * 2, 300_000);
    });
  }

  start();
  return () => {
    stopped = true;
    clearTimeout(restartTimer);
    clearTimeout(changeTimer);
    child?.kill();
  };
}
