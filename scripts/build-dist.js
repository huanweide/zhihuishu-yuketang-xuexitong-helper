/**
 * build-dist.js —— ReTri 网课助手产物构建
 *
 * 底座（packages/base/base-ocs.user.js）已自带 ReTri 品牌与中性文案，
 * 本脚本在其上做四层处理，全部是「字符串级替换」，不动任何函数结构：
 *   1. 头部：身份字段定稿；删除商业 @connect / @antifeature / @icon
 *   2. 文案：官网 / 交流群 / 桌面软件 / 付费题库 → 换成我们的
 *   3. 网络：版本检查改本地返回（原实现无容错，失败会崩渲染）；
 *            更新日志指向本仓库
 *   4. 前端皮肤覆盖 + 界面重构 + 末尾追加独立「打印 / 存 PDF」等模块
 *
 * 输出：dist/rui-course-assistant.user.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'packages/base/base-ocs.user.js');
const OUT = path.join(ROOT, 'dist/rui-course-assistant.user.js');

const VERSION = '2.5.0';
const HOME = 'https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper';
const RAW =
  'https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/dist/rui-course-assistant.user.js';

let text = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const before = text.length;
const report = [];

/* ---------------- 1. 头部 ---------------- */
const headerRe = /\/\/\s*==UserScript==[\s\S]*?\/\/\s*==\/UserScript==/;
const found = text.match(headerRe);
if (!found) throw new Error('找不到 UserScript 头');
let header = found[0];

function setLine(h, key, value) {
  const re = new RegExp('//\\s*@' + key + '\\s+[^\\n]*');
  const line = '// @' + key.padEnd(12) + value;
  if (re.test(h)) return h.replace(re, line);
  return h.replace('// ==/UserScript==', line + '\n// ==/UserScript==');
}

function dropLine(h, key) {
  return h
    .split('\n')
    .filter((l) => !new RegExp('^//\\s*@' + key + '\\b').test(l.trim()))
    .join('\n');
}

header = setLine(header, 'name', 'ReTri · 网课助手（智慧树 / 学习通 / 雨课堂）');
header = setLine(header, 'namespace', HOME);
header = setLine(header, 'version', VERSION);
header = setLine(
  header,
  'description',
  'ReTri 网课助手：智慧树 / 知到、超星学习通、雨课堂 三家平台的看课助手。自动连播、自动跳节、课中弹题作答、LLM 答题与社区题库自配、倍速静音，内置打印 / 存 PDF。'
);
header = setLine(header, 'author', 'huanweide（ReTri）');
header = setLine(header, 'homepage', HOME);
header = setLine(header, 'source', HOME);
header = setLine(header, 'updateURL', RAW);
header = setLine(header, 'downloadURL', RAW);

// 删除商业与追踪痕迹（enncy / icodef 是社区题库通道，保留给用户自配）
header = dropLine(header, 'icon');
header = dropLine(header, 'antifeature');
for (const k of ['bobo91', 'zaizhexue']) {
  header = dropLine(header, 'connect');
}
// 上一行 dropLine 会删掉商业 connect，这里把非商业的补回来
const keepConnect = ['enncy.cn', 'icodef.com', 'ocsjs.com', 'localhost', '127.0.0.1', '*'];
for (const c of keepConnect) {
  if (!header.includes('@connect ' + c) && !header.includes('@connect\t' + c)) {
    header = header.replace(
      '// ==/UserScript==',
      '// @connect' + ' '.repeat(9) + c + '\n// ==/UserScript=='
    );
  }
}

/* ---------------- 1.5 平台收缩：30+ → 三平台 ----------------
 * 只保留 智慧树（zhihuishu.com / polymas.com）+ 学习通（chaoxing.com）+ 雨课堂（yuketang.cn）。
 * 其余匹配（含 edu.cn / org.cn 泛域名）全部移除——
 * OCS 内部按 URL 激活项目，不匹配 = 永不注入，收缩零风险。
 */
const KEEP_MATCH = [
  '*://*.zhihuishu.com/*',
  '*://*.hike-teaching-center.polymas.com/*',
  '*://*.chaoxing.com/*',
  '*://chaoxing.com/*',
  '*://*.yuketang.cn/*',
];
{
  const lines = header.split('\n');
  const noMatch = lines.filter((l) => !/^\/\/\s*@match\b/.test(l.trim()));
  const matchLines = KEEP_MATCH.map((m) => '// @match      \t\t\t\t' + m);
  const gi = noMatch.findIndex((l) => /@grant/.test(l));
  noMatch.splice(gi, 0, ...matchLines);
  header = noMatch.join('\n');
  report.push({ label: '平台收缩(30+→三平台)', count: 1 });
}

text = text.replace(found[0], header);

// 版本检查：原接口无容错，失败会中断「更新」页渲染 → 改为纯本地返回
const verRe =
  /return await request\("https:\/\/dati\.bobo91\.com\/ocs-version\.json\?t="\s*\+\s*Date\.now\(\),\s*\{\s*method:\s*"get",\s*type:\s*"GM_xmlhttpRequest"\s*\}\);/;
const verBefore = text;
text = text.replace(verRe, 'return { "last-version": "' + VERSION + '" };');
report.push({ label: '版本检查改本地', count: verBefore === text ? 0 : 1 });

