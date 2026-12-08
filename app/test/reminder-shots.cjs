const { once } = require('node:events');
const { mkdir, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const appDir = resolve(__dirname, '../dist/app');
const shotsDir = resolve(__dirname, '../dist/shots');
const now = new Date('2026-12-07T09:59:00').getTime();
const meeting = {
  title: 'Design review',
  location: 'Studio 2',
  organizer: 'Sam Rivera',
  meetingLink: 'https://meet.google.com/abc-defg-hij',
  joinLabel: 'JOIN MEET',
  lead: 1,
};
const variants = [
  ['reminder-soon', now, { ...meeting, startMs: now + 60_000, endMs: now + 31 * 60_000 }],
  ['reminder-now', now + 60_000, { ...meeting, startMs: now + 60_000, endMs: now + 31 * 60_000, lead: 0 }],
];

(async () => {
  const server = createServer(async (request, response) => {
    try {
      const file = resolve(appDir, `.${new URL(request.url, 'http://127.0.0.1').pathname}`);
      const type = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' }[extname(file)];
      if (!file.startsWith(appDir + sep) || !type) return response.writeHead(404).end();
      response.writeHead(200, { 'Content-Type': type }).end(await readFile(file));
    } catch {
      response.writeHead(500).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await mkdir(shotsDir, { recursive: true });
  const { THEMES } = await import('../themes.mjs');
  const shots = THEMES.flatMap((theme) => variants.map(([name, at, data]) => [
    `${theme.id}-${name}`, at,
    { ...data, theme: { id: theme.id, colorScheme: theme.colorScheme, vars: { ...theme.vars, ...theme.tokens } } },
  ]));
  const browser = await chromium.launch();
  try {
    for (const [name, at, data] of shots) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
      await page.clock.setFixedTime(at);
      await page.addInitScript((payload) => {
        window.reminderBridge = { onData: (callback) => setTimeout(() => callback(payload)), action: () => {} };
      }, data);
      await page.goto(`http://127.0.0.1:${server.address().port}/reminder.html`);
      await page.waitForFunction(() => document.getElementById('title').textContent);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: resolve(shotsDir, `${name}.png`) });
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`SHOTS OK ${shots.length}`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
