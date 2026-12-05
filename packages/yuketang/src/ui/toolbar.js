// src/ui/toolbar.js
import { ui } from './ui-api.js';
import { yktWatch } from '../watch/ykt-watch.js';

/**
 * 内联 SVG 图标。
 *
 * 以前用 emoji，问题是不同系统的 emoji 字体覆盖不一样，
 * 7 个按钮里总有几个渲染成空白/方块，用户看到的就是「只有 4 个 UI」。
 * SVG 用 currentColor，尺寸和配色完全可控，不依赖任何字体。
 */
const SVG = {
  play:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  bell:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  slides:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/></svg>',
  ai:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M18 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>',
  wand:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/><path d="M4 20L14 10"/></svg>',
  gear:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  help:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 1 1 4.6 2.6c-.9.6-1.7 1.2-1.7 2.4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/></svg>',
};

/**
 * 首次进入的引导卡。
 *
 * 之前只有一排小图标，用户不知道能干什么，反馈「没有展开对象」。
 * 现在第一次进页面直接给一张说明卡，列清三个主要动作，点掉后不再出现。
 */
const WELCOME_KEY = 'ykt_welcome_seen_v2';

function showWelcome() {
  try {
    if (localStorage.getItem(WELCOME_KEY) === '1') return;
    if (document.getElementById('ykt-welcome')) return;
  } catch (e) {
    return;
  }

  const card = document.createElement('div');
  card.id = 'ykt-welcome';
  card.innerHTML = `
    <div class="ykt-welcome-head">
      <b>Rui · 雨课堂助手</b>
      <span class="ykt-welcome-x" data-close="1">×</span>
    </div>
    <p>左下角工具条有 7 个入口，最常用的三个：</p>
    <ul>
      <li><i class="ykt-welcome-ico">${SVG.play}</i><span><b>自动看课</b>：1.5× 静音，播完自动切下一个任务点</span></li>
      <li><i class="ykt-welcome-ico">${SVG.bell}</i><span><b>习题提醒</b>：新题出现时弹窗提示</span></li>
      <li><i class="ykt-welcome-ico">${SVG.ai}</i><span><b>AI 解答</b>：对当前题目问 AI</span></li>
    </ul>
    <div class="ykt-welcome-foot">
      <button type="button" data-ok="1">知道了，开始用</button>
    </div>
  `;
  document.body.appendChild(card);

  const close = () => {
    card.remove();
    try {
      localStorage.setItem(WELCOME_KEY, '1');
    } catch (e) { /* 忽略 */ }
  };
  card.querySelector('[data-ok]')?.addEventListener('click', close);
  card.querySelector('[data-close]')?.addEventListener('click', close);
}