const REPLACEMENTS = [
  // 仓库地址统一：防御性替换——若上游混入别的仓库名/旧产物名，统一归到本仓库（长串先行）
  [
    'https://github.com/huanweide/rui-course-assistant@main/dist/rui-course-assistant.user.js',
    'https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/dist/rui-course-assistant.user.js',
    'CDN 安装链接',
  ],
  [
    'https://github.com/huanweide/rui-course-assistant',
    'https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper',
    '仓库地址统一',
  ],
  ['blob/main/README.md', 'blob/master/README.md', 'README 分支'],
  // 更新日志指向本仓库
  [
    'https://cdn.ocsjs.com/articles/ocs/changelog.md?t=',
    'https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/CHANGELOG.md?t=',
    '更新日志改本仓库',
  ],
  // 官网 / 桌面软件
  ['https://wk.bobo91.com', HOME, '官网链接'],
  ['"桌面软件"', '"GitHub"', '桌面软件按钮'],
  // 教程与按钮
  [
    '"有疑问请访问下方交流群，进群后带截图进行反馈。"',
    '"遇到问题请到 GitHub Issues 反馈，附上控制台日志。"',
    '教程反馈文案',
  ],
  ['"🗨️交流群"', '"🐙 GitHub"', '交流群按钮'],
  ['"🏡官网教程"', '"📖 使用须知"', '官网教程按钮'],
  // 付费/第三方题库推广
  [
    '"⚠️ 手动搜题可使用官方题库的在线搜题功能： tk.enncy.cn "',
    '"⚠️ 未配置题库时，弹题会留空交人工，不会瞎猜。"',
    '第三方题库推广',
  ],
  // 配置同步（桌面端功能，本仓库无桌面端）
  ['name: "🔄️ 软件配置同步",', 'name: "🔄️ 配置同步（已停用）",', '配置同步入口'],
  ['"桌面端软件未开启配置同步功能"', '"本版本不提供配置同步"', '配置同步提示'],

  /* ---- 前端皮肤：只改颜色与观感，不动任何逻辑 ---- */
  ['#1890ff1a', 'rgba(255,138,61,.12)', '主色浅底'],
  ['#1890ff', '#FF8A3D', '主色'],
];

/* ---------------- 2.5 前端皮肤覆盖（注入到 STYLE 末尾） ---------------- */
const RUI_THEME = `
/* ================= ReTri 主题覆盖（仅观感，不改逻辑） ================= */
:host, :root {
	font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
/* ---- 窗口外壳：更轻的圆角与阴影 ---- */
container-element {
	border-radius: 12px !important;
	border: 1px solid rgba(0,0,0,.06) !important;
	box-shadow: 0 18px 48px -18px rgba(24,20,40,.4) !important;
	overflow: hidden;
}
/* ---- 头部：品牌暖橙 ---- */
header-element {
	background: linear-gradient(135deg, #FF8A3D 0%, #FF5F6D 100%) !important;
	color: #fff !important;
	padding: 6px 8px 0 !important;
	border-radius: 12px 12px 0 0 !important;
}
header-element .profile {
	color: #fff !important;
	font-weight: 700 !important;
	font-size: 13px !important;
	letter-spacing: .3px;
	max-width: 160px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
header-element .dropdown-trigger-element {
	color: #fff !important;
	background: rgba(255,255,255,.18) !important;
	border: 1px solid rgba(255,255,255,.28) !important;
	border-radius: 999px !important;
	padding: 2px 10px !important;
	text-decoration: none !important;
	font-size: 12px;
	line-height: 20px;
}
header-element .dropdown-trigger-element:hover {
	background: rgba(255,255,255,.32) !important;
}
header-element .dropdown.active .dropdown-trigger-element {
	background: #fff !important;
	color: #E85D1F !important;
}
/* ---- 下拉浮层：必须显式给深色文字 ----
 * 浮层挂在 header-element 内且白底，若不给 color 会继承 header 的白色
 * → 白底白字隐形（v2.2.1「更多」菜单丢文字的根因） */
header-element .dropdown-content {
	background: #fff !important;
	color: #333 !important;
	border-radius: 10px !important;
	box-shadow: 0 10px 28px rgba(0,0,0,.18) !important;
	padding: 6px 8px !important;
	border: 1px solid rgba(0,0,0,.06);
}
header-element .dropdown-content .dropdown-option {
	color: #444 !important;
	border-radius: 6px;
	padding: 6px 10px !important;
	font-size: 13px;
	line-height: 20px;
}
header-element .dropdown-content .dropdown-option:hover {
	background: #FFF1E6 !important;
	color: #E85D1F !important;
}
header-element .dropdown-content .dropdown-option.active {
	background: rgba(255,138,61,.12) !important;
	color: #E85D1F !important;
}
header-element .switch {
	color: #fff !important;
	border-radius: 6px;
}
header-element .switch:hover {
	background: rgba(255,255,255,.2) !important;
}
header-element .extra-menu-bar {
	border-top: 1px solid rgba(255,255,255,.22) !important;
	padding-top: 5px !important;
}
header-element .extra-menu-bar .script-panel-link {
	border-radius: 999px !important;
	border: 1px solid rgba(255,255,255,.4) !important;
	background: rgba(255,255,255,.1) !important;
	color: #fff !important;
	padding: 2px 10px !important;
	font-size: 12px;
}
header-element .extra-menu-bar .script-panel-link:hover {
	background: rgba(255,255,255,.26) !important;
}
header-element .extra-menu-bar .script-panel-link.active {
	background: #fff !important;
	border-color: #fff !important;
	color: #E85D1F !important;
}
/* ---- 正文 ---- */
script-panel-element {
	border-radius: 0 0 12px 12px !important;
	padding: 0 10px 12px !important;
}
script-panel-element .script-panel-body {
	padding: 2px 6px !important;
}
.notes {
	border-radius: 8px !important;
	background: #FFF6F0 !important;
	border-left: 3px solid #FF8A3D !important;
}
.card {
	border-radius: 10px !important;
}
/* ---- 控件 ---- */
button,
[class*="base-style-button"],
[class*="base-style-active-form-control"] {
	border-radius: 8px !important;
	transition: background .12s ease, border-color .12s ease, color .12s ease, transform .12s ease, box-shadow .12s ease;
}
button:hover,
[class*="base-style-button"]:hover {
	transform: translateY(-1px);
}
button:active,
[class*="base-style-button"]:active {
	transform: scale(.98);
}
/* 点击脉冲：顶部下拉只在 hover 展开，点击原本无反应，补一段可见动画 */
@keyframes rei-tap-pulse {
	0% { transform: scale(1); }
	45% { transform: scale(.9); }
	100% { transform: scale(1); }
}
header-element .dropdown-trigger-element.tap-pulse { animation: rei-tap-pulse .28s ease; }
header-element .extra-menu-bar .script-panel-link:active { transform: scale(.93); }
.base-style-switch:checked { background: #FF8A3D !important; }
/* ---- 滚动条 ---- */
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: rgba(0,0,0,.18); border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: rgba(0,0,0,.28); }
`;

