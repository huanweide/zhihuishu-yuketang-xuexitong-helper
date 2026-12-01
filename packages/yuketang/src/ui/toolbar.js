// src/ui/toolbar.js
import { ui } from './ui-api.js';
import { yktWatch } from '../watch/ykt-watch.js';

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

export function installToolbar() {
  // 仅创建容器与按钮；具体面板之后用 HTML/Vue 接入
  const bar = document.createElement('div');
  bar.id = 'ykt-helper-toolbar';
  // 按语义分三组：看课 / 答题 / 系统。分隔线让 7 个图标不再糊成一排。
  bar.innerHTML = `
    <span id="ykt-btn-watch" class="btn" title="自动看课">▶</span>
    <span id="ykt-btn-bell" class="btn" title="习题提醒">🔔</span>
    <span id="ykt-btn-pres" class="btn" title="课件浏览">📊</span>
    <span class="sep"></span>
    <span id="ykt-btn-ai" class="btn" title="AI解答">🤖</span>
    <span id="ykt-btn-auto-answer" class="btn" title="自动作答">✨</span>
    <span class="sep"></span>
    <span id="ykt-btn-settings" class="btn" title="设置">⚙</span>
    <span id="ykt-btn-help" class="btn" title="使用教程">❓</span>
  `;
  document.body.appendChild(bar);
  enableDrag(bar);

  // 初始激活态
  if (ui.config.notifyProblems) bar.querySelector('#ykt-btn-bell')?.classList.add('active');
  ui.updateAutoAnswerBtn();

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
}