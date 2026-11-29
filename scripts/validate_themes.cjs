'use strict';
// Checks the fork's switchable UI themes: the index.html pre-paint script, the picker in js/app.js,
// and that css/fork_theme.css keeps every theme rule inside its html[data-theme] scope.
//   node scripts/validate_themes.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const STORAGE_KEY = 'jiangshan.theme';

class Element {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.children = [];
    this.textContent = '';
    this.dataset = {};
    this.listeners = {};
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    };
  }
  set className(value) { String(value).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  click() {
    let stopped = false;
    const event = { stopPropagation: () => { stopped = true; }, preventDefault() {} };
    (this.listeners.click || []).forEach((fn) => fn(event));
    return { stopped };
  }
}

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

const throwingStorage = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
};

function all(node, cls, out = []) {
  if (node.classList.contains(cls)) out.push(node);
  node.children.forEach((child) => all(child, cls, out));
  return out;
}

// --- index.html head script -------------------------------------------------
const indexHtml = read('index.html');
const headScript = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1])
  .find((src) => src.includes(STORAGE_KEY));
assert.ok(headScript, `index.html must set html[data-theme] from localStorage '${STORAGE_KEY}' in an inline script`);
const headIdx = indexHtml.indexOf(headScript);
assert.ok(headIdx < indexHtml.indexOf('css/style.css'), 'The theme script must run before the stylesheets load');
const cssLink = indexHtml.match(/<link rel="stylesheet" href="css\/style\.css\?v=[^"]+" \/>\s*<link rel="stylesheet" href="css\/fork_theme\.css\?v=[^"]+" \/>/);
assert.ok(cssLink, 'css/fork_theme.css must be linked right after css/style.css');

function runHeadScript(storage) {
  const documentElement = new Element('html');
  const sandbox = { document: { documentElement }, localStorage: storage };
  vm.createContext(sandbox);
  vm.runInContext(headScript, sandbox);
  return documentElement.dataset.theme;
}

