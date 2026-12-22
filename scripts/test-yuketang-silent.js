#!/usr/bin/env node
/**
 * test-yuketang-silent.js —— 旧 OCS 静默守护基线（v2.7.1 历史行为，v2.8.0 仍保留在 legacyBundle）
 * 注：v2.8.0 起雨课堂域名直接运行全量融合引擎；本测试继续守住旧 OCS 代码的静默基线，防止误改影响其它域名。
 *
 * 验收对象：dist/rui-course-assistant.user.js（用户真正安装的那份构建产物）
 * 验收契约（2026-12-20 用户真机反馈）：
 *   1. 无前端弹出：AI 学伴流程里不出现任何 $msg / $message 提示
 *   2. 无进度条设置 1：ai_watch / v2_watch 不再写 media.currentTime
 *   3. 不主动暂停：拟人节奏「暂停狗」整段停用，humanPause 默认 false 且写入也被锁死
 *   4. 不自行动作：不展开目录树（expand-icon）、不自动点下一节（next2.click）
 *   5. 只在暂停时续播：视频暂停 → 调 play() 继续；在播 → 一次都不碰；播完 → 安静退出
 *
 * 用法：node scripts/test-yuketang-silent.js   （退出码 0 = 全过）
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'rui-course-assistant.user.js');
const text = fs.readFileSync(DIST, 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? ' → ' + extra : '')); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 去掉注释再做断言：注释里解释「旧实现做过什么」不算行为 */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\r\n]*/g, '$1');

/** 从 start 处的 '{' 起做花括号配对，返回结束下标（含）。跳过字符串与注释。 */
function matchBrace(s, start) {
  let depth = 0, i = start;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch; i++;
      while (i < s.length) { if (s[i] === '\\') { i += 2; continue; } if (s[i] === q) break; i++; }
      i++; continue;
    }
    if (ch === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (ch === '/' && s[i + 1] === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i += 2; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return i; }
    i++;
  }
  throw new Error('unbalanced brace');
}
function extractFn(src, signature) {
  const at = src.indexOf(signature);
  if (at < 0) throw new Error('signature not found: ' + signature);
  const brace = src.indexOf('{', at + signature.length - 1);
  return src.slice(at, matchBrace(src, brace) + 1);
}

