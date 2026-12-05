// ==UserScript==
// @name         Rui · 试卷导出（学堂在线 / 雨课堂考试）
// @namespace    https://github.com/huanweide/rui-course-assistant
// @version      1.1.0
// @description  一键把考试页的题目、选项、图片完整导出为自包含 HTML，打开后 Ctrl+P 即可存 PDF。只读页面，不改答案、不交卷。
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

  /* ---------------- 悬浮按钮 ---------------- */
  function mountButton() {
    if (!document.documentElement) return setTimeout(mountButton, 50);

    const btn = document.createElement('div');
    btn.id = 'rui-exam-export-btn';
    btn.textContent = '导出试卷';
    btn.title = '把题目、选项、图片打包成 HTML，打开后 Ctrl+P 存 PDF';
    btn.style.cssText = [
      'position:fixed',
      'right:20px',
      'bottom:20px',
      'z-index:2147483647',
      'padding:9px 14px',
      'border-radius:999px',
      'background:' + BRAND,
      'color:#fff',
      'font:600 13px/1 -apple-system,"Microsoft YaHei",sans-serif',
      'box-shadow:0 6px 20px rgba(255,82,119,.4)',
      'cursor:pointer',
      'user-select:none',
      'transition:transform .12s, box-shadow .12s, opacity .2s',
    ].join(';');

    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'translateY(-1px)';
      btn.style.boxShadow = '0 8px 24px rgba(255,82,119,.5)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
      btn.style.boxShadow = '0 6px 20px rgba(255,82,119,.4)';
    });
    btn.addEventListener('click', () => exportExam(btn));

    document.documentElement.appendChild(btn);
  }

  /* ---------------- 取最高清图源 ---------------- */
  function bestSource(img) {
    // srcset 里挑最大的那一档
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
    // 懒加载属性优先于当前 src（src 往往只是占位小图）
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
          // 清掉固定宽高，让高清图按容器铺满，打印时不再被压成小图
          img.style.width = '';
          img.style.height = '';
          img.style.maxWidth = '100%';
          img.removeAttribute('width');
          img.removeAttribute('height');
        } catch (e) {
          /* 跨域失败就保留原 URL，打开时仍可联网加载 */
        }
      })
    );
  }

  /* ---------------- canvas 转图片（题目图常用 canvas 画） ---------------- */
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
        /* 被污染的画布导不出来，保持原样 */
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

  /* ---------------- 主流程 ---------------- */
  async function exportExam(btn) {
    const oldText = btn.textContent;
    btn.textContent = '正在打包…';
    btn.style.opacity = '.7';
    btn.style.pointerEvents = 'none';

    try {
      const clone = document.documentElement.cloneNode(true);

      // 去掉动态脚本、我们自己的按钮、可能的遮挡层
      clone
        .querySelectorAll('script, noscript, iframe, #rui-exam-export-btn')
        .forEach((el) => el.remove());

      // 内联样式（同源可读的直接展开，跨域退回 @import）
      const css = collectCss();
      const style = document.createElement('style');
      style.textContent = css + '\n' + PRINT_CSS;
      (clone.querySelector('head') || clone).appendChild(style);

      // 图片转 base64（优先高清源），canvas 转图片
      await inlineImages(clone);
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

  /* 打印时去掉无关元素 */
  const PRINT_CSS = `
@media print {
  button, .btn, nav, header .actions, footer, #rui-exam-export-btn { display: none !important; }
  body { background: #fff !important; }
  /* 不放大、不压扁，保留原始像素密度 */
  img { max-width: 100% !important; height: auto !important; image-rendering: auto; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

  // 控制台也可直接调用
  window.__ruiExportExam = () => exportExam(document.getElementById('rui-exam-export-btn') || { textContent: '', style: {} });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton, { once: true });
  } else {
    mountButton();
  }
})();
