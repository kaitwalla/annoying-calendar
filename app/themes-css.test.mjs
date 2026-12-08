import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { THEMES } from './themes.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const stylesheet = () => read('./themes.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('themes.css only targets known themes', () => {
  const ids = new Set(THEMES.map(({ id }) => id));
  const selectors = [...stylesheet().matchAll(/\[\s*data-theme\s*=\s*["']?([\w-]+)["']?\s*\]/g)];
  assert.ok(selectors.length, 'Expected theme selectors');
  for (const [, id] of selectors) assert.ok(ids.has(id), `Unknown theme: ${id}`);
});

test('motion respects reduced motion', () => {
  const reducedRules = [];
  const css = stylesheet().replace(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, rules) => {
    reducedRules.push(rules);
    return '';
  });
  const rulesIn = (text) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const disabled = new Set(reducedRules.flatMap((rules) => rulesIn(rules)
    .filter(([, , declarations]) => /(?:^|;)\s*animation(?:-name)?\s*:\s*none\s*(?:!important\s*)?(?:;|$)/.test(declarations))
    .flatMap(([, selectors]) => selectors.split(',').map((selector) => selector.trim()))));
  const animated = rulesIn(css).filter(([, , declarations]) =>
    /(?:^|;)\s*animation(?:-name)?\s*:\s*(?!\s*none\b)\s*\S/.test(declarations));
  assert.ok(animated.length, 'Expected Terminal cursor animation');
  for (const [, selectors] of animated) {
    for (const selector of selectors.split(',').map((part) => part.trim())) {
      assert.ok(disabled.has(selector), `Missing reduced-motion override for ${selector}`);
    }
  }
});

test('data SVGs are encoded', () => {
  const urls = [...stylesheet().matchAll(/url\(\s*("data:image\/svg\+xml[^"]*"|'data:image\/svg\+xml[^']*'|data:image\/svg\+xml[^)]*)\s*\)/gi)];
  assert.ok(urls.length, 'Expected a wavy SVG divider');
  for (const [, url] of urls) assert.doesNotMatch(url, /#/);
});

test('calendar accent stripes keep their own width and the web fallback', () => {
  const wideStripes = new Set(['default', 'dark', 'retro']);
  for (const { id, tokens } of THEMES) {
    assert.equal(tokens['--cal-stripe'], wideStripes.has(id) ? '4px' : '3px', id);
  }
  const calendar = read('../public/Calendar.jsx');
  const stripeWidths = [...calendar.matchAll(/borderLeft:\s*`(var\([^)]+\)) solid \$\{c\}`/g)]
    .map(([, width]) => width);
  assert.deepEqual(stripeWidths, ['var(--cal-stripe, 4px)', 'var(--cal-stripe, 4px)']);
});

function themeRules(id) {
  return [...stylesheet().matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => selector.includes(`[data-theme="${id}"]`));
}

function assertThemeRule(id, selector, declaration) {
  assert.ok(themeRules(id).some(([, selectors, declarations]) =>
    selectors.includes(selector) && declaration.test(declarations)), `${id}: expected ${declaration} for ${selector}`);
}

test('Default and Dark use hard shadows and a solid today cell', () => {
  for (const id of ['default', 'dark']) {
    assertThemeRule(id, '.cal-title', /letter-spacing:\s*-/);
    assertThemeRule(id, '.cal-dialog', /box-shadow:\s*\d+px \d+px 0 var\(--black\)/);
    assertThemeRule(id, '.cal-chip', /box-shadow:\s*\d+px \d+px 0 var\(--black\)/);
    assert.ok(themeRules(id).some(([, selector]) => selector.includes('.cal-chip') && selector.includes(':hover')));
    assertThemeRule(id, '.cal-cell--today', /background:\s*var\(--black\)/);
    assertThemeRule(id, '.popover header', /border-bottom:/);
  }
});

test('Solarized Light uses small caps, hairlines and a single dialog shadow', () => {
  assertThemeRule('solarized-light', '.cal-day-header', /font-variant-caps:\s*small-caps/);
  assertThemeRule('solarized-light', '.cal-day-header', /border-bottom:\s*1px solid/);
  assertThemeRule('solarized-light', '.cal-dialog', /box-shadow:\s*0 \d+px \d+px [^,;]+;/);
  assertThemeRule('solarized-light', '.popover header', /border-bottom:\s*1px solid/);
});

test('Nord frosts the panels and confines the aurora to the corners', () => {
  for (const selector of ['.cal-dialog', '.settings', '.popover']) {
    assertThemeRule('nord', selector, /backdrop-filter:\s*blur\(/);
    assertThemeRule('nord', selector, /border:\s*1px solid/);
  }
  for (const corner of ['top left', 'bottom right']) {
    assertThemeRule('nord', 'body', new RegExp(`radial-gradient\\([^;]+ at ${corner},`));
  }
  assertThemeRule('nord', '.cal-day-header', /color:\s*var\(--focus\)/);
});

test('Dracula keeps the display face on its titles and decorates headers and live focus', () => {
  const titles = /--cal-font-display:\s*'Pirata One'/;
  const titleRules = themeRules('dracula').filter(([, , declarations]) => titles.test(declarations));
  assert.deepEqual(titleRules.map(([, selector]) => selector.trim()), [
    '[data-theme="dracula"] :is(.cal-title, .cal-dialog h2)',
  ]);
  assertThemeRule('dracula', 'body', /radial-gradient\(/);
  assertThemeRule('dracula', '.cal-day-header::after', /content:\s*'❦'/);
  assertThemeRule('dracula', '.cal-row--live', /box-shadow:[^;]*var\(--cal-glow-live\)/);
  assertThemeRule('dracula', ':focus-visible', /box-shadow:[^;]*var\(--cal-glow-focus\)/);
  assertThemeRule('dracula', '.popover header', /border-bottom:/);
});

test('built assets present', () => {
  assert.equal(read('./dist/app/themes.css'), read('./themes.css'));
  for (const file of ['index.html', 'popover.html']) {
    assert.match(read(`./dist/app/${file}`), /<link\s+rel="stylesheet"\s+href="\.\/themes\.css"\s*\/?>/, file);
  }
});
