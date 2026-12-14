# Fork 定制与上游同步

本仓库是 `https://github.com/chris199502/jiangshan-map.git`，上游为 `https://github.com/DeanChensj/jiangshan-map.git`。
服务器目录为 `/opt/project/jiangshan-map`，使用 `main` 分支维护上游代码和本仓库的 DIY 提交。上游同步由维护者手动执行。

**提交边界：只向用户自己的 fork（`origin`）推送提交。`upstream` 仅用于拉取并合并上游更新，禁止向上游推送、创建以上游为目标的 PR，或以其他方式向上游提交修改。** 后续 AI 必须遵守此规则。

## 必须保留的 DIY 功能

功能提交：`a429b49`（`feat(timeline): show years ago below the selected year`）。

- 底部年份气泡第一行保留公元年份和年号，第二行居中显示“距今 N 年”，使用较小的浅色文字。
- 拖动时间轴、自动播放、输入年份、点击历史事件、人物行迹跳转以及切换语言时，第二行跟随当前所选年份更新。
- 基准为浏览者设备的当前年份，不写死为 2026，也不是服务器年份；按年份差计算，不计算月日或周年。
- 公元年份：`当前年份 - 所选年份`；公元前年份在数据中为负数，计算为 `当前年份 - 所选年份 - 1`，因为没有公元 0 年。应用的跳转逻辑会跳过 0 年。
- 以 2026 年为例：1415 年 → 距今 611 年；前 221 年 → 距今 2246 年；前 1 年 → 距今 2026 年；公元 1 年 → 距今 2025 年；2026 年 → 距今 0 年。晚于浏览者当前年份的年份（例如时间轴终点 2027 年）不显示第二行，避免出现负数。
- 英文显示 `N years ago`（1 年用 `1 year ago`）；简繁中文都显示“距今 N 年”。
- 气泡与轴线保持间距，避免轴线/指针遮字。目前桌面气泡底边距轨道顶边 7px，手机为 18px；支持至少 320px 宽的手机屏幕。

涉及的代码位置：

| 文件 | 定制内容 |
| --- | --- |
| `js/app.js` | `formatYearsAgo()` 计算文案；`_syncScrubberUi()` 更新第二行 |
| `index.html` | `#scrubber-Bubble` 内的 `#bubble-years-ago`；资源版本哈希 |
| `css/style.css` | 第二行样式；桌面 `#scrubber-rail-wrap` 上留白 44px；手机第一行高度 50px，气泡 `top: -54px` |
| `scripts/validate_years_ago.cjs` | 公元、公元前、当前年份与语言的零依赖回归测试 |
| `scripts/validate_atlas.js` | 现有手机时间轴布局断言随第一行高度调整为 50px |
| `.github/workflows/ci.yml` | 保留现有完整校验，并运行距今年数回归测试 |

不修改历史数据，不增加运行时依赖，也不设置自动同步任务。

上游 v1.4.0 后将 `topics/*.html` 改为部署时生成。本分叉继续提交生成后的专题 HTML，以兼容共享 Caddy 在 `git pull` 后直接提供静态文件的部署方式。同步上游或修改专题数据后，运行 `node scripts/build_seo_topics.js` 并提交 `topics/` 的生成结果；运行 `node scripts/build_seo_topics.js --check` 和 `node scripts/audit_topics.js --check` 验证。保留 `.gitignore` 中的分叉例外，不要忽略这些 HTML。

通过现有 Caddy 直接部署见 [DOCKER_DEPLOYMENT.md](DOCKER_DEPLOYMENT.md)。合并上游时须保留 `deploy/Caddyfile`、`deploy/caddy-mount.yaml`、公开路径白名单和该部署文档。站点由共享 Caddy 容器直接提供静态文件，已移除独立 Nginx 容器及原 `compose.yaml`、`deploy/nginx.conf`；不要在同步上游时恢复旧部署。仅更新网页资源时无需重建或重载 Caddy，不覆盖服务器其他站点配置。

## 隐藏留言与勘误

上游 v1.5.0 新增的“留言与勘误”会把访客内容提交到上游作者的 `https://feedback.deanchen.me`，备用链接也是上游作者的邮箱。本站不使用该服务，因此在 `index.html` 的 `#lnk-more-contact` 上加了 `hidden` 属性，`css/style.css` 用 `.more-pop-link[hidden]` 保证隐藏生效。`js/atlas_feedback.js` 只在点击该入口时懒加载，入口隐藏后不会发出请求。保留上游脚本以减少合并冲突；同步上游时须保留 `hidden`，并检查上游是否新增了其他反馈入口（例如事件浮签里的勘误按钮）。

