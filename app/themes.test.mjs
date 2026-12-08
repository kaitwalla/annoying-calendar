import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { THEMES, applyTheme, themeById } from './themes.mjs';

const variables = [
  '--black', '--white', '--grey-sunken', '--grey-border',
  '--content-secondary', '--content-tertiary', '--danger', '--focus',
];
const backgrounds = ['--white', '--grey-sunken'];

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((pair) => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function assertContrast(id, foreground, background, minimum) {
  const [low, high] = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
  const ratio = (high + 0.05) / (low + 0.05);
  assert.ok(ratio >= minimum, `${id}: ${foreground} vs ${background} is ${ratio.toFixed(2)}:1, expected at least ${minimum}:1`);
}

test('every theme defines all required vars as #rrggbb', () => {
  for (const { id, vars } of THEMES) {
    assert.deepEqual(Object.keys(vars).sort(), [...variables].sort(), id);
    for (const value of Object.values(vars)) assert.match(value, /^#[0-9a-f]{6}$/i, id);
  }
});

test('every theme variable is declared in the CSS root', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const root = css.match(/^:root\s*\{([^}]*)\}/m);
  assert.ok(root, 'styles.css must define a :root block');
  const declarations = new Set([...root[1].matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
  for (const { id, vars } of THEMES) {
    for (const name of Object.keys(vars)) assert.ok(declarations.has(name), `${id}: ${name} is missing from :root`);
  }
});

test('ids and order', () => {
  assert.deepEqual(THEMES.map(({ id }) => id), [
    'default', 'dark', 'vaporwave', 'retro', 'terminal', 'solarized-light', 'nord', 'dracula',
  ]);
});

test('foreground contrast', () => {
  for (const { id, vars } of THEMES) {
    for (const background of backgrounds) assertContrast(id, vars['--black'], vars[background], 7);
  }
});

test('secondary text contrast', () => {
  for (const { id, vars } of THEMES) {
    for (const foreground of ['--content-secondary', '--content-tertiary']) {
      for (const background of backgrounds) assertContrast(id, vars[foreground], vars[background], 4.5);
    }
  }
});

test('danger contrast', () => {
  for (const { id, vars } of THEMES) {
    for (const background of backgrounds) assertContrast(id, vars['--danger'], vars[background], 4.5);
  }
});

test('focus contrast', () => {
  for (const { id, vars } of THEMES) {
    for (const background of backgrounds) assertContrast(id, vars['--focus'], vars[background], 3);
  }
});

test('hardcoded red stays visible', () => {
  for (const { id, vars } of THEMES) {
    for (const background of backgrounds) assertContrast(id, '#FF0000', vars[background], 3);
  }
});

test('applyTheme sets vars, scheme, dataset, font', () => {
  const vars = {};
  const root = {
    style: { setProperty: (name, value) => { vars[name] = value; }, colorScheme: '', fontFamily: '' },
    dataset: {},
  };
  applyTheme('terminal', root);
  assert.deepEqual(vars, { ...themeById('terminal').vars, ...themeById('terminal').tokens });
  assert.equal(root.style.colorScheme, 'dark');
  assert.equal(root.dataset.theme, 'terminal');
  assert.match(root.style.fontFamily, /monospace/);

  applyTheme('default', root);
  assert.deepEqual(vars, { ...themeById('default').vars, ...themeById('default').tokens });
  assert.equal(root.style.colorScheme, 'light');
  assert.equal(root.dataset.theme, 'default');
  assert.equal(root.style.fontFamily, '');
});

test('themeById falls back to default', () => {
  assert.equal(themeById('unknown'), THEMES[0]);
});

const tokenKeys = [
  '--cal-font-display', '--cal-font-body', '--cal-font-mono',
  '--cal-radius', '--cal-radius-pill',
  '--cal-border-1', '--cal-border-2', '--cal-border-3', '--cal-border-4',
  '--cal-case', '--cal-tracking',
  '--cal-shadow-dialog', '--cal-glow-live', '--cal-glow-focus',
];

test('every theme defines the same token keys', () => {
  const keys = Object.keys(themeById('default').tokens ?? {}).sort();
  for (const key of tokenKeys) assert.ok(keys.includes(key), key);
  for (const { id, tokens } of THEMES) assert.deepEqual(Object.keys(tokens).sort(), keys, id);
});

test('default tokens equal current literals', () => {
  const calendar = readFileSync(new URL('../public/Calendar.jsx', import.meta.url), 'utf8');
  const normalize = (value) => value.replace(/['"]/g, '').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',').trim();
  const fallbacks = [...calendar.matchAll(/var\((--cal-[\w-]+),\s*([^)]+)\)/g)];
  for (const [, name, literal] of fallbacks) {
    assert.equal(normalize(literal), normalize(themeById('default').tokens[name]), name);
  }
  for (const key of tokenKeys.filter((key) => key !== '--cal-glow-focus')) {
    assert.ok(fallbacks.some(([, name]) => name === key), key);
  }
});

test('applyTheme clears nothing stale', () => {
  const properties = {};
  const root = { style: { setProperty: (name, value) => { properties[name] = value; } }, dataset: {} };
  applyTheme('terminal', root);
  applyTheme('default', root);
  assert.deepEqual(
    Object.fromEntries(Object.entries(properties).filter(([name]) => name.startsWith('--cal-'))),
    themeById('default').tokens,
  );
});

test('palette contrast and distinctness', () => {
  for (const { id, vars, palette } of THEMES) {
    assert.equal(palette?.length, 8, id);
    assert.equal(new Set(palette.map((color) => color.toLowerCase())).size, 8, id);
    for (const color of palette) {
      assert.match(color, /^#[0-9a-f]{6}$/i, id);
      assert.notEqual(color.toLowerCase(), vars['--danger'].toLowerCase(), id);
      for (const background of backgrounds) assertContrast(id, color, vars[background], 3);
    }
  }
});

test('fonts referenced exist', () => {
  const cssUrl = new URL('./fonts.css', import.meta.url);
  const css = readFileSync(cssUrl, 'utf8');
  const families = new Set();
  const fontsDir = new URL('./fonts/', cssUrl);
  for (const [face] of css.matchAll(/@font-face\s*\{[^}]+\}/g)) {
    const family = face.match(/font-family:\s*([^;]+)/)[1].replace(/['"]/g, '').trim();
    families.add(family);
    assert.match(face, /font-display:\s*swap;/, family);
    const urls = [...face.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)];
    assert.ok(urls.length, family);
    for (const [, path] of urls) {
      const font = new URL(path, cssUrl);
      assert.ok(font.href.startsWith(fontsDir.href), path);
      assert.equal(readFileSync(font).toString('ascii', 0, 4), 'wOF2', path);
      assert.match(readFileSync(new URL('./OFL.txt', font), 'utf8'), /SIL OPEN FONT LICENSE/i, family);
    }
  }
  const generic = new Set(['sans-serif', 'serif', 'monospace', 'system-ui']);
  for (const { id, tokens } of THEMES) {
    for (const key of tokenKeys.filter((key) => key.startsWith('--cal-font-'))) {
      for (const family of tokens[key].split(',').map((part) => part.replace(/['"]/g, '').trim())) {
        assert.ok(generic.has(family) || families.has(family), `${id}: ${family}`);
      }
    }
  }
});

test('CSP allows fonts and data images', () => {
  for (const file of ['index.html', 'popover.html']) {
    const html = readFileSync(new URL(file, import.meta.url), 'utf8');
    const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
    assert.match(csp, /(?:^|;\s*)font-src 'self'(?:;|$)/, file);
    assert.match(csp, /(?:^|;\s*)img-src 'self' data:(?:;|$)/, file);
  }
});