const styleRe = /const STYLE = `([\s\S]*?)`;/;
if (styleRe.test(text)) {
  text = text.replace(styleRe, (m, css) => 'const STYLE = `' + css + RUI_THEME + '`;');
  report.push({ label: '主题覆盖注入', count: 1 });
} else {
  report.push({ label: '主题覆盖注入', count: 0 });
}

const reportList = [];
for (const [from, to, label] of REPLACEMENTS) {
  const count = text.split(from).length - 1;
  if (count > 0) text = text.split(from).join(to);
  reportList.push({ label, count });
}
report.push(...reportList);

/* ---------------- 2.6 OCS 前端重构（结构级替换，不动后端逻辑） ----------------
 * 目标：把原版「OCS-2.x + 一堆无用设置」的窗口，变成 ReTri 助手设置层。
 *   - 标题换成 ReTri · 网课助手
 *   - 平台标签改成中文可读（智慧树 / 设置 / 更多）
 *   - 顶部 6 个图标入口砍到 5 个纯文字（首页 / 看课 / 查题 / 设置 / 更新）
 *   - 「窗口设置」里删掉字体大小、连点次数、大段说明，只留隐藏按钮
 *   - 隐藏「软件配置同步」（桌面端功能，本仓库没有桌面端）
 *   - methods 补一个 hidden()，供外壳脚本整窗隐藏
 * 每一项都做命中校验：锚点没命中会在构建日志里标 MISS，避免静默失效。
 */
