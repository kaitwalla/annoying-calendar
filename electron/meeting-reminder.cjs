// Shared desktop meeting alert: one foreground window per display.
const { BrowserWindow, screen, shell } = require('electron');
const path = require('node:path');

function createReminderController({ load, onAction }) {
  let reminderWins = [];
  let currentReminder = null;

  // Close every reminder window. Detach the 'closed' listener first so the
  // programmatic teardown doesn't re-enter the stray-dismiss path.
  function destroyReminderWindows() {
    const wins = reminderWins;
    reminderWins = [];
    for (const w of wins) {
      if (w && !w.isDestroyed()) { w.removeAllListeners('closed'); w.close(); }
    }
  }

  // Resolve the reminder exactly once: open the join link if asked, relay the
  // choice to the renderer, and tear down all windows. Guarded on currentReminder
  // so the first window to close (button click, or a stray OS close) wins and the
  // rest are no-ops.
  function finishReminder(action) {
    if (!['join', 'snooze', 'dismiss'].includes(action)) return;
    if (!currentReminder) return;
    const payload = currentReminder;
    currentReminder = null;
    if (action === 'join' && /^https?:\/\//i.test(payload.meetingLink || '')) {
      shell.openExternal(payload.meetingLink).catch((error) => console.error('Could not open meeting link:', error.message));
    }
    onAction({ action, occKey: payload.occKey });
    destroyReminderWindows();
  }

  const background = (payload) => payload.theme?.vars?.['--white'] || '#ffffff';

  function openReminderWindow(payload) {
    if (!payload || !Number.isFinite(payload.startMs) || typeof payload.occKey !== 'string') return;
    currentReminder = payload;
    // Already showing (e.g. a fresh lead time for the same meeting): just refresh
    // the data on every monitor and resurface them.
    const live = reminderWins.filter((w) => w && !w.isDestroyed());
    if (live.length) {
      for (const w of live) { w.setBackgroundColor(background(payload)); w.webContents.send('taskist:reminder-data', payload); w.show(); }
      live[0].focus();
      return;
    }
    const cursor = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    reminderWins = screen.getAllDisplays().map((disp) => {
      const w = new BrowserWindow({
        x: disp.bounds.x, y: disp.bounds.y, width: disp.bounds.width, height: disp.bounds.height,
        frame: false, show: false, resizable: false, movable: false, minimizable: false, maximizable: false,
        fullscreenable: true, skipTaskbar: true, backgroundColor: background(payload), title: 'Meeting Reminder',
        webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, 'reminder-preload.cjs') },
      });
      w.setAlwaysOnTop(true, 'screen-saver');
      w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      w.webContents.on('will-navigate', (event) => event.preventDefault());
      w.webContents.on('did-finish-load', () => {
        if (w.isDestroyed()) return;
        w.webContents.send('taskist:reminder-data', payload);
        w.show();
        if (disp.id === cursor.id) w.focus();   // attention goes to the monitor you're on
        try { w.setSimpleFullScreen(true); } catch (e) { /* best effort */ }
      });
      // Open the join link in the system browser; never an in-app navigation.
      w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
      // Closed without a button (OS close / quit) → dismiss the whole reminder.
      w.on('closed', () => finishReminder('dismiss'));
      load(w).catch(() => finishReminder('dismiss'));
      return w;
    });
  }

  return {
    open(payload) {
      try {
        openReminderWindow(payload);
      } catch (error) {
        console.error('Could not open meeting reminder:', error.message);
        finishReminder('dismiss');
      }
    },
    act(sender, action) {
      if (reminderWins.some((window) => window.webContents === sender)) finishReminder(action);
    },
    close() { finishReminder('dismiss'); },
  };
}

module.exports = { createReminderController };