## 我的位置

- 右下角白色圆角箭头按钮按需请求浏览器定位，定位成功后跳转到当前位置并显示独立蓝点；不自动请求权限或持续跟随。
- 再次点击定位按钮关闭定位，获取位置期间也可取消。关闭时清空坐标、蓝点和距离，恢复被替代的菱形，保留当前视图与事迹、搜索及手动选择。取消的请求即使稍后返回，也不能恢复蓝点、移动镜头或显示错误；重新开启时只接受最新请求的结果。
- 使用 `#grp-user-location` 独立图层和 `userLocation` 状态，不能复用 `activeTrace` 或调用 `locate()` / `openGenealogyAt()`，避免改变搜索结果、手动点选、人物和路线卡片。蓝点独立接收点击，不能穿透命中附近菱形或继承其悬浮提示；仅同地点时打开对应菱形的事迹，不重合时点击蓝点关闭事迹浮签。切换年份与搜索后仍保留蓝点。
- 经纬度只留在当前页面内存，不写入分享链接或浏览器存储。授权拒绝、超时、定位不可用以及超出地图覆盖范围时显示提示，保留原视图；提示约 4 秒后自动消失并恢复空闲，期间重新定位或关闭定位会取消这次清除。
- 用户在等待定位时发生搜索、点选或拖动，返回的结果只更新蓝点，不抢回镜头。
- 蓝点与事件菱形在同一地点时（100 米内，兼容事件坐标三位小数的舍入），隐藏该菱形的外观，保留点击区域和事迹；不重合时两种标记均保留。事件浮签显示当前所选事件地点距用户的直线距离，多地点事件随所选地点更新。未授权定位时不显示距离。
- 桌面端距离在 `#milestone-balloon` 的 `.ep-distance` 行，由 `openMilestoneBalloon()` 生成、`_positionMilestoneBalloon()` 刷新。上游 v1.5.0 起 900px 及以下隐藏事件浮签、改用底部栏显示事件，因此手机端距离显示在底部栏事件文字下方的 `#mobile-peek-distance`，由 `_syncMobilePeekDistance()` 更新（打开/关闭事件、切换地点、开关定位时调用）。上游再改浮签或底部栏时，须把两处距离迁移到新的显示入口。
- 涉及文件：`index.html`、`css/style.css`、`js/app.js`、`scripts/validate_user_location.cjs`；回归命令：`node scripts/validate_user_location.cjs`。同步上游时须保留此功能及 CI 检查。

## 更新公告

- 顶栏右上角原来的上游 GitHub Star 按钮改为“更新公告”按钮 `#act-updates`；手机端该按钮隐藏，入口为 `#more-popover` 里的 `#lnk-more-updates`。弹窗以时间线（新的在上）列出本站每次合并上游后的主要变化，弹窗底部保留上游项目链接以示对原作者的尊重，并附本站维护者联系方式（John · john3dawn@gmail.com）。
- 每台设备在出现新条目后自动弹出一次：展示时把最新条目的 `id` 写入 `localStorage` 的 `jiangshan.updates.seen`，刷新不再重复。嵌入页（`html.is-embed`）和从分享链接打开的页面不自动弹出（按页面最初打开时的网址判断，`js/atlas_updates.js` 的 `DEEP_LINK_RE` 覆盖 `index.html` 开头的深链接参数，另加 `js/atlas_api.js` 启动时处理的 `quiz`、`polity`、`center`、`zoom`、`hover`，`lang`、`terrain` 不算；上游新增分享参数时同步加入；应用浏览时写回地址栏的 `?year=`、`?lang=` 不影响判断），也不标记已读，下次普通访问再显示。存储不可用时不报错，仍可手动打开。弹窗打开期间地图快捷键（方向键、空格、`/` 等）不生效，Tab 只在关闭按钮和底部两个链接间循环，关闭后焦点回到打开它的元素（自动弹出或原入口已隐藏时回到 `#act-updates`，手机上为 `#act-more-menu`）。
- 内容只在 `js/atlas_updates.js` 的 `UPDATE_NOTES` 里维护，新的在前。条目格式：`{ id: 'YYYY-MM-DD', upstream: 'v1.5.0', commit: '<合并进来的上游提交短哈希>', items: [{ zh, en }] }`。`id` 为本站合并日期，`items` 写 4 至 7 条面向访客的中英文要点，不写提交哈希、PR 编号和内部改动，不提本站隐藏的留言与勘误。
- 涉及文件：`js/atlas_updates.js`（启动空闲后懒加载）、`js/app.js`（`_ensureUpdates()`、入口与 Esc 关闭、文案）、`index.html`、`css/style.css`（`.updates-btn`、`.upd-*`，弹窗外框沿用 `.feedback-modal`）、`scripts/sync_version.js`（`data-v-updates`）、`scripts/validate_update_notes.cjs`。上游测试里原 `#act-github-star`、`#lnk-more-github` 的断言已改为新 id。
- **每次合并上游都要在 `UPDATE_NOTES` 顶部新增一条。** 合并后运行 `node scripts/validate_update_notes.cjs --draft` 列出本次带进来的上游提交，据此撰写；把 `commit` 设为本次合并的上游提交。之后运行 `node scripts/sync_version.js` 和 `node scripts/validate_update_notes.cjs`。在完整 Git 历史中，若最新的 “Merge upstream ...” 合并缺少对应条目，该检查会失败；CI 的 checkout 设置了 `fetch-depth: 0` 拉取完整历史，因此 CI 也会执行这项检查；历史不完整时只跑行为检查并打印跳过提示。

