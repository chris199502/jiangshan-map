'use strict';
// Checks the fork's updates timeline (js/atlas_updates.js) and that the newest upstream merge has an entry.
//   node scripts/validate_update_notes.cjs           # run the checks
//   node scripts/validate_update_notes.cjs --draft   # list upstream commits the next entry should summarise
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

class Element {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.children = [];
    this.textContent = '';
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
  getAttribute(key) { return this.attributes[key]; }
  hasAttribute(key) { return key in this.attributes; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  focus() { Element.focused = this; }
  set innerHTML(_) { this.children = []; }
}

function fixture({ storage, search = '', navUrl, embed = false, locale = 'zh' } = {}) {
  const byId = new Map();
  const index = (node) => {
    if (node.id) byId.set(node.id, node);
    node.children.forEach(index);
  };
  const body = new Element('body');
  const documentElement = new Element('html');
  if (embed) documentElement.classList.add('is-embed');
  const sandbox = {
    window: {
      addEventListener() {}, isSecureContext: true, location: { search }, localStorage: storage,
      performance: { getEntriesByType: (type) => (type === 'navigation' && navUrl !== undefined ? [{ name: navUrl }] : []) },
    },
    navigator: {},
    document: {
      body: Object.assign(body, { appendChild(child) { Element.prototype.appendChild.call(body, child); index(child); return child; } }),
      documentElement,
      get activeElement() { return Element.focused || body; },
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
    },
  };
  vm.createContext(sandbox);
  for (const rel of ['js/app.js', 'js/atlas_updates.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
  }
  const Ctrl = sandbox.window.HistoricalAtlasController;
  const ctrl = Object.create(Ctrl.prototype);
  Object.assign(ctrl, {
    locale,
    _id: (id) => byId.get(id) || null,
    _zh: (text) => text,
    _closeLocalePopover: () => false,
    _closeMorePopover: () => false,
  });
  Element.focused = null;
  const opener = new Element('button');
  opener.id = 'act-updates';
  index(opener);
  const modal = () => byId.get('updates-modal');
  const visible = () => Boolean(modal()) && !modal().classList.contains('is-hidden');
  const entries = () => byId.get('upd-timeline').children;
  return { Ctrl, ctrl, visible, entries, modal, opener };
}

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

// Newest first-parent merge on HEAD titled "Merge upstream ...", or null when history is unavailable.
function newestUpstreamMerge() {
  try {
    if (git('rev-parse', '--is-shallow-repository') === 'true') return null;
    const line = git('log', '--first-parent', '--merges', '--format=%H %P%x09%s', 'HEAD')
      .split('\n')
      .find((l) => l.split('\t')[1] && l.split('\t')[1].startsWith('Merge upstream'));
    if (!line) return null;
    const [shas, subject] = line.split('\t');
    const [sha, , upstream] = shas.split(' ');
    return { sha, upstream, subject };
  } catch (_) {
    return null;
  }
}

const NOTES = fixture({ storage: memoryStorage() }).Ctrl.updateNotes;
const LATEST = NOTES[0].id;
const SEEN_KEY = 'jiangshan.updates.seen';

if (process.argv.includes('--draft')) {
  const merge = newestUpstreamMerge();
  if (!merge) {
    console.log('Skip: full git history is not available, so the upstream range cannot be listed.');
    process.exit(0);
  }
  const covered = merge.upstream.startsWith(NOTES[0].commit);
  const base = covered ? NOTES[1] && NOTES[1].commit : NOTES[0].commit;
  console.log(`Newest upstream merge: ${merge.sha.slice(0, 7)} ${merge.subject}`);
  console.log(`Upstream commit merged: ${merge.upstream.slice(0, 7)} (${covered ? `already covered by entry ${NOTES[0].id}` : 'needs a new top entry'})`);
  console.log(`Upstream commits ${base || '(root)'}..${merge.upstream.slice(0, 7)}:`);
  console.log(git('log', '--no-merges', '--format=%h %s', base ? `${base}..${merge.upstream}` : merge.upstream));
  process.exit(0);
}

// Data shape: newest first, unique dates, bilingual items.
{
  const ids = Array.from(NOTES, (n) => n.id);
  assert.ok(NOTES.length > 0, 'UPDATE_NOTES has at least one entry');
  assert.equal(new Set(ids).size, ids.length, 'Entry ids are unique');
  assert.deepEqual([...ids].sort().reverse(), ids, 'Entries are ordered newest first');
  for (const note of NOTES) {
    assert.match(note.id, /^\d{4}-\d{2}-\d{2}$/, `${note.id}: id is the merge date YYYY-MM-DD`);
    assert.match(note.commit, /^[0-9a-f]{7,40}$/, `${note.id}: commit is a short upstream sha`);
    assert.ok(note.upstream === null || /^v\d+\.\d+\.\d+$/.test(note.upstream), `${note.id}: upstream is a version or null`);
    assert.ok(note.items.length > 0, `${note.id}: has items`);
    for (const item of note.items) {
      assert.ok(typeof item.zh === 'string' && item.zh.trim(), `${note.id}: every item has zh text`);
      assert.ok(typeof item.en === 'string' && item.en.trim(), `${note.id}: every item has en text`);
    }
  }
}

// First visit shows the modal once and marks the latest entry seen.
const storage = memoryStorage();
{
  const f = fixture({ storage });
  assert.equal(f.ctrl.maybeShowUpdateNotes(), true, 'An unseen update opens the modal');
  assert.ok(f.visible(), 'The modal is visible');
  assert.equal(storage.data.get(SEEN_KEY), LATEST, 'Showing marks the latest entry seen');
  assert.equal(f.entries().length, NOTES.length, 'Every entry is rendered on the timeline');
  assert.equal(f.entries()[0].children[1].children[0].textContent, NOTES[0].items[0].zh, 'Chinese locale shows zh text');
  assert.equal(f.ctrl._dismissTopOverlay(), true, 'Escape closes the modal first');
  assert.ok(!f.visible(), 'The modal is hidden after closing');
}
{
  const f = fixture({ storage });
  assert.equal(f.ctrl.maybeShowUpdateNotes(), false, 'A seen update does not reopen');
  assert.ok(!f.visible(), 'No modal on the second visit');
  assert.equal(f.ctrl.openUpdateNotes(), true, 'The entry button still opens it manually');
  assert.ok(f.visible());
}
{
  const f = fixture({ storage });
  f.Ctrl.updateNotes.unshift({ id: '9999-12-31', upstream: 'v9.9.9', commit: 'abcdef0', items: [{ zh: '新', en: 'New' }] });
  try {
    assert.equal(f.ctrl.maybeShowUpdateNotes(), true, 'A newer entry shows again');
    assert.equal(storage.data.get(SEEN_KEY), '9999-12-31');
  } finally {
    f.Ctrl.updateNotes.shift();
  }
}
{
  const f = fixture({ storage: memoryStorage(), locale: 'en' });
  f.ctrl.openUpdateNotes();
  assert.equal(f.entries()[0].children[1].children[0].textContent, NOTES[0].items[0].en, 'English locale shows en text');
}

// Focus moves into the dialog, Tab stays inside it, and closing returns focus to the opener
// (or to the updates button when the page itself opened the dialog).
{
  const f = fixture({ storage: memoryStorage() });
  const close = () => f.ctrl._id('act-updates-close');
  const tab = (shiftKey = false) => {
    const e = { key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } };
    f.modal().listeners.keydown.forEach((fn) => fn(e));
    assert.ok(e.prevented, 'Tab is handled by the dialog');
  };
  const trigger = new Element('button');
  trigger.focus();
  f.ctrl.openUpdateNotes();
  const active = () => Element.focused;
  assert.equal(active(), close(), 'Opening focuses the close button');
  const ring = ['lnk-updates-upstream', 'lnk-updates-contact', 'act-updates-close', 'lnk-updates-upstream'];
  for (const id of ring) {
    tab();
    assert.equal(active(), f.ctrl._id(id), `Tab moves to ${id} inside the dialog`);
  }
  tab(true);
  assert.equal(active(), close(), 'Shift+Tab wraps back to the close button');
  tab(true);
  assert.equal(active(), f.ctrl._id('lnk-updates-contact'), 'Shift+Tab from the first stop wraps to the last');
  f.ctrl._closeUpdateNotes();
  assert.equal(active(), trigger, 'Closing restores focus to the element that opened the dialog');

  Element.focused = null;
  f.ctrl.openUpdateNotes();
  f.ctrl._closeUpdateNotes();
  assert.equal(active(), f.opener, 'Without an opener, closing focuses the updates button');
}

// The footer credits the upstream author and gives the fork maintainer's contact.
{
  const f = fixture({ storage: memoryStorage() });
  f.ctrl.openUpdateNotes();
  const upstream = f.ctrl._id('lnk-updates-upstream');
  const contact = f.ctrl._id('lnk-updates-contact');
  assert.equal(upstream.href, 'https://github.com/DeanChensj/jiangshan-map', 'Footer links the upstream project');
  assert.equal(contact.href, 'mailto:john3dawn@gmail.com', 'Footer gives the maintainer email');
  assert.ok(contact.textContent.includes('John') && contact.textContent.includes('john3dawn@gmail.com'));
}

// Embeds and shared deep links skip without marking seen.
const sharedLinks = ['?quiz=locate', '?polity=nanming', '?center=116.4,39.9&zoom=4', '?zoom=3', '?hover=kaifeng'];
for (const opts of [
  { embed: true },
  { search: '?year=1082' },
  { navUrl: 'https://example.test/?event=taiping', search: '?event=taiping' },
  ...sharedLinks.map((search) => ({ navUrl: `https://example.test/${search}`, search })),
]) {
  const s = memoryStorage();
  const f = fixture({ storage: s, ...opts });
  assert.equal(f.ctrl.maybeShowUpdateNotes(), false, `Auto-show skips ${JSON.stringify(opts)}`);
  assert.ok(!f.visible());
  assert.equal(s.data.has(SEEN_KEY), false, `Skipping ${JSON.stringify(opts)} does not mark seen`);
}

// Language and terrain params are not deep links, and the app's later ?year= rewrites of the
// address bar do not count: only the URL the page was opened with does.
for (const opts of [{ navUrl: 'https://example.test/?lang=en', search: '?lang=en' }, { navUrl: 'https://example.test/', search: '?year=900' }]) {
  const f = fixture({ storage: memoryStorage(), ...opts });
  assert.equal(f.ctrl.maybeShowUpdateNotes(), true, `Auto-show runs for ${JSON.stringify(opts)}`);
  assert.ok(f.visible());
}

// Broken storage never throws and the modal still opens.
{
  const boom = () => { throw new Error('denied'); };
  const f = fixture({ storage: { getItem: boom, setItem: boom } });
  assert.doesNotThrow(() => f.ctrl.maybeShowUpdateNotes());
  assert.ok(f.visible(), 'Unreadable storage still shows the update');
  const g = fixture({ storage: undefined });
  assert.doesNotThrow(() => g.ctrl.maybeShowUpdateNotes(), 'Missing localStorage does not throw');
}

// The newest upstream merge must have a top entry.
{
  const merge = newestUpstreamMerge();
  if (!merge) {
    console.log('Skip: full git history is not available; upstream merge coverage not checked.');
  } else {
    assert.ok(
      merge.upstream.startsWith(NOTES[0].commit),
      `Newest upstream merge ${merge.sha.slice(0, 7)} brought in ${merge.upstream.slice(0, 7)}, but UPDATE_NOTES[0].commit is ${NOTES[0].commit}. ` +
        'Add a new top entry to js/atlas_updates.js (node scripts/validate_update_notes.cjs --draft lists the commits).'
    );
    console.log(`Upstream merge ${merge.sha.slice(0, 7)} is covered by entry ${NOTES[0].id}.`);
  }
}

console.log(`Update notes checks passed (${NOTES.length} entries, latest ${LATEST}).`);
