#!/usr/bin/env node
/**
 * Real-Browser Responsive UI Geometry & Non-Overlap Audit for Jiangshan Atlas (江山时序)
 * Zero external npm dependencies — uses headless Chrome/Chromium (--dump-dom) across
 * Desktop (1280×800), Tablet (768×1024), and Mobile (375×812) viewports to verify:
 *   1. Timeline edge handles (#timeline-start / #timeline-end) & crop masks align with #scrubber-track
 *   2. Year/Era bubble (#scrubber-Bubble) stays visible, within viewport, and aligned at zoomed edges
 *   3. Mobile 2-row timeline header has zero overlap between playback controls, era bubble, and stepper
 *   4. Floating HUD controls (#nav-bar, #map-search-box, #map-key, #canvas-br-dock, #scrubber-dock)
 *      stay within viewport bounds without mutual collisions.
 */
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TRANSPARENT_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function findChromeBinary() {
  const candidates = [process.env.CHROME_BIN || ''];
  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH || '',
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  ];
  for (const root of pwRoots) {
    if (!root || !fs.existsSync(root)) continue;
    for (const dir of fs.readdirSync(root).sort().reverse()) {
      for (const rel of [
        'chrome-headless-shell-mac-arm64/chrome-headless-shell',
        'chrome-headless-shell-mac-x64/chrome-headless-shell',
        'chrome-headless-shell-linux64/chrome-headless-shell',
        'chrome-linux/chrome',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
      ]) {
        candidates.push(path.join(root, dir, rel));
      }
    }
  }
  for (const name of ['chrome-headless-shell', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try {
      const whichOut = execFileSync('which', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (whichOut) candidates.push(whichOut);
    } catch (_) {}
  }
  candidates.push(
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  );
  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      try {
        fs.accessSync(c, fs.constants.X_OK);
        return c;
      } catch (_) {}
    }
  }
  return null;
}

