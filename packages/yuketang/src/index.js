// src/index.js
import { installWSInterceptor } from './net/ws-interceptor.js';
import { installXHRInterceptor } from './net/xhr-interceptor.js';
import  './net/fetch-interceptor.js';
import { injectStyles } from './ui/styles.js';
import { installToolbar } from './ui/toolbar.js';
import { actions } from './state/actions.js';
import { ui } from './ui/ui-api.js';
import { yktWatch } from './watch/ykt-watch.js';

/**
 * 每个模块独立 try/catch。
 *
 * 之前是一串裸调用：任何一个模块在新版页面上抛错，后面的模块就全不执行，
 * 用户看到的结果是「什么都没有」。现在失败只影响自己，并且留一条 ERR 日志方便定位。
 */
function safe(tag, fn) {
  try {
    return fn();
  } catch (e) {
    try {
      console.error('[雨课堂助手][ERR] ' + tag + ' 异常：', e);
    } catch (_) { /* 忽略 */ }
    return null;
  }
}

/**
 * 等 <body> 就绪再挂 UI。
 *
 * 本脚本以 document-start 运行（雨课堂必须在页面脚本前拦截 WebSocket / XHR），
 * 但那一刻 document.body 还是 null。直接 appendChild 会抛
 * "Cannot read properties of null (reading 'appendChild')"，整个初始化随之中断。
 */
function whenBodyReady(fn) {
  if (document.body) return fn();
  document.addEventListener('DOMContentLoaded', fn, { once: true });
}

/**
 * 存活哨兵：脚本一执行就在 <html> 上挂一个「瑞」小球。
 *
 * 不依赖 body、不依赖任何模块，因此哪怕 UI 层全崩它也能显示。
 *  - 完整工具条挂载成功：小球自动淡出；
 *  - 8 秒后仍没挂上：小球变红显示「!」，说明是 UI 层失败，按 F12 看 ERR 日志。
 * 这样「脚本有没有注入」和「UI 有没有挂上」是两件可以分开确认的事。
 */
function mountSentinel() {
  // document-start 的最早阶段连 <html> 都可能还没创建，短重试几次再放弃
  let tries = 0;
  const attempt = () => {
    tries++;
    if (!document.documentElement) {
      if (tries < 20) setTimeout(attempt, 50);
      return;
    }
    buildSentinel();
  };
  attempt();
}

function buildSentinel() {
  try {
    const host = document.documentElement;
    if (!host) return;

    const el = document.createElement('div');
    el.id = 'ykt-helper-sentinel';
    el.textContent = '瑞';
    el.title = 'Rui 网课助手已加载，正在初始化面板…';
    el.style.cssText = [
      'position:fixed',
      'left:14px',
      'bottom:62px',
      'z-index:2147483647',
      'width:34px',
      'height:34px',
      'border-radius:999px',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'font:600 14px/1 -apple-system,"Microsoft YaHei",sans-serif',
      'color:#fff',
      'background:linear-gradient(135deg,#FF8A3D,#FF5277)',
      'box-shadow:0 4px 14px rgba(255,82,119,.4)',
      'cursor:default',
      'user-select:none',
      'transition:opacity .2s',
    ].join(';');
    host.appendChild(el);

    // 工具条出现后自动退场
    const timer = setInterval(() => {
      const bar = document.getElementById('ykt-helper-toolbar');
      if (bar) {
        clearInterval(timer);
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 220);
      }
    }, 500);

    // 8 秒仍未挂上完整 UI：转成故障提示
    setTimeout(() => {
      if (!document.getElementById('ykt-helper-sentinel')) return;
      clearInterval(timer);
      el.textContent = '!';
      el.title = '面板没能挂载，按 F12 查看 [雨课堂助手][ERR] 日志';
      el.style.background = 'linear-gradient(135deg,#A32D2D,#7a1f1f)';
    }, 8000);

    console.log('%c[Rui 网课助手] 雨课堂版已注入', 'color:#FF5277;font-weight:700');
  } catch (e) {
    /* 哨兵本身失败也不能影响主流程 */
  }
}

(function main() {
  mountSentinel();

  // 网络拦截必须第一时间装，不能等 DOM
  safe('WebSocket 拦截', installWSInterceptor);
  safe('XHR 拦截', installXHRInterceptor);

  whenBodyReady(() => {
    safe('样式注入', injectStyles);
    safe('面板挂载', () => ui._mountAll?.());
    safe('工具条', installToolbar);
    safe('自动作答轮询', () => actions.startAutoAnswerLoop());
    safe('课堂加载', () => actions.launchLessonHelper());
    // 跨页续跑：上次开着自动看课，导航到新页面后自动接上（木金同款机制）
    safe('看课续跑', () => yktWatch.resumeIfNeeded());
  });
})();
