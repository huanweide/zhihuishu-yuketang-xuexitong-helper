/**
 * rebrand-mujin.js —— 木金 4.16.3 完整复制 + 品牌替换 + 商业入口清理
 *
 * 三层处理，全部是「字符串级替换」，不动任何函数结构：
 *   1. 头部：身份字段换成我们的；删除商业 @connect / @antifeature / @icon
 *   2. 文案：木金 / 官网 / 交流群 / 桌面软件 / 付费题库 → 换成我们的
 *   3. 网络：版本检查改本地返回（原接口无容错，失败会崩渲染）；
 *            更新日志改指向本仓库；仓库/字体 CDN 保留（功能依赖）
 *   4. 末尾追加独立「打印 / 存 PDF」按钮
 *
 * 输出：dist/rui-mujin.user.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'packages/mujin/mujin-ocs.user.js');
const OUT = path.join(ROOT, 'dist/rui-course-assistant.user.js');

const VERSION = '2.0.0';
const HOME = 'https://github.com/huanweide/rui-course-assistant';
const RAW =
  'https://cdn.jsdelivr.net/gh/huanweide/rui-course-assistant@main/dist/rui-course-assistant.user.js';

let text = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
const before = text.length;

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

header = setLine(header, 'name', 'Rui · 瑞的网课助手（全平台）');
header = setLine(header, 'namespace', HOME);
header = setLine(header, 'version', VERSION);
header = setLine(
  header,
  'description',
  '一个文件覆盖超星学习通 / 智慧树 / 知到 / 雨课堂 / 中国大学MOOC / 职教云 / 智慧职教 等 30+ 站点：自动看课、自动答题、断点续播、倍速静音。内置打印/存 PDF。'
);
header = setLine(header, 'author', 'huanweide（内核源自木金 4.16.3，MIT）');
header = setLine(header, 'homepage', HOME);
header = setLine(header, 'source', HOME);
header = setLine(header, 'updateURL', RAW);
header = setLine(header, 'downloadURL', RAW);

// 删除商业与追踪痕迹
header = dropLine(header, 'icon');
header = dropLine(header, 'antifeature');
for (const k of ['bobo91', 'enncy', 'icodef', 'zaizhexue']) {
  header = dropLine(header, 'connect');
}
// 上一行 dropLine 会删掉所有 connect，这里把非商业的补回来
const keepConnect = ['ocsjs.com', 'localhost', '127.0.0.1', '*'];
for (const c of keepConnect) {
  if (!header.includes('@connect ' + c) && !header.includes('@connect\t' + c)) {
    header = header.replace(
      '// ==/UserScript==',
      '// @connect' + ' '.repeat(9) + c + '\n// ==/UserScript=='
    );
  }
}

text = text.replace(found[0], header);

/* ---------------- 2. 文案与网络 ---------------- */
const report = [];

// 版本检查：原接口无容错，失败会中断「更新」页渲染 → 改为纯本地返回
const verRe =
  /return await request\("https:\/\/dati\.bobo91\.com\/ocs-version\.json\?t="\s*\+\s*Date\.now\(\),\s*\{\s*method:\s*"get",\s*type:\s*"GM_xmlhttpRequest"\s*\}\);/;
const verBefore = text;
text = text.replace(verRe, 'return { "last-version": "' + VERSION + '" };');
report.push({ label: '版本检查改本地', count: verBefore === text ? 0 : 1 });

const REPLACEMENTS = [
  // 更新日志指向本仓库
  [
    'https://cdn.ocsjs.com/articles/ocs/changelog.md?t=',
    'https://cdn.jsdelivr.net/gh/huanweide/rui-course-assistant@main/CHANGELOG.md?t=',
    '更新日志改本仓库',
  ],
  // 官网 / 桌面软件
  ['https://wk.bobo91.com', HOME, '官网链接'],
  ['"桌面软件"', '"GitHub"', '桌面软件按钮'],
  // 品牌字
  ['弹窗来自: 木金 ', '弹窗来自: Rui ', '弹窗署名'],
  ['// Copyright (c) 2026 木金. All rights reserved.', '// Copyright (c) 2026 huanweide. MIT License. 内核源自木金 4.16.3。', '版权声明'],
  ["'[木金队列v3]'", "'[Rui队列]'", '队列日志标签'],
  ["'木金课程队列'", "'Rui 课程队列'", '通知标题'],
  // 教程与按钮
  [
    '"有疑问请访问下方交流群，进群后带截图进行反馈。"',
    '"遇到问题请到 GitHub Issues 反馈，附上控制台日志。"',
    '教程反馈文案',
  ],
  ['"🗨️交流群"', '"🐙 GitHub"', '交流群按钮'],
  ['"🏡官网教程"', '"📖 使用须知"', '官网教程按钮'],
  ['<h3>木金网课助手强辅版</h3>', '<h3>Rui · 瑞的网课助手</h3>', '面板标题'],
  ["'木金网课助手有新版本'", "'Rui 网课助手有新版本'", '更新通知标题'],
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
/* ================= Rui 主题覆盖（仅观感，不改逻辑） ================= */
:host, :root {
	font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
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
.card {
	border-radius: 10px !important;
}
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

/* ---------------- 3. 末尾追加打印按钮 ---------------- */
const PRINT_MODULE = `
/* ================= Rui 附加模块：打印 / 存 PDF =================
 * 独立 IIFE，不读取、不修改上面任何代码。
 */
(function () {
  'use strict';
  if (window.__ruiPrintInstalled) return;
  window.__ruiPrintInstalled = true;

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

text = text + '\n' + PRINT_MODULE;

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
console.log('剩余 木金 引用：' + (text.split('木金').length - 1));