const UI_REBUILD = [
  {
    label: '平台列表收敛为三家',
    from: '...[CXProject, ZHSProject, ZJYProject, IcveMoocProject, ICourseProject, YKTProject].map((project2) => {',
    to: '...[CXProject, ZHSProject, YKTProject].map((project2) => {',
  },
  {
    label: '窗口标题',
    from: 'title: `OCS-${infos.script.version}`',
    to: 'title: "ReTri · 网课助手"',
  },
  {
    label: '平台标签中文化',
    from:
      'dropdown2.triggerElement = (0, utils_1.h)("div", { className: "dropdown-trigger-element" }, project2.name);',
    to:
      'dropdown2.triggerElement = (0, utils_1.h)("div", { className: "dropdown-trigger-element" }, ({ "知到智慧树": "智慧树", "通用": "设置", "后台": "更多" })[project2.name] || project2.name);',
  },
  {
    label: '顶部入口精简',
    from: `          await lib.$menu("🏠", { scriptPanelLink: CommonProject.scripts.guide });
          if (currentStudyScript)
            await lib.$menu("🖥️", { scriptPanelLink: currentStudyScript });
          await lib.$menu("🔎", { scriptPanelLink: CommonProject.scripts.workResults });
          await lib.$menu("⚙️", { scriptPanelLink: CommonProject.scripts.settings });
          await lib.$menu("📥", { scriptPanelLink: BackgroundProject.scripts.update });
          await lib.$menu("📄", { scriptPanelLink: BackgroundProject.scripts.console });`,
    to: `          await lib.$menu("首页", { scriptPanelLink: CommonProject.scripts.guide });
          if (currentStudyScript)
            await lib.$menu("看课", { scriptPanelLink: currentStudyScript });
          await lib.$menu("查题", { scriptPanelLink: CommonProject.scripts.workResults });
          await lib.$menu("设置", { scriptPanelLink: CommonProject.scripts.settings });
          await lib.$menu("更新", { scriptPanelLink: BackgroundProject.scripts.update });`,
  },
  {
    label: '窗口设置去说明',
    from: `      configs: {
        notes: {
          defaultValue: ui_12.$ui.notes([
            [
              "如果需要隐藏整个窗口，可以点击下方隐藏按钮，",
              "隐藏后可以快速三击屏幕中的任意地方",
              "来重新在鼠标位置显示窗口。"
            ],
            "窗口连续点击显示的次数可以自定义，默认为三次",
            ["窗口快捷键列表：", "ctrl + o : 隐藏/打开 面板"]
          ]).outerHTML
        },
        x: { defaultValue: window.innerWidth * 0.1 },`,
    to: `      configs: {
        x: { defaultValue: window.innerWidth * 0.1 },`,
  },
  {
    label: '删字号/连点配置',
    from: `        firstCloseAlert: {
          defaultValue: true
        },
        fontsize: {
          label: "字体大小（像素）",
          attrs: { type: "number", min: 12, max: 24, step: 1 },
          defaultValue: 14
        },
        switchPoint: {
          label: "窗口显示连点（次数）",
          attrs: {
            type: "number",
            min: 3,
            max: 10,
            step: 1,
            title: "设置当连续点击屏幕 N 次时，可以进行面板的 隐藏/显示 切换，默认连续点击屏幕三下"
          },
          defaultValue: 3
        }
      },`,
    to: `        firstCloseAlert: {
          defaultValue: true
        }
      },`,
  },
  {
    label: '固定字号与连点',
    from: `            fontsize: RenderScript2.cfg.fontsize,
            switchPoint: RenderScript2.cfg.switchPoint,`,
    to: `            fontsize: 14,
            switchPoint: 3,`,
  },
  {
    label: '暴露 hidden()',
    from:
      '          pin: (script2) => start_12.$win === null || start_12.$win === void 0 ? void 0 : start_12.$win.pin(script2),',
    to: `          pin: (script2) => start_12.$win === null || start_12.$win === void 0 ? void 0 : start_12.$win.pin(script2),
          hidden: () => start_12.$win === null || start_12.$win === void 0 ? void 0 : start_12.$win.hidden(),`,
  },
  {
    label: '隐藏提示简版',
    from: `              content: ui_12.$ui.notes([
                "隐藏脚本页面后，快速点击页面三下（可以在悬浮窗设置中调整次数）即可重新显示脚本。如果三下无效，可以尝试删除脚本重新安装。",
                "请确认是否关闭。（此后不再显示此弹窗）"
              ]),`,
    to: `              content: ui_12.$ui.notes([
                "隐藏后在任务面板点「设置」或按 Ctrl + O 可重新打开。",
                "请确认是否关闭。（此后不再显示此弹窗）"
              ]),`,
  },
  {
    label: '设置页减负',
    from: '        panel.body.replaceChildren((0, dom_12.h)("hr"), closeBtn);',
    to: `        panel.body.replaceChildren(
          (0, dom_12.h)("div", { className: "notes card", style: { margin: "8px 0", fontWeight: "600" } }, "ReTri · 网课助手"),
          (0, dom_12.h)("div", { className: "secondary", style: { margin: "4px 0 10px" } }, "ReTri 内核 · 自动看课 + 自动答题"),
          closeBtn
        );`,
  },
  {
    label: '隐藏配置同步',
    from: '        hideInPanel: lib.$gm.getInfos() === void 0,',
    to: '        hideInPanel: true,',
  },
];

/* ---------------- 2.7 主悬浮窗（主队列面板）品牌化 ---------------- */
const MJN3_REBUILD = [
  ['linear-gradient(135deg,#6366F1,#8B5CF6)', 'linear-gradient(135deg,#FF8A3D,#FF5F6D)', '主窗渐变'],
  ['#6366F1', '#FF8A3D', '主窗主色'],
  ['#5558e6', '#F2741F', '主窗按钮态'],
  ['rgba(99,102,241,.3)', 'rgba(255,138,61,.3)', '主窗加载圈'],
  ['#e0e7ff', '#FFEDE0', '主窗浅底1'],
  ['#c7d2fe', '#FFD8BF', '主窗浅底2'],
  ['#a5b4fc', '#FFBE99', '主窗描边'],
  ['#f0f2ff', '#FFF6F0', '主窗悬停'],
  ['#f8f9ff', '#FFF9F5', '主窗条目底'],
  ['#eef0ff', '#FFF2E8', '主窗条目悬停'],
  ['#fafbff', '#FFFBF8', '主窗分组底'],
  ['linear-gradient(135deg,#0ea5e9,#14b8a6)', 'linear-gradient(135deg,#FF8A3D,#FF5F6D)', '更新卡头'],
];

for (const r of UI_REBUILD) {
  const count = r.from ? text.split(r.from).length - 1 : 0;
  if (r.from && count > 0) text = text.split(r.from).join(r.to);
  report.push({ label: r.label, count, miss: count === 0 });
}
for (const [from, to, label] of MJN3_REBUILD) {
  const count = text.split(from).length - 1;
  if (count > 0) text = text.split(from).join(to);
  report.push({ label, count });
}

/* ---------------- 2.8 按钮「可运动」：功能 + 可见反馈 ----------------
 * 截图里首页四个快捷按钮点了看着没反应，根因有三：
 *   1) 三个按钮都指向同一个 GitHub 仓库，点哪个结果都一样；
 *   2) 点击后没有任何面板内提示，只有开新标签页（还可能被浏览器拦）；
 *   3) 顶部下拉是 hover 触发，点击不展开，用户以为按钮是死的。
 * 这里只替换 onclick 片段，不动 OCS 内核的渲染与状态机。
 * 每一项做命中校验：锚点没命中会标 MISS，避免静默失效。
 */
