const { once } = require('node:events');
const { mkdir, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, join, relative, resolve, sep } = require('node:path');
const { chromium } = require('playwright');
const { fixtureState } = require('./fixture-state.cjs');

const appDir = resolve(__dirname, '../dist/app');
const shotsDir = resolve(__dirname, '../dist/shots');
const mimeTypes = new Map([
  ['.html', 'text/html'],
  ['.js', 'text/javascript'],
  ['.css', 'text/css'],
  ['.woff2', 'font/woff2'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
]);

async function serveApp(request, response) {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (pathname === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const file = resolve(appDir, `.${pathname}`);
    const type = mimeTypes.get(extname(file));
    if (!file.startsWith(appDir + sep) || !type) {
      response.writeHead(404).end();
      return;
    }
    const content = await readFile(file);
    response.writeHead(200, { 'Content-Type': type }).end(content);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}

function stubPreload(initialState) {
  let state = initialState;
  const listeners = new Set();
  const update = (changes) => {
    state = { ...state, ...changes };
    for (const listener of listeners) listener(state);
  };
  const noop = () => {};

  window.localCalendar = {
    read: async () => state,
    refresh: async () => update({ fetchedAt: Date.now() }),
    select: async (selected) => update({
      selected,
      events: initialState.events.filter((event) => selected.includes(event.calendarId)),
    }),
    requestAccess: async () => update({ access: 'fullAccess' }),
    openPrivacySettings: async () => {},
    reminders: async (reminders) => update({ reminders }),
    theme: async (theme) => update({ theme }),
    openMain: async () => {},
    hidePopover: async () => {},
    onState: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  window.taskistDesktop = { reminderOpen: noop, onReminderAction: () => noop };
}

async function captureTheme(browser, origin, nowMs, theme, reportError, capture) {
  const state = fixtureState(nowMs, theme);
  const context = await browser.newContext({
    viewport: { width: 1100, height: 800 },
    deviceScaleFactor: 2,
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(10_000);
  context.on('page', (page) => {
    page.on('console', (message) => {
      if (message.type() === 'error') reportError(theme, page.url(), message.text());
    });
    page.on('pageerror', (error) => reportError(theme, page.url(), error.message));
  });

  try {
    await context.addInitScript(stubPreload, state);
    const page = await context.newPage();
    await page.clock.setFixedTime(nowMs);
    const open = async (file) => {
      await page.goto(`${origin}/${file}`);
    };
    const shot = async (view) => {
      await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme);
      await capture(page, `${theme}-${view}.png`);
    };
    const liveTitle = state.events.find((event) =>
      event.meetingLink && event.startMs <= nowMs && nowMs < event.endMs).title;
    const liveMeeting = page.getByRole('button').filter({
      has: page.getByText(liveTitle, { exact: true }),
    });
    const list = page.locator('[data-calendar-view="list"]');
    const month = page.locator('[data-calendar-view="month"]');

    await open('index.html');
    await list.locator(liveMeeting).waitFor();
    await shot('list');

    await page.getByRole('button', { name: 'MONTH', exact: true }).click();
    await month.locator(liveMeeting).scrollIntoViewIfNeeded();
    await shot('month');

    await page.getByRole('button', { name: 'LIST', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('region', { name: 'Calendar settings' }).scrollIntoViewIfNeeded();
    await shot('settings');

    await page.getByRole('button', { name: 'Close settings' }).click();
    await list.locator(liveMeeting).click();
    await page.getByRole('dialog', { name: 'Meeting details' })
      .getByRole('heading', { name: liveTitle, exact: true }).waitFor();
    await shot('detail');

    await page.setViewportSize({ width: 360, height: 480 });
    await open('popover.html');
    await page.getByRole('region', { name: "Today's meetings" })
      .getByText(liveTitle, { exact: true }).waitFor();
    await shot('popover');
  } finally {
    await context.close();
  }
}

async function main() {
  const { THEMES } = await import('../themes.mjs');
  await mkdir(shotsDir, { recursive: true });
  const server = createServer(serveApp);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  let browser;
  let count = 0;
  let pageErrors = 0;
  const reportError = (theme, url, message) => {
    pageErrors += 1;
    console.error(`[${theme}] ${url}: ${message}`);
  };
  const capture = async (page, name) => {
    const path = join(shotsDir, name);
    await page.screenshot({ path, animations: 'disabled' });
    console.log(relative(process.cwd(), path));
    count += 1;
  };
  try {
    browser = await chromium.launch();
    const origin = `http://127.0.0.1:${server.address().port}`;
    const nowMs = Date.now();
    for (const { id } of THEMES) {
      await captureTheme(browser, origin, nowMs, id, reportError, capture);
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
  if (pageErrors) throw new Error(`Browser reported ${pageErrors} errors`);
  console.log(`SHOTS OK ${count}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
