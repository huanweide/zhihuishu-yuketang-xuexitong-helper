// src/index.js
import { installWSInterceptor } from './net/ws-interceptor.js';
import { installXHRInterceptor } from './net/xhr-interceptor.js';
import  './net/fetch-interceptor.js';
import { injectStyles } from './ui/styles.js';
import { installToolbar } from './ui/toolbar.js';
import { actions } from './state/actions.js';
import { ui } from './ui/ui-api.js'; 

// 图标全部改为 emoji 内联文本：不再依赖 cdnjs 的 Font Awesome。
// 国内网络下 cdnjs 经常超时，之前表现为「按钮在、图标空白」，看起来像没装上。

/**
 * 等 <body> 就绪再挂 UI。
 *
 * 本脚本以 document-start 运行（雨课堂必须在页面脚本前拦截 WebSocket / XHR），
 * 但那一刻 document.body 还是 null。原来直接 appendChild 会抛
 * "Cannot read properties of null (reading 'appendChild')"，
 * 导致整个 main 中断：面板、工具条、自动作答全都不执行 —— 表现就是「装了没反应」。
 */
function whenBodyReady(fn) {
  if (document.body) return fn();
  document.addEventListener('DOMContentLoaded', fn, { once: true });
}

(function main() {
  // 网络拦截必须第一时间装，不能等 DOM
  installWSInterceptor();
  installXHRInterceptor();

  whenBodyReady(() => {
    // 样式/图标
    injectStyles();

    // 挂 UI
    ui._mountAll?.();

    // 工具条
    installToolbar();

    // 自动作答轮询
    actions.startAutoAnswerLoop();

    // 课件/课堂加载
    actions.launchLessonHelper();
  });
})();