// --- js/app.js --------------------------------------------------------------
function loadApp(storage, extra = {}) {
  const documentElement = new Element('html');
  const sandbox = {
    window: { addEventListener() {}, ...extra },
    localStorage: storage,
    document: {
      documentElement,
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(read('js/app.js'), sandbox);
  const Controller = sandbox.window.HistoricalAtlasController;
  const ctrl = Object.create(Controller.prototype);
  ctrl.locale = 'zh';
  return { ctrl, documentElement, themes: Controller._forkThemes };
}

// Copy out of the vm realm so deepEqual compares plain host arrays.
const themes = JSON.parse(JSON.stringify(loadApp(memoryStorage()).themes || null));
assert.ok(Array.isArray(themes) && themes.length >= 2, 'FORK_THEMES lists the available themes');
const keys = themes.map((t) => t.key);
const DEFAULT = keys[0];
assert.equal(DEFAULT, 'ink', '宣纸水墨 is the default theme');
assert.equal(new Set(keys).size, keys.length, 'Theme keys are unique');
for (const t of themes) {
  assert.match(t.key, /^[a-z][a-z0-9-]*$/, `Theme key ${t.key} is a plain CSS-safe word`);
  assert.ok(t.zh && t.en, `Theme ${t.key} has zh and en names`);
}

// Pre-paint script and boot agree on the default and on stored choices.
assert.equal(runHeadScript(memoryStorage()), DEFAULT, 'Head script defaults to FORK_THEMES[0]');
assert.equal(runHeadScript(memoryStorage({ [STORAGE_KEY]: keys[1] })), keys[1], 'Head script applies a stored theme');
assert.equal(runHeadScript(throwingStorage), DEFAULT, 'Head script survives blocked storage');

for (const [label, storage, expected] of [
  ['empty storage', memoryStorage(), DEFAULT],
  ['a stored valid key', memoryStorage({ [STORAGE_KEY]: keys[2] || keys[1] }), keys[2] || keys[1]],
  ['an unknown stored key', memoryStorage({ [STORAGE_KEY]: 'neon' }), DEFAULT],
  ['blocked storage', throwingStorage, DEFAULT],
]) {
  const { ctrl, documentElement } = loadApp(storage);
  ctrl._initTheme();
  assert.equal(documentElement.dataset.theme, expected, `Boot with ${label} applies ${expected}`);
  assert.equal(ctrl.theme, expected);
}

// Picker: rendered from the registry, applies and persists a choice, keeps the menu open.
{
  const storage = memoryStorage();
  const { ctrl, documentElement } = loadApp(storage);
  ctrl._initTheme();
  const popover = new Element('div');
  ctrl._renderThemePicker(popover);
  const items = all(popover, 'theme-pop-item');
  assert.equal(items.length, themes.length, 'One picker item per theme');
  const names = items.map((item) => all(item, 'locale-pop-name')[0].textContent);
  assert.deepEqual(names, themes.map((t) => t.zh), 'Picker shows Chinese theme names');
  const checked = () => items.map((item) => item.attributes['aria-checked']);
  assert.deepEqual(checked(), keys.map((k) => String(k === DEFAULT)), 'The default theme starts checked');
  for (const item of items) assert.equal(item.attributes.role, 'menuitemradio');

  const target = items.length - 1;
  const { stopped } = items[target].click();
  assert.ok(stopped, 'Choosing a theme does not bubble to the handler that closes the more menu');
  assert.equal(documentElement.dataset.theme, keys[target], 'Choosing a theme updates html[data-theme]');
  assert.equal(storage.data[STORAGE_KEY], keys[target], 'Choosing a theme persists it');
  assert.deepEqual(checked(), keys.map((_, i) => String(i === target)), 'Only the chosen theme is checked');
  assert.ok(items[target].classList.contains('is-selected') && !items[0].classList.contains('is-selected'));

  ctrl.locale = 'en';
  ctrl._syncThemePicker();
  assert.deepEqual(items.map((item) => all(item, 'locale-pop-name')[0].textContent), themes.map((t) => t.en));
  assert.equal(all(popover, 'more-pop-heading')[0].textContent, 'Theme');
}
{
  const sandboxWindow = {};
  const hant = { window: sandboxWindow };
  vm.createContext(hant);
  vm.runInContext(read('js/zh_hant.js'), hant);
  const { ctrl } = loadApp(memoryStorage(), { ZH_HANT_CONV: sandboxWindow.ZH_HANT_CONV });
  ctrl.locale = 'zh-tw';
  ctrl._initTheme();
  const popover = new Element('div');
  ctrl._renderThemePicker(popover);
  assert.equal(all(popover, 'more-pop-heading')[0].textContent, '界面風格', 'zh-tw labels are converted');
  const qinglv = all(popover, 'locale-pop-name').map((n) => n.textContent);
  assert.ok(qinglv.includes('青綠山水'), 'zh-tw theme names are converted');
}
{
  const { ctrl, documentElement } = loadApp(throwingStorage);
  ctrl._initTheme();
  const popover = new Element('div');
  ctrl._renderThemePicker(popover);
  assert.doesNotThrow(() => all(popover, 'theme-pop-item')[1].click(), 'Blocked storage never breaks the picker');
  assert.equal(documentElement.dataset.theme, keys[1], 'The choice still applies for this page when storage is blocked');
}

// --- css/fork_theme.css -----------------------------------------------------
const css = read('css/fork_theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
const selectors = [];
(function walk(src) {
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('{', i);
    if (open < 0) break;
    const prelude = src.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (depth && j < src.length) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    const body = src.slice(open + 1, j - 1);
    if (prelude.startsWith('@media')) walk(body);
    else {
      assert.ok(!prelude.startsWith('@'), `Unexpected at-rule in css/fork_theme.css: ${prelude}`);
      selectors.push(...prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')));
    }
    i = j;
  }
})(css);

const PICKER_CHROME = /^\.(theme-pop-[a-z-]+|more-pop-heading)\b/;
const scopeRe = /^html\[data-theme="([a-z0-9-]+)"\](?=$|[ :.#[>~+])/;
const scoped = new Map(keys.map((k) => [k, 0]));
for (const sel of selectors) {
  const m = sel.match(scopeRe);
  if (m) {
    assert.ok(scoped.has(m[1]), `css/fork_theme.css styles unregistered theme "${m[1]}" (${sel}); add it to FORK_THEMES`);
    scoped.set(m[1], scoped.get(m[1]) + 1);
  } else {
    assert.match(sel, PICKER_CHROME, `css/fork_theme.css rule leaks outside a theme scope: ${sel}`);
  }
}
// A theme rule on a stateful control outranks upstream's state rule (.era-chip.is-active etc.), so it
// must name the state, either styling it or excluding it with :not(), or the state disappears.
const STATEFUL = { 'era-chip': 'is-active', 'round-btn': 'is-playing', 'play-speed-btn': 'is-custom-speed' };
for (const sel of selectors) {
  for (const [cls, state] of Object.entries(STATEFUL)) {
    const last = sel.split(/[ >~+]/).pop();
    if (new RegExp(`\\.${cls}(?![\\w-])`).test(last)) {
      assert.ok(last.includes(`.${state}`), `${sel} hides .${cls}.${state}; add :not(.${state}) or style the state`);
    }
  }
}
for (const key of keys) {
  assert.ok(selectors.includes(`html[data-theme="${key}"]`), `css/fork_theme.css needs an html[data-theme="${key}"] token block`);
  assert.ok(scoped.get(key) > 10, `css/fork_theme.css has too few rules for theme ${key}`);
  assert.ok(selectors.includes(`.theme-pop-swatch[data-swatch="${key}"]`), `css/fork_theme.css needs a picker swatch for ${key}`);
}

console.log(`✓ Fork themes OK: ${keys.join(', ')} (default ${DEFAULT}); ${selectors.length} selectors all scoped`);