const PROBE_SCRIPT = `
<script>
window.addEventListener('load', () => {
  const q = new URLSearchParams(window.location.search);
  const targetW = Number(q.get('audit_w')) || window.innerWidth;
  const targetH = Number(q.get('audit_h')) || window.innerHeight;
  if (window.innerWidth > targetW) {
    document.documentElement.style.width = targetW + 'px';
    document.body.style.width = targetW + 'px';
    window.dispatchEvent(new Event('resize'));
  }
  setTimeout(async () => {
    const ctrl = window.atlasApp;
    const rectOf = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      return {
        left: Number(r.left.toFixed(2)),
        top: Number(r.top.toFixed(2)),
        right: Number(r.right.toFixed(2)),
        bottom: Number(r.bottom.toFixed(2)),
        width: Number(r.width.toFixed(2)),
        height: Number(r.height.toFixed(2)),
        visibility: cs.visibility,
        display: cs.display,
        opacity: Number(cs.opacity),
      };
    };
    const snapshotState = () => ({
      vw: targetW,
      vh: targetH,
      year: ctrl ? ctrl.year : null,
      scrubberView: ctrl && ctrl._scrubberView ? { ...ctrl._scrubberView } : null,
      navBar: rectOf('#nav-bar'),
      searchBox: rectOf('#map-search-box'),
      gestureGuide: rectOf('#gesture-guide'),
      mapKey: rectOf('#map-key'),
      brDock: rectOf('#canvas-br-dock'),
      mapControls: rectOf('.map-view-controls'),
      locationButton: rectOf('#act-user-location'),
      resetButton: rectOf('#act-reset-camera'),
      cameraMoved: document.querySelector('#viewport-frame').classList.contains('is-camera-moved'),
      scrubberDock: rectOf('#scrubber-dock'),
      playbackGroup: rectOf('.playback-controls-group'),
      yearStepper: rectOf('.year-stepper'),
      track: rectOf('#scrubber-track'),
      viewport: rectOf('#scrubber-viewport'),
      edgeStart: rectOf('#timeline-start'),
      edgeEnd: rectOf('#timeline-end'),
      bubble: rectOf('#scrubber-Bubble'),
      yearsAgo: rectOf('#bubble-years-ago'),
      eraStrip: rectOf('#era-strip'),
      ruler: rectOf('#scrubber-ruler'),
      pageWidth: document.documentElement.scrollWidth,
      pageViewportWidth: window.innerWidth,
      yearsAgoText: document.querySelector('#bubble-years-ago').textContent,
      timelineEndText: document.querySelector('#timeline-end').getAttribute('aria-valuetext'),
      expectedEndText: ctrl.formatYear(ctrl._progressToYear(ctrl._scrubberView.end)),
      handle: rectOf('#scrubber-handle'),
      timelineStartText: document.querySelector('#timeline-start').getAttribute('aria-valuetext'),
      clippedRulerLabels: (() => {
        const vp = document.querySelector('#scrubber-viewport').getBoundingClientRect();
        return Array.from(document.querySelectorAll('#scrubber-ruler-ticks .ruler-label'))
          .filter((l) => window.getComputedStyle(l).visibility === 'visible')
          .map((l) => ({ text: l.textContent, r: l.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.right > vp.left && r.left < vp.right && (r.left < vp.left - 0.5 || r.right > vp.right + 0.5))
          .map(({ text }) => text);
      })(),
      locationButtonHit: (() => {
        const b = document.querySelector('#act-user-location').getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return Boolean(hit && hit.closest('#act-user-location'));
      })(),
      mapFrame: rectOf('#viewport-frame'),
      chronicle: rectOf('#chronicle-pane'),
      camera: { ...ctrl.camera },
      readingColors: (() => {
        const style = getComputedStyle(document.documentElement);
        return ['--bg-parchment', '--text-main', '--text-secondary', '--text-muted']
          .map(name => style.getPropertyValue(name).trim());
      })(),
      eventPoint: ctrl.activeMilestone && ctrl.activeMilestone.anchorCoord ? (() => {
        const coord = ctrl.activeMilestone.anchorCoord;
        const p = new DOMPoint(...ctrl.projector.toScreen(...coord)).matrixTransform(ctrl.svg.getScreenCTM());
        return { x: p.x, y: p.y };
      })() : null,
      anchorDistance: (() => {
        const matrix = ctrl.svg.getScreenCTM();
        const a = new DOMPoint(...ctrl.projector.toScreen(116.4, 39.9)).matrixTransform(matrix);
        const b = new DOMPoint(...ctrl.projector.toScreen(118.8, 32.1)).matrixTransform(matrix);
        return Math.hypot(a.x - b.x, a.y - b.y);
      })(),
    });

    const states = {};
    if (!ctrl) throw new Error('Atlas did not initialize');
    states.initial = snapshotState();
    if (targetW > 900) {
      document.querySelector('#inp-map-search').focus();
      await new Promise(resolve => setTimeout(resolve, 200));
      states.searchFocused = snapshotState();
      ctrl._closeQuickSearch();
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    if (ctrl && typeof ctrl._setScrubberView === 'function') {
      const p80 = ctrl._yearToProgress(80);
      const p1756 = ctrl._yearToProgress(1756);
      ctrl._setScrubberView(p80, p1756);
      ctrl.jumpToYear(1756);
      states.zoomedRightEdge = snapshotState();

      ctrl._setScrubberView(p80, p1756);
      ctrl.jumpToYear(80);
      states.zoomedLeftEdge = snapshotState();

      ctrl._setScrubberView(0, 1);
      ctrl.jumpToYear(692);
      states.longEra692 = snapshotState();
    }

    const frame = document.querySelector('#viewport-frame');
    frame.classList.remove('is-camera-moved');
    states.controlsAtRest = snapshotState();
    frame.classList.add('is-camera-moved');
    states.controlsMoved = snapshotState();
    frame.classList.remove('is-camera-moved');

    // A crop belongs to the phone ruler's current year window; jumping to another dynasty
    // must not carry it over, and a cropped ruler must not cut its edge labels.
    ctrl._setScrubberView(0, 1);
    ctrl.jumpToYear(-221);
    ctrl._setScrubberView(0.32, 1);
    ctrl.jumpToYear(1415);
    states.cropThenJump = snapshotState();
    ctrl._setScrubberView(0.32, 1);
    ctrl.jumpToYear(1500);
    states.croppedRuler = snapshotState();
    ctrl._setScrubberView(0, 1);

    const legendToggle = document.querySelector('#map-key .key-mobile-toggle');
    if (legendToggle && window.getComputedStyle(legendToggle).display !== 'none') {
      if (ctrl._closeUpdateNotes) ctrl._closeUpdateNotes();
      legendToggle.click();
      states.legendExpanded = snapshotState();
      legendToggle.click();
    }

    if (targetW <= 900) {
      ctrl.jumpToYear(1415);
      await new Promise(resolve => setTimeout(resolve, 300));
      states.sheetBefore = snapshotState();
      document.querySelector('#act-mobile-chronicle').click();
      await new Promise(resolve => setTimeout(resolve, 350));
      states.sheetOpen = snapshotState();
      document.querySelector('#act-mobile-chronicle').click();
      await new Promise(resolve => setTimeout(resolve, 350));
      states.sheetClosed = snapshotState();

      ctrl.jumpToYear(1405);
      await new Promise(resolve => setTimeout(resolve, 300));
      const dynasty = ctrl.dynasties[ctrl.dynastyIdx];
      const event = dynasty.milestones.find(m => m.year === 1405);
      ctrl.openMilestoneBalloon(dynasty, event);
      const mapRect = ctrl.svg.getBoundingClientRect();
      const scale = Math.min(mapRect.width / ctrl.camera.w, mapRect.height / ctrl.camera.h);
      const padY = (mapRect.height - ctrl.camera.h * scale) / 2;
      const [x, y] = ctrl.projector.toScreen(...ctrl.activeMilestone.anchorCoord);
      ctrl.camera.x = x - ctrl.camera.w / 2;
      ctrl.camera.y = y - (mapRect.height * 0.8 - padY) / scale;
      ctrl._applyCamera();
      states.eventBefore = snapshotState();
      ctrl.toggleMobileChronicle(true);
      await new Promise(resolve => setTimeout(resolve, 350));
      states.eventOpen = snapshotState();
      ctrl.toggleMobileChronicle(false);
      await new Promise(resolve => setTimeout(resolve, 300));
      states.eventClosed = snapshotState();
      ctrl.toggleMobileChronicle(true);
      await new Promise(resolve => setTimeout(resolve, 300));
      states.eventReopened = snapshotState();
      ctrl.toggleMobileChronicle(false);
    }

    for (const theme of ['ink', 'lacquer', 'qinglv', 'modern']) {
      ctrl._applyPref('theme', theme);
      states['theme-' + theme] = snapshotState();
    }
    const out = document.createElement('script');
    out.id = 'atlas-layout-probe-json';
    out.type = 'application/json';
    out.textContent = JSON.stringify(states);
    document.body.appendChild(out);
  }, 120);
});
</script>
`;