const BUTTON_WIRING = [
  {
    label: '快捷访问：使用须知 → README',
    from: '    gotoHome.onclick = () => window.open("' + HOME + '/", "_blank");',
    to:
      '    gotoHome.onclick = () => {\n' +
      '      window.open("' + HOME + '/blob/master/README.md#使用须知", "_blank");\n' +
      '      lib.$message.success({ content: "已在新标签打开使用须知", duration: 2 });\n' +
      '    };',
  },
  {
    label: '快捷访问：GitHub → 仓库首页',
    from: '    contactUs.onclick = () => window.open("' + HOME + '/", "_blank");',
    to:
      '    contactUs.onclick = () => {\n' +
      '      window.open("' + HOME + '", "_blank");\n' +
      '      lib.$message.success({ content: "已在新标签打开 GitHub 仓库", duration: 2 });\n' +
      '    };',
  },
  {
    label: '快捷访问：更新日志 → 本仓库 CHANGELOG + 反馈',
    from: '    changeLog.onclick = () => CommonProject.scripts.apps.methods.showChangelog();',
    to:
      '    changeLog.onclick = () => {\n' +
      '      lib.$message.info({ content: "正在加载更新日志…", duration: 2 });\n' +
      '      CommonProject.scripts.apps.methods.showChangelog();\n' +
      '    };',
  },
  {
    label: '快捷访问：如何关闭脚本 → 弹窗说明 + 反馈',
    from: '    closeGuide.onclick = () => window.open("' + HOME + '/", "_blank");',
    to:
      '    closeGuide.onclick = () => {\n' +
      '      lib.$modal.simple({\n' +
      '        title: "如何关闭脚本",\n' +
      '        width: 520,\n' +
      '        content: lib.$ui.notes([\n' +
      '          ["临时隐藏：", "点面板右上角「—」，之后按 Ctrl + O 可重新打开。"],\n' +
      '          ["停止运行：", "点浏览器 Tampermonkey 图标 → 仪表盘 → 关闭本脚本开关。"],\n' +
      '          ["彻底移除：", "在 Tampermonkey 仪表盘删除本脚本，刷新页面即可。"]\n' +
      '        ])\n' +
      '      });\n' +
      '      lib.$message.success({ content: "已打开关闭说明", duration: 2 });\n' +
      '    };',
  },
  {
    label: '平台按钮：点开详情时给面板内反馈',
    from: '            btn.onclick = () => {\n              showProjectDetails(project2);\n            };',
    to:
      '            btn.onclick = () => {\n' +
      '              showProjectDetails(project2);\n' +
      '              lib.$message.info({ content: "已展开「" + project2.name + "」适配详情", duration: 2 });\n' +
      '            };',
  },
  {
    label: '顶部下拉：点击也展开并给脉冲反馈',
    from: '        this.triggerElement.onmouseover = () => {\n          this.content.classList.add("show");\n        };',
    to:
      '        this.triggerElement.onclick = () => {\n' +
      '          this.content.classList.add("show");\n' +
      '          this.triggerElement.classList.remove("tap-pulse");\n' +
      '          void this.triggerElement.offsetWidth;\n' +
      '          this.triggerElement.classList.add("tap-pulse");\n' +
      '        };\n' +
      '        this.triggerElement.onmouseover = () => {\n' +
      '          this.content.classList.add("show");\n' +
      '        };',
  },
  {
    label: '顶部菜单：切 tab 时给面板内反馈',
    from:
      '        btn.addEventListener("click", () => {\n' +
      '          if (config2.scriptPanelLink) {\n' +
      '            this.pin(config2.scriptPanelLink).then(() => {\n' +
      '              this.normal();\n' +
      '            }).catch(console.error);\n' +
      '          }\n' +
      '        });',
    to:
      '        btn.addEventListener("click", () => {\n' +
      '          if (config2.scriptPanelLink) {\n' +
      '            this.pin(config2.scriptPanelLink).then(() => {\n' +
      '              this.normal();\n' +
      '              lib.$message.info({ content: "已切换到「" + label + "」", duration: 2 });\n' +
      '            }).catch(console.error);\n' +
      '          }\n' +
      '        });',
  },
  {
    label: '主窗使用教程：指向本仓库并给反馈',
    from:
      "        const opened = window.open('" + HOME + "/', '_blank', 'noopener,noreferrer');",
    to:
      "        lib.$message.info({ content: '正在打开使用教程…', duration: 2 });\n" +
      "        const opened = window.open('" + HOME + "/blob/master/README.md', '_blank', 'noopener,noreferrer');",
  },
];

for (const r of BUTTON_WIRING) {
  const count = text.split(r.from).length - 1;
  if (count > 0) text = text.split(r.from).join(r.to);
  report.push({ label: r.label, count, miss: count === 0 });
}

/* 考试两块默认折叠（主窗先给最有用的课程 + 队列） */
text = text.split(
  `      <div class="mjn3-section">
        <div class="mjn3-section-header">
          <span>📘 考试列表</span>`
).join(
  `      <div class="mjn3-section folded" data-mjn3-fold>
        <div class="mjn3-section-header">
          <span>📘 考试列表</span>`
);
text = text.split(
  `      <div class="mjn3-section">
        <div class="mjn3-section-header">
          <span>📌 考试队列</span>`
).join(
  `      <div class="mjn3-section folded" data-mjn3-fold>
        <div class="mjn3-section-header">
          <span>📌 考试队列</span>`
);
report.push({ label: '考试区默认折叠', count: text.split('data-mjn3-fold').length - 1 });