(async () => {
  console.log('\n=== 1. 构建产物静态断言（dist/rui-course-assistant.user.js） ===');
  const head = text.slice(0, text.indexOf('==/UserScript=='));
  ok('版本号已升到 2.8.0', /@version\s+2\.8\.0/.test(head));
  ok('名字仍是 ReTri 网课助手', /@name\s+.*网课助手/.test(head));

  // 1.1 暂停狗停用
  const hpAt = text.indexOf('window.__reiHumanPause = true;');
  ok('拟人暂停模块仍是幂等 IIFE', hpAt > 0);
  const hpEnd = text.indexOf('})();', hpAt);
  const hpBlock = text.slice(hpAt, hpEnd);
  ok('拟人暂停模块体内无 pause() 调用', !/pause\s*\(/.test(hpBlock));
  ok('拟人暂停模块体内无 setInterval（不再定时掷骰子）', !/setInterval/.test(hpBlock));
  ok('拟人暂停模块体内无 Math.random（不再随机）', !/Math\.random/.test(hpBlock));
  ok('统一配置默认 humanPause: false', /var cfg = \{ yieldToUser: true, humanPause: false \}/.test(text));
  ok('统一配置不再从存档恢复 humanPause', !/saved\.humanPause/.test(text));
  ok('__reiConfigSet 硬锁 humanPause', /if \(key === 'humanPause'\) \{ cfg\.humanPause = false; return false; \}/.test(text));

  // 1.2 AI 学伴脚本块
  const aiAt = text.indexOf('namespace: "yuketang.study.ai"');
  ok('AI 学伴脚本存在（namespace yuketang.study.ai）', aiAt > 0);
  const aiBlock = stripComments(text.slice(aiAt, text.indexOf('"font-decrypt"', aiAt)));
  ok('AI 学伴 oncomplete 不再展开目录树（expand-icon 点击已删）', !/expand-icon/.test(aiBlock));
  ok('AI 学伴 oncomplete 不再自动点下一节（next2.click 已删）', !/\.click\(\)/.test(aiBlock));
  ok('AI 学伴流程无 $msg 提示', !/\$msg\./.test(aiBlock));
  ok('AI 学伴流程无 lib.$message 弹出', !/\$message/.test(aiBlock));
  ok('AI 学伴流程不写 currentTime（无进度条设置 1）', !/currentTime/.test(aiBlock));
  ok('AI 学伴流程不调用 pause()', !/\.pause\s*\(/.test(aiBlock));
  ok('AI 学伴流程保留了持续监听定时器', /setInterval\(silentLoop, 2000\)/.test(aiBlock));

  // 1.3 v2_watch（雨课堂普通视频页）也不再 seek 回 1 秒
  const v2Fn = extractFn(text, 'async function v2_watch(options) {');
  ok('v2_watch 不再把进度拉回 1 秒', !/currentTime\s*=\s*1/.test(v2Fn));
  ok('v2_watch 不再弹「开始播放」', !/\$message\.info\("开始播放"\)/.test(v2Fn));

  console.log('\n=== 2. ai_watch 行为仿真（从构建产物里取出真函数运行） ===');
  const fnSrc = extractFn(text, 'async function ai_watch(options) {');
  const fnCode = stripComments(fnSrc);
  ok('ai_watch 函数体内无 currentTime 写入', !/currentTime\s*=/.test(fnCode));
  ok('ai_watch 函数体内无 pause() 调用', !/\.pause\s*\(/.test(fnCode));
  ok('ai_watch 函数体内无 message 弹出', !/\$message|\$msg/.test(fnSrc));
  ok('ai_watch 不再调 fixProcessBar', !/fixProcessBar/.test(fnCode));
  ok('ai_watch 保留发现暂停就 play()', /media\.play\(\)/.test(fnCode));

  function makeMedia(init) {
    const m = {
      paused: false, ended: false, isConnected: true, volume: 1, playbackRate: 1,
      currentTime: 120, playCalls: 0, pauseCalls: 0, ctWrites: 0,
      _listeners: {},
      addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
      removeEventListener(type, fn) { const a = this._listeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
      emit(type) { (this._listeners[type] || []).slice().forEach((fn) => fn()); },
      play() { this.playCalls++; this.paused = false; return Promise.resolve(); },
      pause() { this.pauseCalls++; this.paused = true; this.emit('pause'); },
      ...init,
    };
    Object.defineProperty(m, 'currentTime', {
      get() { return this._ct === undefined ? 120 : this._ct; },
      set(v) { this.ctWrites++; this._ct = v; }, enumerable: true, configurable: true,
    });
    return m;
  }
  const makeHarness = (media) => {
    const state = { study: { currentMedia: null } };
    const waitForElement = async () => media;
    const lib = { $message: { info() { throw new Error('不应弹 message'); }, warn() { throw new Error('不应弹 message'); }, error() { throw new Error('不应弹 message'); }, success() { throw new Error('不应弹 message'); } } };
    const factory = new Function('state', 'waitForElement', 'lib', 'return (' + fnSrc + ');');
    return { ai_watch: factory(state, waitForElement, lib), state };
  };

  // ---- A. 在播：一次都不碰 ----
  {
    const media = makeMedia({ paused: false });
    const h = makeHarness(media);
    const p = h.ai_watch({ volume: 0, playbackRate: 1 });
    await sleep(2300);
    ok('A1 在播时从不调用 play()', media.playCalls === 0, 'playCalls=' + media.playCalls);
    ok('A2 从不调用 pause()', media.pauseCalls === 0);
    ok('A3 从不写 currentTime（进度条不动）', media.ctWrites === 0, 'writes=' + media.ctWrites);
    ok('A4 进了 ai_watch 就记住当前媒体', h.state.study.currentMedia === media);
    ok('A5 只应用一次配置（音量 0）', media.volume === 0);
    ok('A6 还在监听中（Promise 未结算）', await Promise.race([p.then(() => false), sleep(30).then(() => true)]));

    // ---- B. 人为/平台造成暂停：续播 ----
    media.paused = true; // 模拟暂停（不触发 pause 事件，考轮询兜底）
    await sleep(1500);
    ok('B1 发现暂停后调用 play() 继续', media.playCalls === 1, 'playCalls=' + media.playCalls);
    ok('B2 续播后处于播放态', media.paused === false);
    ok('B3 续播不写 currentTime（不倒退不跳进度）', media.ctWrites === 0);
    await sleep(1200);
    ok('B4 恢复播放后不再重复调 play()', media.playCalls === 1, 'playCalls=' + media.playCalls);

    // ---- C. pause 事件触发也走同一条续播路径 ----
    media.pause(); // 调 pause() → paused=true → 发 pause 事件
    const callsAfterPause = media.playCalls;
    await sleep(1600);
    ok('C1 pause 事件后自动续播', media.playCalls === callsAfterPause + 1, 'playCalls=' + media.playCalls);
    ok('C2 脚本自身从未主动 pause()', media.pauseCalls === 1, '只有测试自己调的那一次，pauseCalls=' + media.pauseCalls);

    // ---- D. 播完：安静退出，不再 play ----
    media.ended = true; media.paused = true;
    const callsBeforeEnd = media.playCalls;
    const settled = await Promise.race([p.then(() => true), sleep(1500).then(() => false)]);
    ok('D1 视频播完后 Promise 结算', settled === true);
    await sleep(1200);
    ok('D2 播完后不再调用 play()', media.playCalls === callsBeforeEnd, 'playCalls=' + media.playCalls);
  }

  // ---- E. 换视频（元素移除）：结算并释放监听 ----
  {
    const media = makeMedia({ paused: false });
    const h = makeHarness(media);
    const p = h.ai_watch({ volume: 0, playbackRate: 1 });
    await sleep(300);
    media.isConnected = false;
    const settled = await Promise.race([p.then(() => true), sleep(1600).then(() => false)]);
    ok('E1 视频元素被移除后 Promise 结算', settled === true);
    ok('E2 结算后 pause 监听已移除', (media._listeners.pause || []).length === 0);
    media.paused = true;
    const before = media.playCalls;
    await sleep(1200);
    ok('E3 结算后不再对旧视频调 play()', media.playCalls === before);
  }

  console.log('\n==================================================');
  console.log('通过 ' + pass + ' / 失败 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
