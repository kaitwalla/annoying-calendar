import { themeById } from './themes.mjs';

export const initialState = {
  access: 'notDetermined',
  calendars: [],
  selected: null,
  events: [],
  fetchedAt: 0,
  theme: 'default',
  reminders: { enabled: false, leadTimes: [5, 1, 0] },
};

export function migrateState(stored) {
  const theme = themeById(stored.theme).id;
  if (Object.hasOwn(stored, 'encryptedCredentials')) {
    return { ...initialState, theme, reminders: stored.reminders ?? initialState.reminders };
  }
  return { ...initialState, ...stored, theme };
}

export function applySync(state, result) {
  return { ...state, ...result };
}