const foldAnchor = `      panel.querySelectorAll('[data-a]').forEach(b => {`;
if (text.includes(foldAnchor)) {
  text = text.replace(
    foldAnchor,
    `      panel.querySelectorAll('[data-mjn3-fold] .mjn3-section-header').forEach(h => {
        h.addEventListener('click', () => h.parentElement.classList.toggle('folded'));
      });
      panel.querySelectorAll('[data-a]').forEach(b => {`
  );
  report.push({ label: '折叠交互', count: 1 });
} else {
  report.push({ label: '折叠交互', count: 0, miss: true });
}

const spinAnchor = '@keyframes mjn3-spin { to { transform:rotate(360deg); } }';
if (text.includes(spinAnchor)) {
  text = text.replace(
    spinAnchor,
    spinAnchor +
      `
.mjn3-section[data-mjn3-fold] .mjn3-section-header { cursor:pointer; }
.mjn3-section[data-mjn3-fold] .mjn3-section-header span:first-child::after { content:' ▸'; font-size:10px; color:#bbb; }
.mjn3-section[data-mjn3-fold]:not(.folded) .mjn3-section-header span:first-child::after { content:' ▾'; }
.mjn3-section.folded .mjn3-section-body,
.mjn3-section.folded .mjn3-btn-row { display:none; }
/* 关于 / 支持：从自研智慧树面板移植 */
.mjn3-about { border-top:1px solid #f0f0f0; padding:0 10px 10px; font-size:11px; }
.mjn3-about summary { cursor:pointer; padding:8px 0 6px; font-weight:600; color:#666; list-style:none; }
.mjn3-about summary::-webkit-details-marker { display:none; }
.mjn3-about summary::after { content:' ▾'; color:#bbb; }
.mjn3-about[open] summary::after { content:' ▴'; }
.mjn3-about .mjn3-about-head { margin:2px 0 6px; color:#8a6a58; font-size:11px; }
.mjn3-about .mjn3-retri { font-weight:800; color:#E85D1F; margin-right:6px; letter-spacing:.4px; }
.mjn3-about a { display:block; margin:5px 0; color:#E85D1F; text-decoration:none; }
.mjn3-about a:hover { text-decoration:underline; }
.mjn3-about .mjn3-sf { margin-top:8px; padding:8px 9px; border-radius:8px; background:#FFF7F1; border:1px solid #FFE2CF; }
.mjn3-about .mjn3-sf-title { font-weight:700; color:#B4470F; margin-bottom:3px; }
.mjn3-about .mjn3-sf-hint { color:#8a6a58; line-height:1.55; margin-bottom:6px; }
.mjn3-about .mjn3-invite { margin-top:6px; width:100%; border:1px dashed #FFB98C; background:#fff; color:#B4470F; border-radius:6px; padding:5px 6px; cursor:pointer; font-size:11px; }
.mjn3-about .mjn3-invite:hover { background:#FFF1E6; }`
  );
  report.push({ label: '折叠样式', count: 1 });
} else {
  report.push({ label: '折叠样式', count: 0, miss: true });
}

/* 主窗底部「关于 / 支持」：Star 仓库 + 硅基流动邀请码（移植自自研智慧树面板） */
const aboutFrom = "      </div>`;\n\n      panel.querySelectorAll('[data-mjn3-fold]";
const aboutTo = [
  '      </div>',
  '      <details class="mjn3-about">',
  '        <summary>⭐ 关于 / 支持</summary>',
  '        <div class="mjn3-about-head"><span class="mjn3-retri">ReTri</span><span>ReTri 网课助手 · 永久免费</span></div>',
  '        <a href="' + HOME + '" target="_blank" rel="noopener">⭐ 三平台总仓库 · 给个 Star</a>',
  '        <a href="' + HOME + '/blob/master/README.md" target="_blank" rel="noopener">📖 使用须知（必读）</a>',
  '        <div class="mjn3-sf">',
  '          <div class="mjn3-sf-title">🔑 还没有 API Key？免费领硅基流动</div>',
  '          <div class="mjn3-sf-hint">硅基流动是 DeepSeek / 大模型中转站，稳定且价格友好。用邀请链接注册，双方都有额度赠送。</div>',
  '          <a href="https://cloud.siliconflow.cn/i/axOmWfWi" target="_blank" rel="noopener">🚀 点击注册（自动带入邀请码）</a>',
  '          <button type="button" class="mjn3-invite" data-code="axOmWfWi" title="点击复制邀请码">邀请码 <b>axOmWfWi</b> · <span class="copy-tip">点击复制</span></button>',
  '        </div>',
  '      </details>`;',
  '',
  "      panel.querySelectorAll('[data-mjn3-fold]",
].join('\n');
if (text.includes(aboutFrom)) {
  text = text.split(aboutFrom).join(aboutTo);
  report.push({ label: '关于/邀请码入口', count: 1 });
} else {
  report.push({ label: '关于/邀请码入口', count: 0, miss: true });
}

