export function hadAccessBefore(state) {
  return (state.calendars?.length ?? 0) > 0;
}

export function settingsOpenByDefault(state) {
  return state.access !== 'fullAccess' && !hadAccessBefore(state);
}

export function accessBanner(state) {
  if (state.access === 'fullAccess' || !hadAccessBefore(state)) return null;

  if (state.access === 'notDetermined') {
    return {
      kind: 'renew',
      message: 'Calendar access needs renewing after this update.',
      action: 'requestAccess',
      label: 'Allow',
    };
  }

  return {
    kind: 'off',
    message: 'Calendar access is turned off. Showing your last sync.',
    action: 'openPrivacySettings',
    label: 'Open System Settings',
  };
}
