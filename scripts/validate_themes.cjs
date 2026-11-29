'use strict';
// Checks the fork's display preferences (theme, font, weight, size): the index.html pre-paint script, the
// picker in js/app.js, and that css/fork_theme.css keeps every rule inside one html[data-<pref>] scope.
//   node scripts/validate_themes.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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
  .find((src) => src.includes("'jiangshan.'"));
assert.ok(headScript, "index.html must set html[data-<pref>] from localStorage 'jiangshan.<pref>' in an inline script");
assert.ok(indexHtml.indexOf(headScript) < indexHtml.indexOf('css/style.css'), 'The preference script must run before the stylesheets load');
const cssLink = indexHtml.match(/<link rel="stylesheet" href="css\/style\.css\?v=[^"]+" \/>\s*<link rel="stylesheet" href="css\/fork_theme\.css\?v=[^"]+" \/>/);
assert.ok(cssLink, 'css/fork_theme.css must be linked right after css/style.css');

function runHeadScript(storage) {
  const documentElement = new Element('html');
  const sandbox = { document: { documentElement }, localStorage: storage };
  vm.createContext(sandbox);
  vm.runInContext(headScript, sandbox);
  return { ...documentElement.dataset };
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
  return { ctrl, documentElement, prefs: Controller._forkPrefs };
}

// Copy out of the vm realm so deepEqual compares plain host arrays.
const prefs = JSON.parse(JSON.stringify(loadApp(memoryStorage()).prefs || null));
assert.ok(Array.isArray(prefs), 'FORK_PREFS lists the display preferences');
assert.deepEqual(prefs.map((p) => p.key), ['theme', 'font', 'weight', 'size'], 'Theme, font, weight and size are offered');
const DEFAULTS = Object.fromEntries(prefs.map((p) => [p.key, p.def]));
const optionKeys = Object.fromEntries(prefs.map((p) => [p.key, p.options.map((o) => o.key)]));
for (const p of prefs) {
  const opts = optionKeys[p.key];
  assert.ok(p.zh && p.en, `Preference ${p.key} has zh and en headings`);
  assert.ok(opts.length >= 2, `Preference ${p.key} offers a choice`);
  assert.equal(new Set(opts).size, opts.length, `${p.key} option keys are unique`);
  assert.ok(opts.includes(p.def), `${p.key} default ${p.def} is one of its options`);
  for (const o of p.options) {
    assert.match(o.key, /^[a-z][a-z0-9-]*$/, `${p.key} option ${o.key} is a plain CSS-safe word`);
    assert.ok(o.zh && o.en, `${p.key} option ${o.key} has zh and en names`);
  }
}
assert.equal(DEFAULTS.theme, 'ink', '宣纸水墨 is the default theme');
const keys = optionKeys.theme;
const storageKey = (pref) => `jiangshan.${pref}`;

// Pre-paint script and boot agree on the defaults and on stored choices.
assert.deepEqual(runHeadScript(memoryStorage()), DEFAULTS, 'Head script defaults match FORK_PREFS');
const stored = Object.fromEntries(prefs.map((p) => [storageKey(p.key), optionKeys[p.key].find((k) => k !== p.def)]));
assert.deepEqual(
  runHeadScript(memoryStorage(stored)),
  Object.fromEntries(prefs.map((p) => [p.key, stored[storageKey(p.key)]])),
  'Head script applies stored choices'
);
assert.deepEqual(runHeadScript(throwingStorage), DEFAULTS, 'Head script survives blocked storage');

for (const [label, storage, expected] of [
  ['empty storage', memoryStorage(), DEFAULTS],
  ['stored valid keys', memoryStorage(stored), Object.fromEntries(prefs.map((p) => [p.key, stored[storageKey(p.key)]]))],
  ['unknown stored keys', memoryStorage(Object.fromEntries(prefs.map((p) => [storageKey(p.key), 'neon']))), DEFAULTS],
  ['blocked storage', throwingStorage, DEFAULTS],
]) {
  const { ctrl, documentElement } = loadApp(storage);
  ctrl._initPrefs();
  assert.deepEqual({ ...documentElement.dataset }, expected, `Boot with ${label} applies ${JSON.stringify(expected)}`);
  assert.deepEqual({ ...ctrl.prefs }, expected);
}