const copyAnchor = '      document.body?.appendChild(panel);';
if (text.includes(copyAnchor)) {
  text = text.replace(
    copyAnchor,
    `      const inviteBtn = panel.querySelector('.mjn3-invite');
      if (inviteBtn) {
        inviteBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const code = inviteBtn.getAttribute('data-code') || '';
          const tipEl = inviteBtn.querySelector('.copy-tip');
          const done = () => {
            if (tipEl) tipEl.textContent = '已复制';
            setTimeout(() => { if (tipEl) tipEl.textContent = '点击复制'; }, 1600);
          };
          try {
            await navigator.clipboard.writeText(code);
            done();
          } catch (err) {
            try {
              const ta = document.createElement('textarea');
              ta.value = code;
              ta.style.cssText = 'position:fixed;opacity:0';
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              ta.remove();
              done();
            } catch (err2) { /* ignore */ }
          }
        });
      }

      document.body?.appendChild(panel);`
  );
  report.push({ label: '邀请码复制交互', count: 1 });
} else {
  report.push({ label: '邀请码复制交互', count: 0, miss: true });
}

/* ---------------- 3. 末尾追加：自检提示 + 打印按钮 ---------------- */
const SELFGUARD_MODULE = `
/* ================= ReTri 附加模块：平台异常自检 =================
 * 独立 IIFE，只监听页面文案，不拦截、不修改任何业务逻辑。
 * 命中平台风控提示时给出明确告知，避免用户在不知情下继续操作。
 */
(function () {
  'use strict';
  if (window.__reiSelfGuard) return;
  window.__reiSelfGuard = true;

  var PAT = /检测到异常脚本|请关闭插件|检测到作弊|异常脚本|禁止使用脚本/;
  var notified = false;

  function check() {
    if (notified) return;
    var t = document.body ? document.body.innerText : '';
    if (!t || t.length > 300000) return;
    if (!PAT.test(t)) return;

    notified = true;
    var tip = document.createElement('div');
    tip.id = 'rei-selfguard-tip';
    tip.innerHTML =
      '<b>检测到平台异常提示</b><br>' +
      '可能触发了风控检查。建议立即停止自动操作，手动完成剩余内容；' +
      '如页面已被限制，刷新后重新进入。';
    tip.style.cssText = [
      'position:fixed', 'left:50%', 'top:20px', 'transform:translateX(-50%)',
      'z-index:2147483647', 'max-width:420px', 'padding:14px 18px',
      'border-radius:10px', 'background:#FDF2F2', 'border:1px solid #C0392B',
      'color:#7a2a22',
      'font:13px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif',
      'box-shadow:0 8px 24px rgba(0,0,0,.18)'
    ].join(';');
    document.documentElement.appendChild(tip);
    setTimeout(function () { tip.remove(); }, 15000);
    console.warn('[rei 助手] 检测到平台异常提示，建议停止自动操作');
  }

  setInterval(check, 3000);
})();
`;

const MERGE_UI_MODULE = `
/* ================= ReTri 附加模块：单悬浮窗外壳 =================
 * 目标：页面上只留「ReTri · 网课助手」一个悬浮窗。
 *   1. 主窗（队列面板）出现后，把 OCS 设置窗口整窗隐藏（hidden）
 *   2. 主窗头部加「设置」按钮，点一下展开 OCS 设置层，再点收起
 *   3. 没有主窗的站点（如雨课堂）不隐藏，OCS 面板照常显示
 * 只调用原脚本公开的 methods，不读取、不修改它内部状态。
 */
(function () {
  'use strict';
  if (window.__reiShell) return;
  window.__reiShell = true;

  var userOpened = false;
  var autoHidden = false;
  var restored = false;
  var bootAt = Date.now();

  function getApi() {
    try {
      var ocs = window.OCS;
      return ocs && ocs.CommonProject && ocs.CommonProject.scripts &&
        ocs.CommonProject.scripts.render && ocs.CommonProject.scripts.render.methods;
    } catch (e) {
      return null;
    }
  }

  function addSettingsBtn() {
    var actions = document.querySelector('.mjn3-panel .mjn3-header-actions');
    if (!actions || actions.querySelector('#rei-settings-btn')) return;

    var btn = document.createElement('button');
    btn.id = 'rei-settings-btn';
    btn.className = 'mjn3-home-btn';
    btn.textContent = '设置';
    btn.title = '打开 / 收起助手设置';
    btn.style.background = '#fff';
    btn.style.color = '#E85D1F';
    btn.style.fontWeight = '700';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var api = getApi();
      if (!api) return;

      if (!userOpened) {
        if (typeof api.normal === 'function') api.normal();
        try {
          var s = window.OCS.CommonProject.scripts.settings;
          if (s && typeof api.pin === 'function') api.pin(s);
        } catch (err) { /* ignore */ }
        userOpened = true;
        autoHidden = false;
        btn.textContent = '收起';
      } else {
        if (typeof api.hidden === 'function') api.hidden();
        userOpened = false;
        autoHidden = true;
        btn.textContent = '设置';
      }
    });

    actions.insertBefore(btn, actions.firstChild);
  }

  function tick() {
    addSettingsBtn();
    var api = getApi();
    if (!api) return;

    var hasMain = !!document.getElementById('mjn3-panel');
    if (hasMain) {
      // 主窗存在且用户没主动打开设置 → 整窗隐藏 OCS（只调一次，避免反复写存储）
      if (!userOpened && !autoHidden && typeof api.hidden === 'function') {
        api.hidden();
        autoHidden = true;
      }
    } else if (!restored && Date.now() - bootAt > 4000) {
      // 本站点没有主窗（如雨课堂）：把可能残留的隐藏态恢复成可见，避免整页无 UI
      restored = true;
      if (!userOpened && typeof api.normal === 'function') api.normal();
    }
  }

  setInterval(tick, 1200);
  tick();
})();
`;