## 上游防套壳提示

- 上游 v1.6.0 在 `index.html` 开头加入 `#atlas-wrapper-guard`：拦截小程序套壳和未带 `?embed=1` 的跨域 iframe，并在非官方域名上显示不可关闭的“第三方镜像”提示条。
- 本站把自己的域名 `history.sensor.dpdns.org` 加入该脚本的 `OFFICIAL_HOSTS`，因此本站不显示提示条；套壳和 iframe 拦截保持上游行为。合并上游时保留这一行；更换域名时同步修改这里和 `deploy/Caddyfile`。

## 界面风格

- 本站提供四套界面：宣纸水墨（`ink`，默认）、朱漆金笺（`lacquer`）、青绿山水（`qinglv`）和现代简约（`modern`）。入口在 `#more-popover` 底部的“界面风格”组，桌面和手机通用。四套采用低饱和的中性底色，以强调色和底色冷暖区分；地图保持原有海水、地形、疆域类别和事件标记色。主题只改颜色、边框、阴影、圆角和装饰，不改历史数据或布局尺寸。
- 面板、次级表面和交互色分别由 `--surface-panel`、`--surface-raised`、`--accent-ui` / `--accent-on` 管理，公共主题规则统一使用这些变量。`--vermilion` 在界面上兼容上游强调色用法，但 `#atlas-svg` 单独保留地图的朱红和金色。正文、次要文字、弱化文字相对阅读背景均至少达到 4.5:1；`audit_layout.js` 在四套主题中检查此项。
- 同一菜单还提供字体（随主题、宋体、黑体、楷体）、字重（常规、加粗）和字号（小、标准、大、特大）。四项偏好都登记在 `js/app.js` 的 `FORK_PREFS`，各自存为 `localStorage` 的 `jiangshan.<key>`，并写到 `html[data-<key>]`；`def` 是默认值，`index.html` 头部脚本的默认值须与之一致。加粗用细描边实现，不改字宽，地图标注不受影响。字号只缩放正文区块（史志、更新公告、对话框），工具栏和时间轴尺寸不变。楷体依赖系统字体，没有楷体的设备会退回宋体。
- 存储不可用或值无效时回落到默认，不报错。`index.html` 开头的内联脚本在首帧前设置四个 `data-*`，启动后 `_initPrefs()` 再校验一次。
- `css/fork_theme.css` 紧跟 `css/style.css` 加载，`?v=` 由 `scripts/sync_version.js` 维护。每条规则都写在某个 `html[data-<key>="<选项>"]` 下，只有菜单本身的样式（`.pref-pop-*`、`.theme-pop-*`、`.more-pop-heading`）不限定作用域。字体、字重、字号的默认值不写规则；字体规则放在主题之后，以便覆盖主题自带的字体栈。
- 主题规则覆盖上游带状态的控件时，必须写明状态（如 `.era-chip:not(.is-active)`），否则选择器优先级会盖掉上游的激活、播放、自定义倍速样式。
- 新增主题：在 `FORK_PREFS` 的 `theme.options` 加一项 `{ key, zh, en }`，在 `css/fork_theme.css` 加 `html[data-theme="<key>"]` 变量块（含 `--tint-*`）和对应规则，以及 `.theme-pop-swatch[data-swatch="<key>"]` 色块。改默认值时同时改 `def` 和 `index.html` 内联脚本。之后运行 `node scripts/sync_version.js` 和 `node scripts/validate_themes.cjs`。
- `scripts/validate_themes.cjs` 检查内联脚本与启动的默认值、存储读写、无效值回落、选择后更新 `data-*` 与 `aria-checked`、简繁英文案，并静态检查 CSS 的作用域、未登记的选项、没有规则的选项，以及上述状态写法。
- 合并上游时，`css/fork_theme.css` 和 `scripts/validate_themes.cjs` 只属于本仓库，不要用上游覆盖或删除；保留 `index.html` 的内联脚本与样式链接、`js/app.js` 中的偏好代码以及 `sync_version.js` 里的 `css/fork_theme.css`。上游改了被主题覆盖的选择器（如 `#nav-bar`、`#scrubber-dock`、`.feedback-dialog`）时，用浏览器检查四套主题在 1440px、390px、320px 下的效果。`audit_layout.js` 以默认设置运行。

