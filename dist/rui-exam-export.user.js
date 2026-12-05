// ==UserScript==
// @name         Rui · 试卷导出（学堂在线 / 雨课堂考试）
// @namespace    https://github.com/huanweide/rui-course-assistant
// @version      1.2.0
// @description  考试页一键「打印 / 存 PDF」或「存 HTML」。打印走浏览器原生渲染，背景图、跨域图、canvas 全部保留，不再有图片丢失问题。只读页面，不改答案、不交卷。
// @author       huanweide
// @license      MIT
// @match        *://examination.xuetangx.com/*
// @match        *://*.xuetangx.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__ruiExamExportInstalled) return;
  window.__ruiExamExportInstalled = true;

  const BRAND = 'linear-gradient(135deg,#FF8A3D,#FF5277)';

  /* ---------------- 打印样式：隐藏交互层，展开滚动区 ---------------- */
  const PRINT_CSS = `
@media print {
  button, input, select, textarea, iframe,
  nav, header, footer, aside,
  [role="navigation"], [role="banner"], [role="complementary"],
  [class*="nav"], [class*="sidebar"], [class*="toolbar"],
  [class*="countdown"], [class*="timer"], [class*="progress-bar"],
  #rui-exam-export-bar, #ykt-helper-toolbar, #ykt-helper-sentinel, .ykt-panel {
    display: none !important;
  }

  html, body {
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
  }

  /* 所有滚动容器展开，否则只打印一屏 */
  * {
    overflow: visible !important;
    max-height: none !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  /* 图片 / 画布 / 公式完整显示 */
  img, canvas, svg, video {
    max-width: 100% !important;
    height: auto !important;
    break-inside: avoid;
  }

  /* 题目不跨页断开 */
  li, .question, [class*="question"], [class*="problem"], [class*="item"] {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  /* 打印页边距 */
  @page { margin: 12mm 10mm; }
}
`;

  /* ---------------- 打印（主路径） ---------------- */
  function printPage(btn) {
    const style = document.createElement('style');
    style.id = 'rui-print-style';
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);

    const cleanup = () => {
      const s = document.getElementById('rui-print-style');
      if (s) s.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    // 等样式生效再唤起打印
    setTimeout(() => {
      window.print();
      // 部分浏览器不触发 afterprint，兜底清理
      setTimeout(cleanup, 3000);
      if (btn) {
        btn.textContent = '在打印窗口选「另存为 PDF」';
        setTimeout(() => {
          btn.textContent = '打印 / 存 PDF';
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

  /* ---------------- 图片转 base64 ---------------- */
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

  /* ---------------- 背景图转 base64 ---------------- */
  async function inlineBackgrounds(cloneRoot) {
    // 给原 DOM 打临时索引，克隆后按索引找回原元素读 computedStyle
    const originals = Array.from(document.querySelectorAll('*'));
    originals.forEach((el, i) => el.setAttribute('data-rui-idx', String(i)));

    const cloneEls = Array.from(cloneRoot.querySelectorAll('[data-rui-idx]'));
    const jobs = [];

    for (const el of cloneEls) {
      const idx = Number(el.getAttribute('data-rui-idx'));
      el.removeAttribute('data-rui-idx');
      const orig = originals[idx];
      if (!orig) continue;

      let bg = '';
      try {
        bg = getComputedStyle(orig).backgroundImage || '';
      } catch (e) {
        continue;
      }
      if (!bg || bg === 'none' || bg.indexOf('url(') === -1) continue;

      const urls = [];
      bg.replace(/url\(["']?([^"')]+)["']?\)/g, (m, u) => {
        urls.push(u);
        return m;
      });
      if (!urls.length) continue;

      jobs.push(
        (async () => {
          let newBg = bg;
          for (const u of urls) {
            if (!u || u.startsWith('data:')) continue;
            try {
              const abs = new URL(u, location.href).href;
              const resp = await fetch(abs, { credentials: 'include' });
              if (!resp.ok) continue;
              const blob = await resp.blob();
              const b64 = await new Promise((resolve) => {
                const fr = new FileReader();
                fr.onload = () => resolve(fr.result);
                fr.onerror = () => resolve(null);
                fr.readAsDataURL(blob);
              });
              if (b64) newBg = newBg.split(u).join(b64);
            } catch (e) {
              /* 忽略单张 */
            }
          }
          if (newBg !== bg) el.style.backgroundImage = newBg;
        })()
      );
    }

    await Promise.all(jobs);

    // 清理原 DOM 上的临时属性
    originals.forEach((el) => el.removeAttribute('data-rui-idx'));
  }

  /* ---------------- canvas 转图片 ---------------- */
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

  /* ---------------- 内联样式 ---------------- */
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

  /* ---------------- 导出 HTML（备份用） ---------------- */
  async function exportExam(btn) {
    const oldText = btn.textContent;
    btn.textContent = '正在打包…';
    btn.style.opacity = '.7';
    btn.style.pointerEvents = 'none';

    try {
      const clone = document.documentElement.cloneNode(true);
      clone
        .querySelectorAll('script, noscript, #rui-exam-export-bar')
        .forEach((el) => el.remove());

      const css = collectCss();
      const style = document.createElement('style');
      style.textContent = css + '\n' + PRINT_CSS;
      (clone.querySelector('head') || clone).appendChild(style);

      await inlineImages(clone);
      await inlineBackgrounds(clone);
      inlineCanvas(clone);

      const title =
        (document.querySelector('h1,h2,.exam-title,.title')?.textContent || '').trim() ||
        document.title ||
        '试卷';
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

      btn.textContent = '已导出';
      setTimeout(() => {
        btn.textContent = oldText;
      }, 2000);
    } catch (e) {
      console.error('[Rui 试卷导出] 失败：', e);
      btn.textContent = '导出失败，看控制台';
      setTimeout(() => {
        btn.textContent = oldText;
      }, 2500);
    } finally {
      btn.style.opacity = '';
      btn.style.pointerEvents = '';
    }
  }

  /* ---------------- 按钮组 ---------------- */
  function mountButtons() {
    if (!document.documentElement) return setTimeout(mountButtons, 50);
    if (document.getElementById('rui-exam-export-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'rui-exam-export-bar';
    bar.style.cssText = [
      'position:fixed',
      'right:20px',
      'bottom:20px',
      'z-index:2147483647',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
      'align-items:flex-end',
    ].join(';');

    const base = [
      'padding:9px 14px',
      'border-radius:999px',
      'border:0',
      'font:600 13px/1 -apple-system,"Microsoft YaHei",sans-serif',
      'cursor:pointer',
      'user-select:none',
      'transition:transform .12s, box-shadow .12s, opacity .2s',
    ].join(';');

    const printBtn = document.createElement('button');
    printBtn.textContent = '打印 / 存 PDF';
    printBtn.title = '用浏览器原生打印，背景图与跨域图都不会丢';
    printBtn.style.cssText =
      base +
      ';background:' + BRAND + ';color:#fff;box-shadow:0 6px 20px rgba(255,82,119,.4)';

    const htmlBtn = document.createElement('button');
    htmlBtn.textContent = '存 HTML';
    htmlBtn.title = '把当前页面打包成单个 HTML 文件（图片尽量内联）';
    htmlBtn.style.cssText =
      base + ';background:#fff;color:#5F5E5A;border:1px solid rgba(0,0,0,.15);box-shadow:0 2px 10px rgba(0,0,0,.1)';

    [printBtn, htmlBtn].forEach((b) => {
      b.addEventListener('mouseenter', () => {
        b.style.transform = 'translateY(-1px)';
      });
      b.addEventListener('mouseleave', () => {
        b.style.transform = '';
      });
    });

    printBtn.addEventListener('click', () => printPage(printBtn));
    htmlBtn.addEventListener('click', () => exportExam(htmlBtn));

    bar.appendChild(printBtn);
    bar.appendChild(htmlBtn);
    document.documentElement.appendChild(bar);
  }

  // 控制台快捷调用
  window.__ruiPrintExam = () => printPage(null);
  window.__ruiExportExam = () => exportExam(document.createElement('button'));

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButtons, { once: true });
  } else {
    mountButtons();
  }
})();