const PRINT_MODULE = `
/* ================= ReTri 附加模块：打印 / 存 PDF =================
 * 独立 IIFE，不读取、不修改上面任何代码。
 */
(function () {
  'use strict';
  if (window.__ruiPrintInstalled) return;
  window.__ruiPrintInstalled = true;
  /* 只在顶层 frame 挂按钮：学习通等平台视频页嵌套多层 iframe，
   * 每层都会执行本模块，不加守卫会出现多个「打印 / 存 PDF」按钮 */
  if (window !== window.top) return;

  var BRAND = 'linear-gradient(135deg,#FF8A3D,#FF5277)';
  var POS_KEY = 'rui_print_btn_pos';
  var CSS = '@media print{' +
    'button,input,select,textarea,nav,header,footer,aside,' +
    '[class*="countdown"],[class*="timer"],#rui-print-bar{display:none!important}' +
    'html,body{height:auto!important;overflow:visible!important;background:#fff!important}' +
    '*{overflow:visible!important;max-height:none!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}' +
    'img,canvas,svg,video{max-width:100%!important;height:auto!important;break-inside:avoid}' +
    'li,[class*="question"],[class*="problem"],[class*="TiMu"],.stem_answer{break-inside:avoid;page-break-inside:avoid}' +
    '@page{margin:12mm 10mm}}';

  function hideOwnUI() {
    var hidden = [];
    var btn = document.getElementById('rui-print-bar');
    if (btn) { hidden.push([btn, btn.style.display]); btn.style.display = 'none'; }
    var wrappers = document.querySelectorAll('container-element, .ocs-wrapper');
    for (var i = 0; i < wrappers.length; i++) {
      hidden.push([wrappers[i], wrappers[i].style.display]);
      wrappers[i].style.display = 'none';
    }
    return function () {
      hidden.forEach(function (pair) { pair[0].style.display = pair[1]; });
    };
  }

  function printPage() {
    var style = document.createElement('style');
    style.id = 'rui-print-style';
    style.textContent = CSS;
    document.head.appendChild(style);
    var restore = hideOwnUI();
    var cleanup = function () {
      var s = document.getElementById('rui-print-style');
      if (s) s.remove();
      restore();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function () { window.print(); setTimeout(cleanup, 3000); }, 80);
  }

  function mount() {
    if (!document.documentElement) return setTimeout(mount, 50);
    if (document.getElementById('rui-print-bar')) return;

    var btn = document.createElement('button');
    btn.id = 'rui-print-bar';
    btn.textContent = '打印 / 存 PDF';
    btn.title = '浏览器原生打印：背景图、跨域图、canvas 全部保留';
    btn.style.cssText = [
      'position:fixed', 'right:20px', 'bottom:100px', 'z-index:2147483647',
      'padding:9px 14px', 'border:0', 'border-radius:999px',
      'background:' + BRAND, 'color:#fff',
      'font:600 13px/1 -apple-system,"Microsoft YaHei",sans-serif',
      'box-shadow:0 6px 20px rgba(255,82,119,.4)',
      'cursor:pointer', 'user-select:none'
    ].join(';');

    try {
      var saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (saved && isFinite(saved.x) && isFinite(saved.y)) {
        btn.style.left = saved.x + 'px';
        btn.style.top = saved.y + 'px';
        btn.style.right = 'auto';
        btn.style.bottom = 'auto';
      }
    } catch (e) {}

    var dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    btn.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      dragging = true; moved = false;
      var r = btn.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      btn.style.left = Math.max(0, Math.min(window.innerWidth - btn.offsetWidth, ox + dx)) + 'px';
      btn.style.top = Math.max(0, Math.min(window.innerHeight - btn.offsetHeight, oy + dy)) + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      try {
        localStorage.setItem(POS_KEY, JSON.stringify({
          x: parseInt(btn.style.left, 10) || 0,
          y: parseInt(btn.style.top, 10) || 0
        }));
      } catch (e) {}
    });

    btn.addEventListener('click', function () {
      if (moved) { moved = false; return; }
      printPage();
    });

    document.documentElement.appendChild(btn);
  }

  window.__ruiPrint = printPage;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
`;

text = text + '\n' + MERGE_UI_MODULE + '\n' + SELFGUARD_MODULE + '\n' + PRINT_MODULE;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, text, 'utf8');

/* ---------------- 报告 ---------------- */
console.log('替换明细：');
for (const r of report) {
  console.log('  ' + (r.count > 0 ? '✓' : '·') + ' ' + r.label + '  (' + r.count + ')');
}

const kb = (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
console.log('\n输出：dist/rui-course-assistant.user.js  ' + kb + ' KB  v' + VERSION);
console.log('剩余 bobo91 引用：' + (text.split('bobo91').length - 1));
console.log('底座品牌残留(木金/mujin)：' + (text.split('木金').length - 1 + text.split('mujin').length - 1));