## 手机事件面板

- 900px 及以下，`#chronicle-pane` 以绝对定位覆盖工作区底部，摘要和展开状态均不参与地图的网格尺寸计算。展开高度为工作区的 40%，最高 310px；内容在面板内滚动，标题和收起按钮保持可见。桌面仍为侧栏。
- `ResizeObserver` 将面板实际高度写入工作区的 `--mobile-chronicle-height`，图例与定位控件据此避让，适配事件摘要、距离行和文字变化。不要恢复通过 `grid-template-rows` 挤压地图的实现。
- 展开保留 `activeMilestone`。`_revealChronicleEvent()` 仅对当前地图内、被面板或控件遮住的事件点做必要的纵向平移，不改变缩放；已经可见或用户主动移出地图的事件不抢回镜头，收起也不恢复旧相机位置。`_mobileMapVisibleBand()` 将面板纳入自动取景的可见范围。
- `scripts/audit_layout.js` 通过真实浏览器检查开关面板前后地图容器尺寸、两处地理锚点的屏幕距离、事件点避让、收起及重新打开时的相机稳定性和地图控件可点击性。同步上游时保留这些行为检查。

## 手动同步上游

开发和验证环境需要 Node.js 20+、Python 3，并且完整校验使用的 `python3` 命令必须可用。服务器克隆时没有预装 Node.js，本次验证使用临时 Node.js 22；后续维护需自行准备 Node.js。静态网页运行无需 Node.js 或构建。

在服务器登录并进入目录；本地也可以在自己的克隆目录执行相同 Git 命令。

```powershell
ssh -i "$env:USERPROFILE\.ssh\id_ed25519" root@95.181.188.86
```

以下为登录服务器后的命令：

```sh
cd /opt/project/jiangshan-map
git status --short
git remote -v
```

工作区必须干净；如有修改，先确认来源并提交或自行保存，不要覆盖。检查 `origin` 和 `upstream` 与本文地址相同。如果是新克隆，尚未配置 `upstream`，执行一次：

```sh
git remote add upstream https://github.com/DeanChensj/jiangshan-map.git
```

按顺序执行，任意一步失败就停止并处理，不能继续推送：

```sh
git switch main
git pull --ff-only origin main
git fetch upstream
git branch backup/before-upstream-YYYYMMDD-HHMM
git merge --no-ff --no-commit upstream/main
```

创建备份分支时，把 `YYYYMMDD-HHMM` 换成当前时间，使用尚不存在的名称。备份分支用于保留同步前的完整状态。
若显示 `Already up to date`，不需要创建合并提交，直接检查本地是否有需要推送的提交。
若存在冲突，先完成下一节的处理。若合并成功，仍然需要检查 DIY 功能是否完整，再执行：

```sh
node scripts/sync_version.js
node scripts/validate_years_ago.cjs
node scripts/validate_atlas.js
git diff --check
git diff --cached --stat
git diff
```

