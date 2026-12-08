import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, powerMonitor, screen, shell, Tray } from 'electron';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReminderController } from '../electron/meeting-reminder.cjs';
import { runHelper, syncEventKit, watchEventKit } from './eventkit.mjs';
import { applySync, initialState, migrateState } from './state.mjs';
import { popoverPosition } from './popover-position.mjs';
import { THEMES, themeById } from './themes.mjs';

app.setName('Annoying Calendar');
app.setPath('userData', path.join(app.getPath('appData'), 'Annoying Calendar'));
const legacyStorePath = path.join(app.getPath('appData'), 'Taskist Calendar', 'calendar.json');

let state = initialState;
let storePath;
let error = '';
let working = false;
let mainWindow;
let popoverWindow;
let showingMain = false;
let lastPopoverBlur = -Infinity;
const popoverSize = { width: 360, height: 480 };
let tray;
let quitting = false;
let interval;
let stopWatching;
let refreshPending = false;

function reminderTheme() {
  const theme = themeById(state.theme);
  return { id: theme.id, colorScheme: theme.colorScheme, vars: { ...theme.vars, ...theme.tokens } };
}

function publicState() {
  return { ...state, error, working };
}

function broadcast() {
  for (const window of [mainWindow, popoverWindow]) {
    if (window && !window.isDestroyed()) window.webContents.send('calendar:state', publicState());
  }
}

async function save(nextState) {
  const temporary = `${storePath}.tmp`;
  await writeFile(temporary, JSON.stringify(nextState), { mode: 0o600 });
  await rename(temporary, storePath);
  const themeChanged = nextState.theme !== state.theme;
  state = nextState;
  if (themeChanged) popoverWindow?.setBackgroundColor(themeById(state.theme).vars['--white']);
}

async function run(operation) {
  if (working) return;
  working = true;
  error = '';
  broadcast();
  try {
    await operation();
  } catch (cause) {
    error = cause.message;
  } finally {
    working = false;
    broadcast();
    if (refreshPending && !quitting) {
      refreshPending = false;
      void run(refresh);
    }
  }
}

function onCalendarChanged() {
  if (working) refreshPending = true;
  else void run(refresh);
}

function helperPath(app) {
  const helper = path.join(__dirname, 'eventkit-helper');
  return app.isPackaged ? helper.replace(/([/\\])app\.asar(?=[/\\])/, '$1app.asar.unpacked') : helper;
}

async function refresh() {
  const helper = helperPath(app);
  await save(applySync(state, await syncEventKit(helper, state.selected)));
  if (state.access === 'fullAccess') {
    if (!quitting && !stopWatching) stopWatching = watchEventKit(helper, onCalendarChanged);
  } else {
    stopWatching?.();
    stopWatching = undefined;
  }
}

function openExternal(url) {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) return;
    return shell.openExternal(parsed.href).catch(() => {});
  } catch {
    return;
  }
}

const reminder = createReminderController({
  load: (window) => window.loadFile(path.join(__dirname, 'reminder.html')),
  onAction: (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('taskist:reminder-action', data);
    }
  },
});

