export function todayAgenda(events, now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const date = [year, month + 1, day].map((part, index) =>
    String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
  const start = +new Date(year, month, day);
  const tomorrow = +new Date(year, month, day + 1);
  const allDay = [];
  const timed = [];

  for (const event of events) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(event.startTime)) {
      if (event.startTime <= date && date < event.endTime) allDay.push(event);
    } else if (event.startMs < tomorrow && event.endMs > start) {
      timed.push(event);
    }
  }

  timed.sort((a, b) => a.startMs - b.startMs || a.title.localeCompare(b.title));
  return { allDay, timed };
}

export function relativeLabel(event, nowMs) {
  if (event.endMs <= nowMs) return 'Ended';
  if (event.startMs <= nowMs) return 'Now';

  const minutes = Math.ceil((event.startMs - nowMs) / 60_000);
  if (minutes <= 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `in ${hours}h${remainder ? ` ${remainder}m` : ''}`;
}