export function installToolbar() {
  // 仅创建容器与按钮；具体面板之后用 HTML/Vue 接入
  const bar = document.createElement('div');
  bar.id = 'ykt-helper-toolbar';
  bar.innerHTML = `
    <span id="ykt-btn-watch" class="btn" title="自动看课：1.5× 静音，播完切下一节">${SVG.play}</span>
    <span id="ykt-btn-bell" class="btn" title="习题提醒：新题出现时弹窗">${SVG.bell}</span>
    <span id="ykt-btn-pres" class="btn" title="课件浏览：查看课件与题目">${SVG.slides}</span>
    <span class="sep"></span>
    <span id="ykt-btn-ai" class="btn" title="AI 解答：对当前题目问 AI">${SVG.ai}</span>
    <span id="ykt-btn-auto-answer" class="btn" title="自动作答：开关自动答题">${SVG.wand}</span>
    <span class="sep"></span>
    <span id="ykt-btn-settings" class="btn" title="设置：API 与作答参数">${SVG.gear}</span>
    <span id="ykt-btn-help" class="btn" title="使用教程">${SVG.help}</span>
  `;
  document.body.appendChild(bar);
  enableDrag(bar);

  // 初始激活态
  if (ui.config.notifyProblems) bar.querySelector('#ykt-btn-bell')?.classList.add('active');
  ui.updateAutoAnswerBtn();
  // 跨页续跑后按钮保持激活态
  if (yktWatch.isRunning()) bar.querySelector('#ykt-btn-watch')?.classList.add('active');

  // 自动看课：开/关（默认 1.5×、静音）
  bar.querySelector('#ykt-btn-watch')?.addEventListener('click', () => {
    const btn = bar.querySelector('#ykt-btn-watch');
    const running = yktWatch.toggle(1.5, true);
    btn.classList.toggle('active', running);
    ui.toast(`自动看课：${running ? '开（1.5× 静音）' : '关'}`);
  });

  // 事件绑定
  bar.querySelector('#ykt-btn-bell')?.addEventListener('click', () => {
    ui.config.notifyProblems = !ui.config.notifyProblems;
    ui.saveConfig();
    ui.toast(`习题提醒：${ui.config.notifyProblems ? '开' : '关'}`);
    bar.querySelector('#ykt-btn-bell')?.classList.toggle('active', ui.config.notifyProblems);
  });

  // 课件浏览按钮
  bar.querySelector('#ykt-btn-pres')?.addEventListener('click', () => {
    const btn = bar.querySelector('#ykt-btn-pres');
    const isActive = btn.classList.contains('active');
    ui.showPresentationPanel?.(!isActive);
    btn.classList.toggle('active', !isActive);
  });

  // AI按钮
  bar.querySelector('#ykt-btn-ai')?.addEventListener('click', () => {
    const btn = bar.querySelector('#ykt-btn-ai');
    const isActive = btn.classList.contains('active');
    ui.showAIPanel?.(!isActive);
    btn.classList.toggle('active', !isActive);
  });

  bar.querySelector('#ykt-btn-auto-answer')?.addEventListener('click', () => {
    ui.config.autoAnswer = !ui.config.autoAnswer;
    ui.saveConfig();
    ui.toast(`自动作答：${ui.config.autoAnswer ? '开' : '关'}`);
    ui.updateAutoAnswerBtn();
  });

  bar.querySelector('#ykt-btn-settings')?.addEventListener('click', () => {
    ui.toggleSettingsPanel?.();
  });

  bar.querySelector('#ykt-btn-help')?.addEventListener('click', () => {
    ui.toggleTutorialPanel?.();
  });

  // 首次进入给一次说明，避免「不知道这排按钮是干嘛的」
  setTimeout(showWelcome, 1200);
}

/**
 * 工具条拖动：按住空白处拖走，松手记住位置。
 * 点按钮时不触发拖动，避免拖动误触。
 */
function enableDrag(bar) {
  let dragging = false;
  let moved = false;
  let sx = 0, sy = 0, ox = 0, oy = 0;

  try {
    const saved = JSON.parse(localStorage.getItem('ykt_toolbar_pos') || 'null');
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      bar.style.left = saved.x + 'px';
      bar.style.top = saved.y + 'px';
      bar.style.bottom = 'auto';
    }
  } catch (e) { /* 忽略 */ }

  bar.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target && e.target.classList && e.target.classList.contains('btn')) return;
    dragging = true;
    moved = false;
    const r = bar.getBoundingClientRect();
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    bar.style.left = Math.max(0, Math.min(window.innerWidth - bar.offsetWidth, ox + dx)) + 'px';
    bar.style.top = Math.max(0, Math.min(window.innerHeight - bar.offsetHeight, oy + dy)) + 'px';
    bar.style.bottom = 'auto';
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    if (!moved) return;
    try {
      localStorage.setItem('ykt_toolbar_pos', JSON.stringify({
        x: parseInt(bar.style.left, 10) || 0,
        y: parseInt(bar.style.top, 10) || 0,
      }));
    } catch (e) { /* 忽略 */ }
  });
}