验证通过并检查浏览器效果后，只暂存冲突解决和资源哈希变化涉及的文件，确认没有混入其他修改，再完成合并：

```sh
git add index.html
# 若手动解决了其他文件的冲突，也逐个 git add 对应文件。
git diff --cached
git commit -m "Merge upstream/main and preserve custom years-ago display"
git push origin main
```

如果服务器没有 GitHub 推送凭据，可在已有凭据的本地克隆中完成合并与推送，再在服务器使用 `git pull --ff-only origin main` 更新。不要把私钥或访问令牌写入仓库。

## 给后续 AI 的冲突处理说明

1. 先读本文和 `AGENTS.md`，查看 `git status`、`git diff --name-only --diff-filter=U`、本地定制提交以及上游修改。确认现有工作没有被覆盖。
2. 将上游的新逻辑与上表中的定制合并。不要整文件选 `ours` / `theirs`；不要使用 `reset --hard upstream/main`、强制推送或用上游完整覆盖 fork。
3. 若上游重构或移动了控制器，将 `formatYearsAgo()` 和第二行更新迁移到新的年份显示入口。若气泡改名或组件化，保留两行布局及全部跳转场景；同步更新测试与本文的位置说明。
4. 若 `index.html` 的冲突只有资源版本哈希，先保留有效 HTML 标签和新增第二行，再运行 `node scripts/sync_version.js` 生成最终哈希。不要手猜哈希，确保所有冲突标记都已解决后再运行验证。
   `.gitattributes` 为 `index.html` 配置了 `sync-version` 合并驱动（`git config merge.sync-version.driver`）。上游改动脚本标签结构时，该驱动可能断言失败并打印 Node 堆栈，`index.html` 会处于未正确合并的状态。这时不要直接采用该文件，改为手工三方合并：
   ```sh
   git show :1:index.html > /tmp/base.html
   git show :3:index.html > /tmp/theirs.html
   git show :2:index.html > index.html
   git merge-file -L HEAD -L base -L upstream/main index.html /tmp/base.html /tmp/theirs.html
   ```
   然后逐个解决冲突：脚本标签和哈希以上游为准，`#bubble-years-ago`、`#grp-user-location`、定位按钮和 `#mobile-peek-distance` 等 fork 元素保留，最后运行 `node scripts/sync_version.js`。
5. 若 CSS 或上游布局测试冲突，根据最终布局调整断言；保留原有测试的其他检查。不要删除检查来掩盖功能回归。公元前跨纪元必须扣除不存在的 0 年。
   上游的单元测试会在没有浏览器 DOM 的 Node 环境里调用 `_syncScrubberUi()` 等方法。fork 代码访问 `document`、`window.matchMedia` 前要先判断是否存在（参考 `_syncTimelineWindow()`），不要为通过测试而修改上游测试。
   `data/atlas/perf_baseline.json` 是 `scripts/perf_budget.js` 生成的体积基线。冲突时先采用上游版本，再运行 `node scripts/perf_budget.js`。fork 的首屏脚本超出 `maxSyncScriptsGzipBytes` 时，先检查是否误把懒加载脚本改成了同步加载；确认只是 fork 功能增加了体积，再运行 `node scripts/perf_budget.js --update` 并在提交说明中写明原因。2026-12-14 合并上游 v1.7.0 及之后的 main 后，fork 首屏脚本为 369,542 B（其中 fork 在 `js/app.js` 中的功能约 7 KB），已用 `node scripts/perf_budget.js --update --allow-increase` 把上限设为 379,782 B（脚本默认的 10 KB 余量）。注意 `--update` 不带 `--allow-increase` 时只会下调上限。
6. 执行上面的两个测试命令和资源同步。用浏览器检查 1440px 桌面，以及 390px、320px 手机宽度，确认第二行可见、不被轴线遮挡、没有新增横向溢出；检查简/繁/英文，以及前 221、前 1、公元 1、1415 和当前年份，检查拖动、播放、事件及人物跳转。
7. 所有校验通过后再提交、推送。若无法正确判断冲突，保留冲突现场并说明具体文件与未决问题；如需撤销本次尚未提交的合并，使用 `git merge --abort`，不要覆盖已有 DIY 提交。

Git 合并会保留本仓库的提交，但无法保证未来上游改动永远没有冲突。这里选择人工合并和测试，不自动发布未经验证的更新。