// Picker: rendered from the registry, applies and persists each choice, keeps the menu open.
{
  const storage = memoryStorage();
  const { ctrl, documentElement } = loadApp(storage);
  ctrl._initPrefs();
  const popover = new Element('div');
  ctrl._renderPrefsPicker(popover);
  const headings = all(popover, 'more-pop-heading').map((h) => h.textContent);
  assert.deepEqual(headings, prefs.map((p) => p.zh), 'One heading per preference, in Chinese');
  for (const p of prefs) {
    const group = all(popover, `pref-pop-${p.key}`)[0];
    assert.ok(group, `Picker renders a ${p.key} group`);
    const items = [...all(group, 'pref-pop-item'), ...all(group, 'pref-pop-seg')];
    assert.equal(items.length, p.options.length, `One ${p.key} item per option`);
    assert.deepEqual(items.map((item) => all(item, 'locale-pop-name')[0].textContent), p.options.map((o) => o.zh));
    for (const item of items) assert.equal(item.attributes.role, 'menuitemradio');
    const checked = () => items.map((item) => item.attributes['aria-checked']);
    assert.deepEqual(checked(), optionKeys[p.key].map((k) => String(k === p.def)), `${p.key} default starts checked`);

    const target = optionKeys[p.key].findIndex((k) => k !== p.def);
    const { stopped } = items[target].click();
    assert.ok(stopped, `Choosing a ${p.key} does not bubble to the handler that closes the more menu`);
    assert.equal(documentElement.dataset[p.key], optionKeys[p.key][target], `Choosing a ${p.key} updates html[data-${p.key}]`);
    assert.equal(storage.data[storageKey(p.key)], optionKeys[p.key][target], `Choosing a ${p.key} persists it`);
    assert.deepEqual(checked(), optionKeys[p.key].map((_, i) => String(i === target)), `Only the chosen ${p.key} is checked`);
    assert.ok(items[target].classList.contains('is-selected'));
  }
  assert.equal(all(popover, 'theme-pop-swatch').length, keys.length, 'Each theme shows a swatch');
  assert.equal(documentElement.dataset.theme, stored[storageKey('theme')], 'Other preferences leave the theme alone');

  ctrl.locale = 'en';
  ctrl._syncPrefsPicker();
  assert.deepEqual(all(popover, 'more-pop-heading').map((h) => h.textContent), prefs.map((p) => p.en));
  assert.deepEqual(all(popover, 'locale-pop-name').map((n) => n.textContent), prefs.flatMap((p) => p.options.map((o) => o.en)));
}
{
  const sandboxWindow = {};
  const hant = { window: sandboxWindow };
  vm.createContext(hant);
  vm.runInContext(read('js/zh_hant.js'), hant);
  const { ctrl } = loadApp(memoryStorage(), { ZH_HANT_CONV: sandboxWindow.ZH_HANT_CONV });
  ctrl.locale = 'zh-tw';
  ctrl._initPrefs();
  const popover = new Element('div');
  ctrl._renderPrefsPicker(popover);
  assert.equal(all(popover, 'more-pop-heading')[0].textContent, '界面風格', 'zh-tw labels are converted');
  const names = all(popover, 'locale-pop-name').map((n) => n.textContent);
  assert.ok(names.includes('青綠山水') && names.includes('黑體'), 'zh-tw option names are converted');
}
{
  const { ctrl, documentElement } = loadApp(throwingStorage);
  ctrl._initPrefs();
  const popover = new Element('div');
  ctrl._renderPrefsPicker(popover);
  assert.doesNotThrow(() => all(popover, 'pref-pop-seg')[1].click(), 'Blocked storage never breaks the picker');
  assert.equal(documentElement.dataset.font, optionKeys.font[1], 'The choice still applies for this page when storage is blocked');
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

const PICKER_CHROME = /^\.(theme-pop-[a-z-]+|pref-pop-[a-z-]+|more-pop-heading)\b/;
const scopeRe = /^html\[data-([a-z]+)="([a-z0-9-]+)"\](?=$|[ :.#[>~+])/;
const scoped = new Map(keys.map((k) => [k, 0]));
for (const sel of selectors) {
  const m = sel.match(scopeRe);
  if (m) {
    const [, pref, option] = m;
    assert.ok(optionKeys[pref], `css/fork_theme.css scopes to unknown preference data-${pref} (${sel}); add it to FORK_PREFS`);
    assert.ok(optionKeys[pref].includes(option), `css/fork_theme.css styles unregistered ${pref} "${option}" (${sel}); add it to FORK_PREFS`);
    if (pref !== 'theme') {
      assert.notEqual(option, DEFAULTS[pref], `css/fork_theme.css styles the default ${pref} "${option}"; the default needs no rules (${sel})`);
    }
    if (pref === 'theme') scoped.set(option, scoped.get(option) + 1);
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

// Every non-default typography option has rules, or choosing it would do nothing.
for (const p of prefs.filter((p) => p.key !== 'theme')) {
  for (const option of optionKeys[p.key].filter((k) => k !== p.def)) {
    assert.ok(selectors.some((sel) => sel.startsWith(`html[data-${p.key}="${option}"]`)), `css/fork_theme.css has no rules for ${p.key} "${option}"`);
  }
}

console.log(`✓ Fork display preferences OK: themes ${keys.join(', ')}; ${prefs.slice(1).map((p) => `${p.key} ${optionKeys[p.key].join('/')}`).join('; ')}; defaults ${Object.values(DEFAULTS).join('/')}; ${selectors.length} selectors all scoped`);
