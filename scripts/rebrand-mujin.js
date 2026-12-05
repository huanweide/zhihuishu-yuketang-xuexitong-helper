/**
 * rebrand-mujin.js —— 把木金网课助手原脚本完整复制，只换标识 + 追加我们的打印入口
 *
 * 原则：不改任何业务逻辑，不重构，不"优化"。
 *   1. 只替换 UserScript 头里的身份字段（name/namespace/version/description/author/链接）
 *   2. 文件末尾追加一个独立的「打印 / 存 PDF」悬浮按钮（原生实现，不碰原脚本）
 *   3. 其余 0.97 MB 代码原样保留
 *
 * 输出：dist/rui-mujin.user.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'packages/mujin/mujin-ocs.user.js');
const OUT = path.join(ROOT, 'dist/rui-mujin.user.js');

const HOME = 'https://github.com/huanweide/rui-course-assistant';
const RAW =
  'https://cdn.jsdelivr.net/gh/huanweide/rui-course-assistant@main/dist/rui-mujin.user.js';

let text = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');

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

header = setLine(header, 'name', 'Rui · 瑞的网课助手（全平台版）');
header = setLine(header, 'namespace', HOME);
header = setLine(header, 'version', '4.16.3-rui.1');
header = setLine(
  header,
  'description',
  '[Rui 整合] 全平台网课助手：超星 / 智慧树 / 知到 / 雨课堂 / 中国大学MOOC 等，自动看课、自动答题。内核：木金网课助手 4.16.3，逻辑原样保留。'
);
header = setLine(header, 'author', 'huanweide（原项目：木金）');
header = setLine(header, 'homepage', HOME);
header = setLine(header, 'source', HOME);
header = setLine(header, 'updateURL', RAW);
header = setLine(header, 'downloadURL', RAW);

text = text.replace(found[0], header);

/* ---------------- 追加：打印 / 存 PDF（独立，不碰原脚本） ---------------- */
const PRINT_MODULE = `
/* ================= Rui 附加模块：打印 / 存 PDF =================
 * 独立 IIFE，不读取、不修改上面任何代码。
 * 作用：一键把当前页面（考试卷 / 作业 / 课件）交给浏览器原生打印，
 *      背景图、跨域图、canvas 全部保留，另存为 PDF 即可。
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
    // OCS 悬浮窗容器（木金原版）
    var wrappers = document.querySelectorAll('container-element, .ocs-wrapper');
    for (var i = 0; i < wrappers.length; i++) {
      hidden.push([wrappers[i], wrappers[i].style.display]);
      wrappers[i].style.display = 'none';
    }
    return function () {
      hidden.forEach(function (pair) { pair[0].style.display = pair[1]; });
    };
  }

  function printPage(btn) {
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

    setTimeout(function () {
      window.print();
      setTimeout(cleanup, 3000);
    }, 80);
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
      printPage(btn);
    });

    document.documentElement.appendChild(btn);
  }

  window.__ruiPrint = function () { printPage(null); };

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

const kb = (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
console.log('✓ dist/rui-mujin.user.js  ' + kb + ' KB  v4.16.3-rui.1');
