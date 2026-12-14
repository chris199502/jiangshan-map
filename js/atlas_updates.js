/**
 * Fork updates timeline (更新公告).
 * Lazy-loaded after boot. Shows what changed after each upstream merge, once per device.
 * Add a new entry at the top of UPDATE_NOTES on every upstream merge
 * (node scripts/validate_update_notes.cjs --draft lists the upstream commits to summarise).
 */
(function () {
  'use strict';

  const SEEN_KEY = 'jiangshan.updates.seen';
  const UPSTREAM_URL = 'https://github.com/DeanChensj/jiangshan-map';
  const MAINTAINER_EMAIL = 'john3dawn@gmail.com';

  // Newest first. id = fork merge date; commit = short sha of the upstream commit merged.
  const UPDATE_NOTES = [
    {
      id: '2026-12-14',
      upstream: 'v1.7.0',
      commit: '6a85d25',
      items: [
        {
          zh: '小测验新增“猜年代”模式：看盲图判断年份，配精度标尺和带二维码的分享海报；测验模式改为下拉选择。',
          en: 'The quiz adds an Era Guess mode: read a blank map and guess the year, with a precision ruler and a shareable poster with a QR code. Quiz modes now sit in a dropdown.',
        },
        {
          zh: '新增赤壁之战八站沙盘故事线和官渡之战（200–203 年）疆域阶段，沙盘的进军与撤退箭头更清楚。',
          en: 'A new eight-stop Battle of Red Cliffs storyline and a Battle of Guandu (200–203) territory phase; sandtable advance and retreat arrows are clearer.',
        },
        {
          zh: '侧栏新增各朝帝王在位时间线，搜索框可按君主本名查找。',
          en: 'The sidebar adds a reign timeline of each dynasty\'s monarchs, and search finds monarchs by personal name.',
        },
        {
          zh: '电脑上的人物年谱可并排对比多位人物；新增鸠摩罗什、松赞干布、汤显祖等人物。',
          en: 'On computers, person chronicles can compare several figures side by side; Kumarajiva, Songtsen Gampo and Tang Xianzu are among the new figures.',
        },
        {
          zh: '丝绸之路路线更醒目，可点选单条路线查看沿途站点。',
          en: 'Silk Road routes stand out more, and selecting one shows its stops.',
        },
        {
          zh: '时间轴放大后，鼠标停在两端即可平移；手机的更多菜单可复制当前页面链接。',
          en: 'On a zoomed timeline, resting the mouse at either end pans it; on phones, the More menu can copy the current page link.',
        },
        {
          zh: '战国至民国多个时期的疆域、长城和城市位置重新校准，大量事件补充了史料出处。',
          en: 'Borders, the Great Wall and city locations were recalibrated from the Warring States to the Republic, and many events gained source citations.',
        },
      ],
    },
    {
      id: '2026-12-05',
      upstream: 'v1.6.0',
      commit: 'f39db79',
      items: [
        {
          zh: '时间轴两端的裁剪柄改为缩放：电脑上用滚轮放大，手机上长按时间轴放大，松手复原。',
          en: 'The timeline\'s trim handles give way to zoom: scroll the wheel on a computer, or press and hold the timeline on a phone and release to zoom back out.',
        },
        {
          zh: '手机上点年份气泡即可直接输入年份，并可切换公元前和公元。',
          en: 'On phones, tap the year bubble to type a year directly and switch between BCE and CE.',
        },
        {
          zh: '电脑上新增地图标注工具，可用画笔、标记和文字在地图上做笔记。',
          en: 'A new map annotation tool on computers lets you draw, drop markers and write notes on the map.',
        },
        {
          zh: '事件说明里的历史人物可以点开，查看生平卡片；补充上百位人物传记，新增杜甫、霍去病、徐霞客的行迹。',
          en: 'Historical figures in event notes now open a biography card; over a hundred biographies were added, plus journeys for Du Fu, Huo Qubing and Xu Xiake.',
        },
        {
          zh: '新增“关于”和“使用指南”页面，入口在更多菜单。',
          en: 'New About and Guide pages, reachable from the More menu.',
        },
        {
          zh: '战国、秦汉、东晋十六国、隋唐、五代、宋、元、明、清的疆域边界重新校准，并新增清明上河图文物线和多条科技文化事件。',
          en: 'Borders were realigned for the Warring States, Qin-Han, Eastern Jin, Sui-Tang, Five Dynasties, Song, Yuan, Ming and Qing, with a new Qingming Scroll relic track and more science and culture events.',
        },
      ],
    },
    {
      id: '2026-11-29',
      upstream: 'v1.5.0',
      commit: '97fe1cd',
      items: [
        {
          zh: '新增“靖难之役”“太平天国”两条故事线沙盘，可按站点回放战事经过。',
          en: 'Two new storyline sandtables, the Jingnan Campaign and the Taiping Rebellion, replay each war stop by stop.',
        },
        {
          zh: '地点小测验改为 5 轮、满分 100 分，入口移到顶栏，手机操作重新设计，结束后可生成分享海报。',
          en: 'The Locate Quiz now has 5 rounds worth 100 points, sits in the top bar, has redesigned phone controls, and makes a shareable result poster.',
        },
        {
          zh: '手机上的事件说明移到底部栏，搜索更顺手，空白搜索时推荐故事线和人物。',
          en: 'On phones, event notes move to the bottom bar, search is smoother, and an empty search suggests storylines and figures.',
        },
        {
          zh: '语言切换改为紧凑菜单，未指定语言时跟随浏览器设置。',
          en: 'Language switching moves to a compact menu and follows your browser language when none is chosen.',
        },
        {
          zh: '战国、三国、南宋、明、清等时期细分出更多疆域阶段，并修正大量边界、州郡重叠和不合年代的地名。',
          en: 'More territory phases for the Warring States, Three Kingdoms, Southern Song, Ming and Qing, plus many fixes to borders, overlapping prefectures and out-of-period names.',
        },
        {
          zh: '汉代至民国的重大事件补充前因后果，新增多条事件，并标注更多山脉和河流。',
          en: 'Major events from the Han to the Republic gained their causes and context, with new events and more mountain and river labels.',
        },
      ],
    },
    {
      id: '2026-11-22',
      upstream: 'v1.4.0',
      commit: '7debb31',
      items: [
        {
          zh: '新增长征故事线沙盘，以及抗战相持阶段（1938–1944）的地图。',
          en: 'A new Long March storyline sandtable and a map of the 1938–1944 stalemate in the War of Resistance.',
        },
        {
          zh: '专题页大幅扩充：22 座城市专志、65 篇人物与文物专题、139 位人物名录和 5 个故事线页面，页内可直接预览地图。',
          en: 'Topic pages grow to 22 city monographs, 65 person and relic pages, a 139-figure directory and 5 storyline pages, each with a live map preview.',
        },
        {
          zh: '新增俞大猷、胡宗宪、海瑞等人物档案，更多重大事件标注史料出处。',
          en: 'New profiles such as Yu Dayou, Hu Zongxian and Hai Rui, and source citations for more major events.',
        },
        {
          zh: '关闭“重大事件”图层后，时间轴步进和播放只停在疆域变化处。',
          en: 'With the events layer off, timeline stepping and autoplay stop only where territory changes.',
        },
        {
          zh: '细分西汉河西、隋末、元末红巾军、明奴儿干都司、清平准噶尔等疆域阶段，多段直线边界改为沿山川走势。',
          en: 'New phases for Western Han Hexi, late Sui, the Red Turbans, the Ming Nurgan Commission and Qing Dzungaria; straight-line borders now follow the terrain.',
        },
        {
          zh: '修正一批城市、人物和事件的史实错误；英文界面更完善，图例更精简。',
          en: 'Factual fixes across cities, people and events; a more polished English interface and a slimmer map legend.',
        },
      ],
    },
    {
      id: '2026-11-16',
      upstream: 'v1.3.0',
      commit: '897b9ad',
      items: [
        {
          zh: '新增安史之乱、靖康之变、楚汉相争、秦灭六国等故事线沙盘，以对阵双方展示战局。',
          en: 'New storyline sandtables for the An-Shi Rebellion, the Jingkang Incident, the Chu-Han Contention and Qin’s conquest of the six states, shown as two opposing camps.',
        },
        {
          zh: '时间轴自动播放时可开启语音讲解。',
          en: 'Autoplay can now narrate the timeline aloud.',
        },
        {
          zh: '拖动时间轴两端即可裁剪放大某一段，双击恢复全程。',
          en: 'Drag either end of the timeline to zoom into a span; double-tap to see the whole range again.',
        },
        {
          zh: '人物行迹支持多人对比，显示共同在世的年份、相遇关系和编号标记。',
          en: 'Person journeys can compare several people, with shared lifespans, encounters and numbered pins.',
        },
        {
          zh: '选中重大事件时显示史料出处（中文），秦至唐的大量记录补充引用并按史书校正。',
          en: 'A selected milestone shows its sources (Chinese only), and many Qin to Tang records gained citations and corrections.',
        },
        {
          zh: '重绘渤海、长江口、珠江口的古海岸线，修正州郡重叠和西北、西南边界；繁体中文全面校对，搜索支持事件拼音。',
          en: 'Ancient Bohai, Yangtze and Pearl River coastlines redrawn, prefecture overlaps and northwest and southwest borders fixed; Traditional Chinese proofread throughout, and search accepts event pinyin.',
        },
      ],
    },
    {
      id: '2026-11-05',
      upstream: 'v1.2.0',
      commit: 'b6c6ee8',
      items: [
        {
          zh: '时间轴自动播放改为逐个事件推进，最高 4 倍速。',
          en: 'Autoplay now moves from event to event, at up to 4x speed.',
        },
        {
          zh: '地形换成高清山体阴影，放大后显示经典边塞的山脉和河流名称。',
          en: 'High-resolution hillshade terrain, with classic frontier mountains and rivers named when you zoom in.',
        },
        {
          zh: '重大事件可标记多个地点；补充清代以前的教材核心事件，各朝兴亡的因果更完整。',
          en: 'Milestones can mark several places; core textbook events before the Qing were added, and the rise and fall of each dynasty reads more completely.',
        },
        {
          zh: '新增西汉开拓、秦末起义等疆域阶段，重画汉代西域和库页岛；各朝边界拼接成共用边线，消除缝隙和重叠。',
          en: 'New phases for Western Han expansion and the late Qin revolts, redrawn Han Western Regions and Sakhalin, and shared border lines that remove gaps and overlaps.',
        },
        {
          zh: '手机顶栏更紧凑，触控板捏合缩放更灵敏；古琴曲改为本站托管，国内网络也能播放。',
          en: 'A more compact phone header, more responsive trackpad pinch zoom, and guqin music hosted on this site so it plays on mainland networks.',
        },
      ],
    },
  ];

  // Every share param that js/atlas_api.js acts on at boot (the index.html preload regex plus
  // quiz, polity, center, zoom and hover). Read the URL the page was opened with, because the
  // app rewrites ?year= and ?lang= into the address bar while browsing.
  const DEEP_LINK_RE = /[?&](year|place|lng|person|event|journey|trace|q|quiz|polity|center|zoom|hover)=/;
  function openedAsDeepLink() {
    let url = '';
    try {
      const nav = window.performance.getEntriesByType('navigation')[0];
      url = (nav && nav.name) || '';
    } catch (_) {}
    if (!url && window.location) url = window.location.search || '';
    return DEEP_LINK_RE.test(url);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function readSeen() {
    try {
      return window.localStorage.getItem(SEEN_KEY);
    } catch (_) {
      return null;
    }
  }

  function writeSeen(id) {
    try {
      window.localStorage.setItem(SEEN_KEY, id);
    } catch (_) {}
  }

  class AtlasUpdatesMixin {
    static get updateNotes() {
      return UPDATE_NOTES;
    }

    _updText(en, zh) {
      return this.locale === 'en' ? en : this._zh(zh);
    }

    _ensureUpdatesModalDom() {
      let modal = this._id('updates-modal');
      if (modal) return modal;

      modal = el('div', 'feedback-modal updates-modal is-hidden');
      modal.id = 'updates-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'upd-modal-title');
      // Clicks on plain text focus the dialog instead of <body>, so keys stay inside it.
      modal.tabIndex = -1;

      const dialog = el('div', 'feedback-dialog updates-dialog');
      const head = el('div', 'fb-head');
      const titleGroup = el('div', 'fb-title-group');
      const title = el('h2', 'fb-title');
      title.id = 'upd-modal-title';
      const sub = el('p', 'fb-subtitle');
      sub.id = 'upd-modal-sub';
      titleGroup.appendChild(title);
      titleGroup.appendChild(sub);

      const closeBtn = el('button', 'fb-close-btn');
      closeBtn.type = 'button';
      closeBtn.id = 'act-updates-close';
      closeBtn.innerHTML =
        '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><line x1="3.2" y1="3.2" x2="12.8" y2="12.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><line x1="12.8" y1="3.2" x2="3.2" y2="12.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
      head.appendChild(titleGroup);
      head.appendChild(closeBtn);
      dialog.appendChild(head);

      const body = el('div', 'fb-body');
      const list = el('ol', 'upd-timeline');
      list.id = 'upd-timeline';
      body.appendChild(list);
      dialog.appendChild(body);

      const foot = el('div', 'fb-foot');
      const link = el('a', 'fb-foot-link');
      link.id = 'lnk-updates-upstream';
      link.href = UPSTREAM_URL;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      foot.appendChild(link);
      const contact = el('a', 'fb-foot-link');
      contact.id = 'lnk-updates-contact';
      contact.href = `mailto:${MAINTAINER_EMAIL}`;
      foot.appendChild(contact);
      dialog.appendChild(foot);

      modal.appendChild(dialog);
      document.body.appendChild(modal);

      closeBtn.addEventListener('click', () => this._closeUpdateNotes());
      modal.addEventListener('pointerdown', (e) => {
        if (e.target === modal) this._closeUpdateNotes();
      });
      // Tab cycles through the close button and the footer links.
      modal.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const stops = [closeBtn, link, contact];
        const at = stops.indexOf(document.activeElement);
        const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
        e.preventDefault();
        stops[next].focus();
      });
      return modal;
    }

    _renderUpdateNotes() {
      const t = (en, zh) => this._updText(en, zh);
      const title = this._id('upd-modal-title');
      if (title) title.textContent = t('Updates', '更新公告');
      const sub = this._id('upd-modal-sub');
      if (sub) sub.textContent = t('What changed each time this site synced with upstream', '本站每次同步上游项目后的新变化');
      const closeBtn = this._id('act-updates-close');
      if (closeBtn) closeBtn.setAttribute('aria-label', t('Close', '关闭'));
      const link = this._id('lnk-updates-upstream');
      if (link) link.textContent = t('Upstream project: DeanChensj/jiangshan-map', '上游项目：DeanChensj/jiangshan-map');
      const contact = this._id('lnk-updates-contact');
      if (contact) contact.textContent = t(`Maintained by John · ${MAINTAINER_EMAIL}`, `本站维护：John · ${MAINTAINER_EMAIL}`);

      const list = this._id('upd-timeline');
      if (!list) return;
      list.textContent = '';
      for (const note of UPDATE_NOTES) {
        const entry = el('li', 'upd-entry');
        const meta = el('div', 'upd-meta');
        const date = el('time', 'upd-date', note.id);
        date.setAttribute('datetime', note.id);
        meta.appendChild(date);
        if (note.upstream) {
          meta.appendChild(el('span', 'upd-version', t(`Upstream ${note.upstream}`, `上游 ${note.upstream}`)));
        }
        entry.appendChild(meta);
        const items = el('ul', 'upd-items');
        for (const item of note.items) items.appendChild(el('li', 'upd-item', t(item.en, item.zh)));
        entry.appendChild(items);
        list.appendChild(entry);
      }
    }

    openUpdateNotes() {
      if (typeof document === 'undefined') return false;
      const modal = this._ensureUpdatesModalDom();
      this._renderUpdateNotes();
      if (!this._updatesOpen) this._updatesReturnFocus = document.activeElement;
      this._updatesOpen = true;
      modal.classList.remove('is-hidden');
      const closeBtn = this._id('act-updates-close');
      if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus({ preventScroll: true });
      return true;
    }

    _closeUpdateNotes() {
      if (!this._updatesOpen) return false;
      this._updatesOpen = false;
      const modal = this._id('updates-modal');
      if (modal) modal.classList.add('is-hidden');
      // Return focus to the opener; on phones it sits in the closed more-menu, so fall back to
      // the first visible entry button.
      const shown = (node) =>
        node && node !== document.body && node.isConnected !== false && typeof node.focus === 'function' &&
        (!node.getClientRects || node.getClientRects().length > 0);
      const target = [this._updatesReturnFocus, this._id('act-updates'), this._id('act-more-menu')].find(shown);
      this._updatesReturnFocus = null;
      if (target) target.focus({ preventScroll: true });
      return true;
    }

    // Auto-show once per device per entry. Embeds and shared deep links are left alone
    // without marking the entry seen, so the next plain visit still shows it.
    maybeShowUpdateNotes() {
      const latest = UPDATE_NOTES[0].id;
      if (readSeen() === latest) return false;
      if (document.documentElement.classList.contains('is-embed')) return false;
      if (openedAsDeepLink()) return false;
      writeSeen(latest);
      return this.openUpdateNotes();
    }
  }

  function install(Ctrl) {
    Ctrl._extendPrototype(AtlasUpdatesMixin);
  }

  if (typeof window === 'undefined') return;
  const readyCtrl = window.HistoricalAtlasController;
  if (readyCtrl && typeof readyCtrl._extendPrototype === 'function') {
    install(readyCtrl);
  } else {
    (window.__ATLAS_MIXINS = window.__ATLAS_MIXINS || []).push(install);
  }
})();
