// ==UserScript==
// @name         Rui · 打印 / 存 PDF（全平台）
// @namespace    https://github.com/huanweide/rui-course-assistant
// @version      1.3.0
// @description  智慧树 / 学习通 / 雨课堂 / 学堂在线一键「打印 / 存 PDF」。走浏览器原生渲染，背景图、跨域图、canvas 全部保留。只读页面，不改答案、不交卷。
// @author       huanweide
// @license      MIT
// @match        *://*.zhihuishu.com/*
// @match        *://*.zhihuishu.cn/*
// @match        *://*.polymas.com/*
// @match        *://*.chaoxing.com/*
// @match        *://*.yuketang.cn/*
// @match        *://examination.xuetangx.com/*
// @match        *://*.xuetangx.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__ruiPrintInstalled) return;
  window.__ruiPrintInstalled = true;

  const BRAND = 'linear-gradient(135deg,#FF8A3D,#FF5277)';
  const POS_KEY = 'rui_print_btn_pos';

  /* ---------------- 打印样式 ---------------- */
  const PRINT_CSS = `
@media print {
  button, input, select, textarea,
  nav, header, footer, aside,
  [role="navigation"], [role="banner"], [role="complementary"],
  [class*="countdown"], [class*="timer"], [class*="progress-bar"],
  #rui-print-bar, #ykt-helper-toolbar, #ykt-helper-sentinel, #ykt-welcome, .ykt-panel {
    display: none !important;
  }

  html, body {
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
  }

  /* 展开所有滚动容器，否则只打印一屏 */
  * {
    overflow: visible !important;
    max-height: none !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  img, canvas, svg, video {
    max-width: 100% !important;
    height: auto !important;
    break-inside: avoid;
  }

  li, .question, [class*="question"], [class*="problem"], [class*="item"],
  [class*="TiMu"], .stem_answer {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  @page { margin: 12mm 10mm; }
}
`;

  /* ---------------- 打印前隐藏我们自己的悬浮层 ---------------- */
  function hideOurUI() {
    const hidden = [];
    const push = (el) => {
      if (!el) return;
      hidden.push([el, el.style.display]);
      el.style.display = 'none';
    };

    push(document.getElementById('rui-print-bar'));
    push(document.getElementById('ykt-helper-toolbar'));
    push(document.getElementById('ykt-helper-sentinel'));
    push(document.getElementById('ykt-welcome'));

    document.querySelectorAll('.ykt-panel, .wrap, .cxh-wrap').forEach(push);

    // 学习通面板跑在随机 id 的 shadow host 上，按「顶层 + 随机 id」识别
    Array.from(document.documentElement.children).forEach((el) => {
      if (el.id && /^x[a-z0-9]{5,8}$/.test(el.id)) push(el);
    });

    return () => {
      hidden.forEach(([el, d]) => {
        el.style.display = d;
      });
    };
  }

  /* ---------------- 打印（唯一主功能） ---------------- */
  function printPage(btn) {
    const style = document.createElement('style');
    style.id = 'rui-print-style';
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);

    const restoreUI = hideOurUI();

    const cleanup = () => {
      const s = document.getElementById('rui-print-style');
      if (s) s.remove();
      restoreUI();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 3000);
      if (btn) {
        const old = btn.textContent;
        btn.textContent = '在打印窗口选「另存为 PDF」';
        setTimeout(() => {
          btn.textContent = old;
        }, 2500);
      }
    }, 80);
  }

  /* ---------------- 取最高清图源 ---------------- */
  function bestSource(img) {
    const srcset = img.getAttribute('srcset') || img.getAttribute('data-srcset');
    if (srcset) {
      const list = srcset
        .split(',')
        .map((s) => {
          const parts = s.trim().split(/\s+/);
          return { url: parts[0], w: parseFloat(parts[1]) || 0 };
        })
        .filter((x) => x.url);
      list.sort((a, b) => b.w - a.w);
      if (list[0]) return list[0].url;
    }
    return (
      img.getAttribute('data-src') ||
      img.getAttribute('data-original') ||
      img.getAttribute('data-lazy-src') ||
      img.getAttribute('data-url') ||
      img.currentSrc ||
      img.getAttribute('src') ||
      ''
    );
  }

  async function inlineImages(cloneRoot) {
    const imgs = Array.from(cloneRoot.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        const src = bestSource(img);
        if (!src || src.startsWith('data:')) return;
        try {
          const abs = new URL(src, location.href).href;
          const resp = await fetch(abs, { credentials: 'include' });
          if (!resp.ok) return;
          const blob = await resp.blob();
          const b64 = await new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = () => resolve(null);
            fr.readAsDataURL(blob);
          });
          if (b64) img.setAttribute('src', b64);
          img.style.width = '';
          img.style.height = '';
          img.style.maxWidth = '100%';
          img.removeAttribute('width');
          img.removeAttribute('height');
        } catch (e) {
          /* 跨域失败保留原 URL */
        }
      })
    );
  }

  function inlineCanvas(cloneRoot) {
    const cloneCanvases = Array.from(cloneRoot.querySelectorAll('canvas'));
    const origCanvases = Array.from(document.querySelectorAll('canvas'));
    cloneCanvases.forEach((c, i) => {
      const orig = origCanvases[i];
      if (!orig) return;
      try {
        const dataUrl = orig.toDataURL('image/png');
        if (!dataUrl || dataUrl.length < 100) return;
        const img = document.createElement('img');
        img.src = dataUrl;
        img.style.maxWidth = '100%';
        c.replaceWith(img);
      } catch (e) {
        /* 被污染的画布导不出来 */
      }
    });
  }

  function collectCss() {
    const out = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) out.push(rule.cssText);
      } catch (e) {
        if (sheet.href) out.push('@import url("' + sheet.href + '");');
      }
    }
    return out.join('\n');
  }

  /* ---------------- HTML 备份（控制台调用） ---------------- */
  async function exportHtml() {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll('script, noscript, #rui-print-bar').forEach((el) => el.remove());

    const style = document.createElement('style');
    style.textContent = collectCss() + '\n' + PRINT_CSS;
    (clone.querySelector('head') || clone).appendChild(style);

    await inlineImages(clone);
    inlineCanvas(clone);

    const title =
      (document.querySelector('h1,h2,.exam-title,.title')?.textContent || '').trim() ||
      document.title ||
      '页面';
    const safeTitle = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
    const stamp = new Date().toISOString().slice(0, 10);

    const html = '<!doctype html>\n' + clone.outerHTML;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeTitle + '-' + stamp + '.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* ---------------- 悬浮按钮（可拖动、位置记忆） ---------------- */
  function mountButton() {
    if (!document.documentElement) return setTimeout(mountButton, 50);
    if (document.getElementById('rui-print-bar')) return;

    const btn = document.createElement('button');
    btn.id = 'rui-print-bar';
    btn.textContent = '打印 / 存 PDF';
    btn.title = '用浏览器原生打印：背景图、跨域图、canvas 全部保留\n（右键或控制台 __ruiExportHtml() 可存 HTML）';
    btn.style.cssText = [
      'position:fixed',
      'right:20px',
      'bottom:100px',
      'z-index:2147483647',
      'padding:9px 14px',
      'border:0',
      'border-radius:999px',
      'background:' + BRAND,
      'color:#fff',
      'font:600 13px/1 -apple-system,"Microsoft YaHei",sans-serif',
      'box-shadow:0 6px 20px rgba(255,82,119,.4)',
      'cursor:pointer',
      'user-select:none',
      'transition:transform .12s, box-shadow .12s',
    ].join(';');

    // 位置记忆
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        btn.style.left = saved.x + 'px';
        btn.style.top = saved.y + 'px';
        btn.style.right = 'auto';
        btn.style.bottom = 'auto';
      }
    } catch (e) { /* 忽略 */ }

    // 拖动
    let dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    btn.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      const r = btn.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      btn.style.left = Math.max(0, Math.min(window.innerWidth - btn.offsetWidth, ox + dx)) + 'px';
      btn.style.top = Math.max(0, Math.min(window.innerHeight - btn.offsetHeight, oy + dy)) + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      try {
        localStorage.setItem(POS_KEY, JSON.stringify({
          x: parseInt(btn.style.left, 10) || 0,
          y: parseInt(btn.style.top, 10) || 0,
        }));
      } catch (e) { /* 忽略 */ }
    });

    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'translateY(-1px)';
      btn.style.boxShadow = '0 8px 24px rgba(255,82,119,.5)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
      btn.style.boxShadow = '0 6px 20px rgba(255,82,119,.4)';
    });

    btn.addEventListener('click', () => {
      if (moved) { moved = false; return; }
      printPage(btn);
    });

    // 右键存 HTML
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      exportHtml();
    });

    document.documentElement.appendChild(btn);
  }

  // 控制台 API
  window.__ruiPrint = () => printPage(document.getElementById('rui-print-bar'));
  window.__ruiExportHtml = exportHtml;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton, { once: true });
  } else {
    mountButton();
  }
})();
