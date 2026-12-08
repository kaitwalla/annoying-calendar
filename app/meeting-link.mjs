const CLARI_PATTERN = /https?:\/\/(?:[a-z0-9-]+\.)*copilot\.clari\.com\/[^\s"'<>)\]]+/i;

const JOIN_PATTERNS = [
  CLARI_PATTERN,
  /https?:\/\/meet\.google\.com\/[^\s"'<>)\]]+/i,
  /https?:\/\/teams\.microsoft\.com\/l\/meetup-join\/[^\s"'<>)\]]+/i,
  /https?:\/\/teams\.microsoft\.com\/meet\/[^\s"'<>)\]]+/i,
  /https?:\/\/teams\.live\.com\/meet\/[^\s"'<>)\]]+/i,
  /https?:\/\/[a-z0-9.-]*zoom\.us\/(?:j|my|w|s|wc\/join)\/[^\s"'<>)\]]+/i,
  /https?:\/\/[a-z0-9.-]*webex\.com\/[^\s"'<>)\]]*\/(?:j\.php|meet|join)[^\s"'<>)\]]*/i,
  /https?:\/\/whereby\.com\/[^\s"'<>)\]]+/i,
  /https?:\/\/[a-z0-9.-]*doxy\.me\/[^\s"'<>)\]]+/i,
  /https?:\/\/(?:www\.)?gotomeet(?:ing)?\.(?:me|com)\/[^\s"'<>)\]]+/i,
];
function extractMeetingLink(location, description) {
  const hay = [location, description].filter(Boolean).join('\n');
  if (!hay) return '';
  for (const re of JOIN_PATTERNS) { const m = re.exec(hay); if (m) return m[0].replace(/[.,]+$/, ''); }
  return '';
}

function entryPointVideo(cd) {
  if (!cd || !Array.isArray(cd.entryPoints)) return '';
  const ok = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);
  const video = cd.entryPoints.find((p) => p && p.entryPointType === 'video' && ok(p.uri));
  if (video) return video.uri.trim();
  const known = cd.entryPoints.find((p) => p && ok(p.uri) && /(meet\.google|zoom\.us|teams\.(microsoft|live)|webex|whereby|doxy)/i.test(p.uri));
  return known ? known.uri.trim() : '';
}

export function pickMeetingLink(e) {
  const clari = CLARI_PATTERN.exec([e && e.location, e && e.description].filter(Boolean).join('\n'));
  if (clari) return clari[0].replace(/[.,]+$/, '');
  if (e && typeof e.meetLink === 'string' && /^https?:\/\//i.test(e.meetLink)) return e.meetLink.trim();
  const cd = entryPointVideo(e && e.conferenceData);
  if (cd) return cd;
  return extractMeetingLink(e && e.location, e && e.description);
}