function createProbeHtml(rootDir) {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const htmlLocal = indexHtml
    .replace(/<link[^>]+https?:\/\/[^>]+>\s*/g, '')
    .replace(/(<img[^>]+)\bsrc="https?:\/\/[^"]+"/g, `$1src="${TRANSPARENT_GIF}"`)
    .replace(
      /(<script\b[^>]*\bsrc="js\/app\.js)/,
      '  <script src="js/atlas_snapshots.js"></script>\n  <script src="js/i18n_dict.js"></script>\n$1'
    )
    .replace('</body>', `${PROBE_SCRIPT}\n</body>`);
  const tmpPath = path.join(rootDir, `_audit_layout_tmp_${process.pid}.html`);
  fs.writeFileSync(tmpPath, htmlLocal, 'utf8');
  return tmpPath;
}

function boxesOverlap(a, b, pad = 1) {
  if (!a || !b || a.width === 0 || b.width === 0 || a.display === 'none' || b.display === 'none') return false;
  return !(
    a.right <= b.left + pad ||
    a.left >= b.right - pad ||
    a.bottom <= b.top + pad ||
    a.top >= b.bottom - pad
  );
}

function runViewportProbe(chromeBin, tmpHtmlPath, width, height) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jiangshan-chrome-'));
  try {
    const dom = execFileSync(
      chromeBin,
      [
        '--headless',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-background-networking',
        '--no-first-run',
        '--hide-scrollbars',
        `--user-data-dir=${userDataDir}`,
        `--window-size=${width},${height}`,
        '--virtual-time-budget=5000',
        '--dump-dom',
        `file://${tmpHtmlPath}?audit_w=${width}&audit_h=${height}`,
      ],
      { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const m = dom.match(/<script id="atlas-layout-probe-json" type="application\/json">([\s\S]*?)<\/script>/);
    assert(m && m[1], `Failed to capture #atlas-layout-probe-json at viewport ${width}×${height}`);
    return JSON.parse(m[1]);
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

function verifyViewportStates(label, width, height, states) {
  if (width <= 900) {
    const before = states.sheetBefore;
    for (const name of ['sheetOpen', 'sheetClosed']) {
      const st = states[name];
      assert(Math.abs(st.mapFrame.height - before.mapFrame.height) <= 1,
        `${label} ${name}: opening events must not resize the map (${before.mapFrame.height} → ${st.mapFrame.height})`);
      assert(Math.abs(st.anchorDistance - before.anchorDistance) <= 1,
        `${label} ${name}: event panel changed the screen distance between geographic anchors`);
      assert(st.locationButtonHit, `${label} ${name}: event panel covers map controls`);
    }
    assert(states.sheetOpen.chronicle.height > before.chronicle.height + 80,
      `${label}: expanded events must provide reading space`);
    const opened = states.eventOpen;
    assert(opened.eventPoint, `${label}: opening the chronicle must retain the selected event`);
    assert(opened.eventPoint.y >= opened.searchBox.bottom + 8 && opened.eventPoint.y <= opened.mapKey.top - 8,
      `${label}: selected event must clear the sheet and floating controls (${JSON.stringify(opened.eventPoint)})`);
    assert(Math.abs(opened.anchorDistance - states.eventBefore.anchorDistance) <= 1,
      `${label}: revealing an obscured event must pan without scaling`);
    for (const name of ['eventClosed', 'eventReopened']) {
      assert(Math.abs(states[name].camera.x - opened.camera.x) < 0.01 && Math.abs(states[name].camera.y - opened.camera.y) < 0.01,
        `${label}: ${name} must not move an already visible event`);
    }
  }
  for (const [stateName, st] of Object.entries(states)) {
    const ctx = `${label} (${width}×${height}) [${stateName}]`;
    if (stateName.startsWith('theme-')) {
      const luminance = hex => {
        const channels = hex.slice(1).match(/../g).map(c => {
          const v = parseInt(c, 16) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const [bg, ...text] = st.readingColors.map(luminance);
      for (const fg of text) {
        const ratio = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
        assert(ratio >= 4.5, `${ctx}: reading text contrast ${ratio.toFixed(2)} must reach 4.5:1`);
      }
    }
    assert(st.track && st.track.width > 100 && st.track.height >= 26, `${ctx}: #scrubber-track invalid rect ${JSON.stringify(st.track)}`);
    assert(st.edgeStart && st.edgeEnd, `${ctx}: missing timeline edge handles`);

    if (!st.cameraMoved) {
      assert(st.resetButton.width === 0 && st.resetButton.height === 0, `${ctx}: hidden reset button must not leave an empty slot in grouped map controls`);
      assert(Math.abs(st.mapControls.width - st.locationButton.width) <= 1 && Math.abs(st.mapControls.height - st.locationButton.height) <= 1, `${ctx}: resting map controls must fit the location button`);
    } else {
      assert(st.resetButton.width > 0 && st.resetButton.height > 0, `${ctx}: moved camera must expose the reset button`);
    }

    assert(st.pageWidth <= st.pageViewportWidth, `${ctx}: page overflows horizontally (${st.pageWidth}px)`);
    assert(st.yearsAgo && st.yearsAgo.width > 0 && st.yearsAgo.height >= 14, `${ctx}: years-ago line must be visible`);
    assert(st.yearsAgo.bottom < st.track.top, `${ctx}: years-ago line must clear the timeline`);
    assert(st.yearsAgoText === '距今 ' + (new Date().getFullYear() - st.year - (st.year < 0 ? 1 : 0)) + ' 年', `${ctx}: years-ago line must follow the selected year`);

    assert(st.timelineEndText.startsWith(st.expectedEndText + ' ('), `${ctx}: right trim handle describes the wrong year (${st.timelineEndText} vs ${st.expectedEndText})`);
    const handleX = (st.handle.left + st.handle.right) / 2;
    assert(handleX >= st.viewport.left - 3 && handleX <= st.viewport.right + 3, `${ctx}: timeline thumb (${handleX}) is outside the visible ruler (${st.viewport.left}..${st.viewport.right})`);
    assert(st.clippedRulerLabels.length === 0, `${ctx}: ruler labels cut by the visible edges: ${st.clippedRulerLabels.join(', ')}`);
    if (stateName === 'legendExpanded') {
      assert(st.locationButtonHit, `${ctx}: the expanded legend covers #act-user-location`);
    }
    if (width <= 640 && stateName === 'cropThenJump') {
      assert(/\(1×\)$/.test(st.timelineStartText), `${ctx}: a crop from another dynasty carried over (${st.timelineStartText})`);
    }

    // 1. Edge handles must wrap #scrubber-track vertically with 2px top/bottom lip
    for (const [edgeName, edge] of [['#timeline-start', st.edgeStart], ['#timeline-end', st.edgeEnd]]) {
      assert(
        Math.abs(edge.top - (st.track.top - 2)) <= 1.5 && Math.abs(edge.bottom - (st.track.bottom + 2)) <= 1.5,
        `${ctx}: ${edgeName} (${edge.top}..${edge.bottom}) is misaligned with #scrubber-track (${st.track.top}..${st.track.bottom})`
      );
    }

    // 2. #scrubber-Bubble must always be visible and within horizontal viewport bounds
    assert(
      st.bubble && st.bubble.visibility === 'visible' && st.bubble.width >= 48 && st.bubble.height >= 14,
      `${ctx}: #scrubber-Bubble must remain visible, got ${JSON.stringify(st.bubble)}`
    );
    assert(
      st.bubble.left >= 0 && st.bubble.right <= width,
      `${ctx}: #scrubber-Bubble (${st.bubble.left}..${st.bubble.right}) overflows viewport width ${width}`
    );

    // 3. On mobile (<= 640px), #scrubber-Bubble in Row 1 must not overlap playback controls or year stepper
    if (width <= 640) {
      assert(st.eraStrip.display === 'flex' && st.ruler.display === 'block', `${ctx}: phone dynasty chips and local ruler must remain visible`);
      assert(
        !boxesOverlap(st.bubble, st.playbackGroup, 1),
        `${ctx}: mobile #scrubber-Bubble (${JSON.stringify(st.bubble)}) overlaps .playback-controls-group (${JSON.stringify(st.playbackGroup)})`
      );
      assert(
        !boxesOverlap(st.bubble, st.yearStepper, 1),
        `${ctx}: mobile #scrubber-Bubble (${JSON.stringify(st.bubble)}) overlaps .year-stepper (${JSON.stringify(st.yearStepper)})`
      );
      assert(
        st.edgeStart.left >= 14 && st.edgeEnd.right <= width - 14,
        `${ctx}: mobile timeline edge handles (${st.edgeStart.left}..${st.edgeEnd.right}) sit too close to screen edge (< 14px)`
      );
    } else {
      // A zoomed track extends beyond its viewport; the bubble stays at the visible edge.
      if (stateName === 'zoomedRightEdge') {
        assert(
          Math.abs(st.bubble.right - st.viewport.right) <= 4,
          `${ctx}: desktop #scrubber-Bubble right (${st.bubble.right}) must align with #scrubber-viewport right (${st.viewport.right}) at right-edge year`
        );
      }
      if (stateName === 'zoomedLeftEdge') {
        assert(
          Math.abs(st.bubble.left - st.viewport.left) <= 4,
          `${ctx}: desktop #scrubber-Bubble left (${st.bubble.left}) must align with #scrubber-viewport left (${st.viewport.left}) at left-edge year`
        );
      }
    }

    // 4. Floating HUD controls must stay inside viewport and not overlap each other
    for (const [hudName, box] of [
      ['#nav-bar', st.navBar],
      ['#map-search-box', st.searchBox],
      ['#map-key', st.mapKey],
      ['#canvas-br-dock', st.brDock],
      ['#scrubber-dock', st.scrubberDock],
    ]) {
      assert(box && box.width > 0 && box.height > 0, `${ctx}: ${hudName} must be visible`);
      assert(
        box.left >= -1 && box.top >= -1 && box.right <= width + 1 && box.bottom <= height + 1,
        `${ctx}: ${hudName} (${JSON.stringify(box)}) overflows viewport ${width}×${height}`
      );
    }
    assert(!boxesOverlap(st.searchBox, st.mapKey, 2), `${ctx}: #map-search-box overlaps #map-key`);
    assert(!boxesOverlap(st.searchBox, st.gestureGuide, 1), `${ctx}: search overlaps the gesture guide`);
    assert(!boxesOverlap(st.mapKey, st.brDock, 2), `${ctx}: #map-key overlaps #canvas-br-dock`);
    assert(!boxesOverlap(st.navBar, st.searchBox, 1), `${ctx}: #nav-bar overlaps #map-search-box`);
    assert(!boxesOverlap(st.mapKey, st.scrubberDock, 1), `${ctx}: #map-key overlaps #scrubber-dock`);
  }
}

function main() {
  const chromeBin = findChromeBinary();
  assert(chromeBin, 'Could not locate headless Chrome/Chromium binary for layout geometry audit');
  const tmpHtmlPath = createProbeHtml(ROOT);
  const t0 = Date.now();
  try {
    const viewports = [
      ['Desktop', 1280, 800],
      ['Windowed desktop', 1100, 800],
      ['Narrow desktop', 1024, 768],
      ['Desktop breakpoint', 901, 768],
      ['Tablet', 768, 1024],
      ['Mobile', 375, 812],
      ['Phone', 390, 844],
      ['Narrow phone', 320, 812],
      ['Wide desktop', 1440, 900],
    ];
    for (const [label, w, h] of viewports) {
      const states = runViewportProbe(chromeBin, tmpHtmlPath, w, h);
      verifyViewportStates(label, w, h, states);
    }
    console.log(
      `✓ Responsive UI layout & non-overlap audit passed at widths ${viewports.map(([, w]) => w).join(', ')} in ${Date.now() - t0} ms`
    );
  } finally {
    if (fs.existsSync(tmpHtmlPath)) fs.unlinkSync(tmpHtmlPath);
  }
}

if (require.main === module) {
  main();
}
