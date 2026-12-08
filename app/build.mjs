import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';

const project = fileURLToPath(new URL('.', import.meta.url));
const output = new URL('dist/app/', import.meta.url);
await mkdir(output, { recursive: true });

async function buildEventKitHelper() {
  if (process.platform !== 'darwin') {
    console.warn('Skipping the EventKit helper build because it requires macOS');
    return;
  }

  const run = promisify(execFile);
  const architectures = ['x86_64', 'arm64'];
  const binary = 'dist/app/eventkit-helper';
  const slices = architectures.map((arch) => `${binary}-${arch}`);
  try {
    for (const [index, arch] of architectures.entries()) {
      await run('swiftc', [
        '-O', '-target', `${arch}-apple-macos14`,
        '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist',
        '-Xlinker', 'native/Info.plist', 'native/eventkit-helper.swift', '-o', slices[index],
      ], { cwd: project });
    }
    await run('lipo', ['-create', ...slices, '-output', binary], { cwd: project });
  } finally {
    await Promise.all(architectures.map((arch) =>
      rm(new URL(`eventkit-helper-${arch}`, output), { force: true })));
  }
}

await Promise.all([
  buildEventKitHelper(),
  build({
    absWorkingDir: project, entryPoints: ['renderer.jsx', 'popover.jsx'], bundle: true,
    outdir: fileURLToPath(output),
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
  build({
    absWorkingDir: project, entryPoints: ['main.mjs'], bundle: true,
    outfile: fileURLToPath(new URL('main.cjs', output)),
    platform: 'node', external: ['electron'],
  }),
  ...['index.html', 'popover.html', 'styles.css', 'fonts.css', 'themes.css', 'preload.cjs'].map((name) =>
    copyFile(new URL(name, import.meta.url), new URL(name, output))),
  cp(new URL('fonts/', import.meta.url), new URL('fonts/', output), { recursive: true }),
  ...['reminder-preload.cjs', 'trayTemplate.png', 'trayTemplate@2x.png'].map((name) =>
    copyFile(new URL(`../electron/${name}`, import.meta.url), new URL(name, output))),
  (async () => {
    const html = await readFile(new URL('../public/reminder.html', import.meta.url), 'utf8');
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    const hash = createHash('sha256').update(script).digest('base64');
    const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; font-src 'self'">\n<link rel="stylesheet" href="fonts.css">`;
    await writeFile(new URL('reminder.html', output), html.replace(/<link rel="stylesheet"[^>]+>/, csp));
  })(),
]);