function createCalendarWindow(options) {
  const window = new BrowserWindow({
    ...options,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  return window;
}

function hideDock() {
  if (!quitting) app.dock?.hide();
}

function createWindow() {
  mainWindow = createCalendarWindow({
    width: 1050, height: 800, minWidth: 750, minHeight: 500,
    title: 'Annoying Calendar',
  });
  mainWindow.on('hide', hideDock);
  mainWindow.on('close', (event) => {
    if (quitting || !tray) return;
    event.preventDefault();
    mainWindow.hide();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

async function showWindow() {
  if (quitting || showingMain) return;
  if (!mainWindow) {
    createWindow();
    mainWindow.once('ready-to-show', showWindow);
    return;
  }
  const window = mainWindow;
  showingMain = true;
  try {
    await app.dock?.show();
    if (quitting || window.isDestroyed()) return;
    window.show();
    window.focus();
  } finally {
    showingMain = false;
  }
}

function toggleWindow() {
  if (mainWindow?.isVisible()) mainWindow.hide();
  else showWindow();
}

function hidePopover() {
  popoverWindow?.hide();
}

function createPopover() {
  const window = createCalendarWindow({
    ...popoverSize, frame: false, resizable: false, skipTaskbar: true,
    fullscreenable: false, backgroundColor: themeById(state.theme).vars['--white'],
  });
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  window.setAlwaysOnTop(true, 'pop-up-menu');
  window.on('blur', () => {
    if (!window.isVisible()) return;
    lastPopoverBlur = performance.now();
    window.hide();
  });
  window.on('closed', () => { popoverWindow = null; });
  window.loadFile(path.join(__dirname, 'popover.html'));
  return window;
}

function togglePopover() {
  if (popoverWindow?.isVisible()) {
    hidePopover();
    return;
  }
  if (performance.now() - lastPopoverBlur < 300) return;
  const trayBounds = tray.getBounds();
  const { workArea } = screen.getDisplayNearestPoint({
    x: Math.round(trayBounds.x + trayBounds.width / 2),
    y: Math.round(trayBounds.y + trayBounds.height / 2),
  });
  popoverWindow ??= createPopover();
  const { x, y } = popoverPosition({ trayBounds, workArea, ...popoverSize });
  popoverWindow.setPosition(x, y);
  popoverWindow.show();
}

function registerHandlers() {
  const commands = {
    read: () => publicState(),
    openMain: () => {
      hidePopover();
      return showWindow();
    },
    hidePopover,
    refresh: () => run(refresh),
    select: (ids) => run(async () => {
      if (!Array.isArray(ids)) return;
      const selected = state.calendars.filter(({ id }) => ids.includes(id)).map(({ id }) => id);
      await save({ ...state, selected, events: state.events.filter((event) => selected.includes(event.calendarId)) });
      reminder.close();
      broadcast();
      await refresh();
    }),
    requestAccess: () => run(async () => {
      await runHelper(helperPath(app), ['request']);
      await refresh();
    }),
    openPrivacySettings: () => run(() =>
      shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars')),
    theme: (id) => {
      if (!THEMES.some((theme) => theme.id === id)) return;
      return run(() => save({ ...state, theme: id }));
    },
    reminders: (config) => run(async () => {
      const leads = Array.isArray(config?.leadTimes) ? config.leadTimes : [];
      const reminders = { enabled: config?.enabled === true, leadTimes: [5, 2, 1, 0].filter((lead) => leads.includes(lead)) };
      await save({ ...state, reminders });
      if (!reminders.enabled) reminder.close();
    }),
  };
  for (const [command, handler] of Object.entries(commands)) {
    ipcMain.handle(`calendar:${command}`, (event, value) => {
      if ((event.sender === mainWindow?.webContents || event.sender === popoverWindow?.webContents) &&
          event.senderFrame === event.sender.mainFrame) return handler(value);
    });
  }
  ipcMain.on('taskist:reminder-open', (event, payload) => {
    if (event.sender === mainWindow?.webContents && event.senderFrame === event.sender.mainFrame) reminder.open({ ...payload, theme: reminderTheme() });
  });
  ipcMain.on('taskist:reminder-action', (event, action) => reminder.act(event.sender, action));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (app.isReady()) showWindow();
  });
  app.on('activate', showWindow);
  app.on('window-all-closed', () => { if (!tray) app.quit(); });
  app.on('before-quit', () => {
    quitting = true;
    clearInterval(interval);
    stopWatching?.();
    reminder.close();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());

  app.whenReady().then(async () => {
    const directory = app.getPath('userData');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    storePath = path.join(directory, 'calendar.json');
    try {
      let legacy = false;
      const text = await readFile(storePath, 'utf8').catch(async (cause) => {
        if (cause.code !== 'ENOENT') throw cause;
        legacy = true;
        return readFile(legacyStorePath, 'utf8');
      });
      const stored = JSON.parse(text);
      state = migrateState(stored);
      if (legacy || Object.hasOwn(stored, 'encryptedCredentials')) await save(state);
    } catch (cause) {
      if (cause.code !== 'ENOENT') throw cause;
    }
    registerHandlers();
    if (process.platform === 'darwin') {
      const icon = nativeImage.createFromPath(path.join(__dirname, 'trayTemplate.png'));
      icon.setTemplateImage(true);
      tray = new Tray(icon);
      tray.setToolTip('Annoying Calendar');
      tray.on('click', togglePopover);
      tray.on('right-click', () => tray.popUpContextMenu(Menu.buildFromTemplate([
        { label: 'Open Calendar', click: showWindow },
        { label: 'Launch at Login', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
          click: ({ checked }) => app.setLoginItemSettings({ openAtLogin: checked }) },
        { role: 'quit' },
      ])));
      hideDock();
      globalShortcut.register('Control+Alt+Shift+Command+Y', toggleWindow);
    }
    createWindow();
    mainWindow.once('ready-to-show', () => {
      if (process.platform !== 'darwin' || !app.getLoginItemSettings().wasOpenedAtLogin) showWindow();
    });
    const refreshInBackground = () => run(refresh);
    refreshInBackground();
    interval = setInterval(refreshInBackground, 15 * 60_000);
    powerMonitor.on('resume', refreshInBackground);
  }).catch(() => {
    dialog.showErrorBox('Annoying Calendar', 'The local calendar could not be loaded.');
    app.quit();
  });
}
