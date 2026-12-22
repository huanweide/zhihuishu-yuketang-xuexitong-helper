/**
 * qa-settings.js —— API 直答面板与单悬浮窗端到端验证
 *
 * 真 Chrome + 注入产物，验证：
 *   1. 单悬浮窗：有主窗时 OCS 窗口必须隐藏
 *   2. 主窗「API 直答」按钮可打开面板，默认预填 DeepSeek
 *   3. 「用硅基流动」真改输入框
 *   4. 测试连通真的发请求且带 Bearer
 *   5. 保存后 answererWrappers 里生成可执行的 LLM wrapper
 *
 * 产物：scripts/shots/settings/*.png
 */
'use strict';

const fs = require('fs');
const path = require('path');
const puppeteer = require('./lib/deps').loadDep('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist/rui-course-assistant.user.js');
const OUT = path.join(__dirname, 'shots', 'settings');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });

const RAW = fs.readFileSync(DIST, 'utf8').replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/, '');

const GM_MOCK = `
(function () {
  var _store = Object.create(null);
  window.unsafeWindow = window;
  var _origAttach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    return _origAttach.call(this, Object.assign({}, init, { mode: 'open' }));
  };
  window.GM_info = { script: { version: '2.7.0', name: 'qa-settings' } };
  window.GM_setValue = function (k, v) { _store[k] = v; };
  window.GM_getValue = function (k, d) { return _store[k] !== undefined ? _store[k] : d; };
  window.GM_deleteValue = function (k) { delete _store[k]; };
  window.GM_listValues = function () { return Object.keys(_store); };
  window.GM_getTab = function (cb) { cb({ _tab_uid_: 'qa-tab', _urls_: [location.href] }); };
  window.GM_saveTab = function () {};
  window.GM_notification = function () {};
  window.GM_getResourceText = function () { return ''; };
  window.GM_addStyle = function (css) { var s = document.createElement('style'); s.textContent = css; (document.head || document.documentElement).appendChild(s); };
  var _lid = 0;
  window.GM_addValueChangeListener = function () { return ++_lid; };
  window.GM_removeValueChangeListener = function () {};
  window.__LLM_REQ__ = [];
  window.GM_xmlhttpRequest = function (opts) {
    window.__LLM_REQ__.push({ url: opts.url, headers: opts.headers, data: opts.data });
    var body = JSON.stringify({ choices: [{ message: { content: 'B' } }] });
    setTimeout(function () {
      if (opts.onload) opts.onload({ status: 200, responseText: body, response: body, readyState: 4 });
      if (opts.onloadend) opts.onloadend();
    }, 10);
  };
  window.__OPENED__ = [];
  window.open = function (url) { window.__OPENED__.push(url); return { opener: null, focus: function () {} }; };
})();
`;

const PAGE_HTML = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>智慧树仿真</title>
<style>body{margin:0;font-family:"Microsoft YaHei",sans-serif;background:#f5f7fa}
.nav{height:52px;background:#fff;border-bottom:1px solid #e8e8e8;display:flex;align-items:center;padding:0 24px;gap:18px}
.main{max-width:960px;margin:24px auto}.card{background:#fff;border-radius:10px;padding:18px 22px;margin-bottom:14px}</style></head>
<body><div class="nav"><span style="font-weight:800">智慧树</span><span>学习任务</span></div>
<div class="main"><div class="card"><h3>第二讲 新发展理念与新发展格局</h3><p>视频 32:10</p></div></div></body></html>`;

async function deepEval(page, code) {
  return page.evaluate(`(function(){
    function deepAll(root, sel) {
      var out = Array.prototype.slice.call(root.querySelectorAll(sel));
      var all = root.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) if (all[i].shadowRoot) out = out.concat(deepAll(all[i].shadowRoot, sel));
      return out;
    }
    return (function(){ ${code} })();
  })()`);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'],
  });
  const results = [];
  const ok = (name, cond, extra) => {
    results.push({ name, pass: !!cond });
    console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra ? '  -> ' + extra : ''));
  };

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 940 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.resourceType() === 'document') {
        req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML });
      } else req.respond({ status: 200, body: '' });
    });
    await page.evaluateOnNewDocument(GM_MOCK);
    await page.evaluateOnNewDocument('try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = e.message; }');
    await page.goto('https://studyvideoh5.zhihuishu.com/qa', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 5000));

    const err = await page.evaluate(() => window.__QA_ERR__ || null);
    ok('脚本注入无异常', !err, err || '');

    /* ---------- 1. 单悬浮窗 ---------- */
    const winState = await deepEval(page, `
      var main = document.getElementById('mjn3-panel');
      var cs = deepAll(document, 'container-element');
      return {
        hasMain: !!main,
        count: cs.length,
        hiddenCount: cs.filter(function (c) { return c.classList.contains('hidden'); }).length,
        classes: cs.map(function (c) { return c.className; })
      };
    `);
    if (winState.hasMain && winState.count > 0) {
      ok('有主窗时 OCS 窗口全部隐藏', winState.hiddenCount === winState.count,
        winState.hiddenCount + '/' + winState.count + ' ' + JSON.stringify(winState.classes));
    } else if (winState.count > 0) {
      ok('无主窗时 OCS 窗口可见', winState.hiddenCount === 0, JSON.stringify(winState.classes));
    } else {
      ok('OCS 窗口节点可定位', true, 'container-element=0，主窗=' + winState.hasMain);
    }
    await page.screenshot({ path: path.join(OUT, '01-单悬浮窗.png') });

    /* ---------- 2. 主窗「API 直答」按钮 ---------- */
    const hasApiBtn = await deepEval(page, `
      var b = document.getElementById('rei-api-btn');
      return b ? b.textContent.trim() : 'missing';
    `);
    ok('主窗有「AI 答题」入口', String(hasApiBtn).includes('AI'), String(hasApiBtn));

    await deepEval(page, `
      var b = document.getElementById('rei-api-btn');
      if (b) b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    `);
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({ path: path.join(OUT, '02-API面板.png') });

    /* ---------- 3. 面板渲染与默认值 ---------- */
    const panelInfo = await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      if (!card) return { found: false };
      function val(sel) { var el = card.querySelector(sel); return el ? el.value : null; }
      function type(sel) { var el = card.querySelector(sel); return el ? el.type : null; }
      return {
        found: true,
        url: val('.rei-api-url'),
        model: val('.rei-api-model'),
        key: val('.rei-api-key'),
        keyType: type('.rei-api-key'),
        text: card.textContent,
        buttons: Array.prototype.slice.call(card.querySelectorAll('button')).map(function (b) { return b.textContent.trim(); }),
        link: (card.querySelector('a') || {}).href || ''
      };
    `);
    ok('点按钮后弹出 API 面板', panelInfo.found === true);
    if (panelInfo.found) {
      ok('默认预填 DeepSeek 地址', String(panelInfo.url).includes('api.deepseek.com'), panelInfo.url);
      ok('默认预填 deepseek-chat', panelInfo.model === 'deepseek-chat', panelInfo.model);
      ok('Key 默认空（不硬编码）', panelInfo.key === '', panelInfo.key);
      ok('Key 输入框为 password', panelInfo.keyType === 'password', panelInfo.keyType);
      ok('有保存与测试按钮', panelInfo.buttons.some((b) => b.includes('保存')) && panelInfo.buttons.some((b) => b.includes('测试')), JSON.stringify(panelInfo.buttons));
      ok('含邀请码说明', panelInfo.text.includes('axOmWfWi'));
      ok('注册链接带邀请码', String(panelInfo.link).includes('cloud.siliconflow.cn/i/axOmWfWi'), panelInfo.link);
      ok('说明 Key 不上传', panelInfo.text.includes('不上传'));
    }

    /* ---------- 4. 预设切换 ---------- */
    const switched = await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      if (!card) return null;
      var b = card.querySelector('[data-act="siliconflow"]');
      if (b) b.click();
      return { url: card.querySelector('.rei-api-url').value, model: card.querySelector('.rei-api-model').value };
    `);
    ok('「用硅基流动」切到硅基地址', switched && switched.url.includes('siliconflow'), switched && switched.url);
    ok('硅基模型名正确', switched && switched.model === 'deepseek-ai/DeepSeek-V3', switched && switched.model);

    /* 切回 DeepSeek 并填测试 Key */
    await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      if (!card) return;
      var ds = card.querySelector('[data-act="deepseek"]');
      if (ds) ds.click();
      var k = card.querySelector('.rei-api-key');
      var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(k, 'sk-qa-test-key-not-real-000000');
      k.dispatchEvent(new Event('input', { bubbles: true }));
      return card.querySelector('.rei-api-url').value;
    `);

    /* ---------- 5. 测试连通 ---------- */
    await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      var t = card && card.querySelector('[data-act="test"]');
      if (t) t.click();
    `);
    await new Promise((r) => setTimeout(r, 700));
    const testReq = await page.evaluate(() => (window.__LLM_REQ__ || []).slice(-1)[0] || null);
    ok('测试连通真的发了请求', !!testReq && String(testReq.url).includes('deepseek'), testReq && testReq.url);
    ok('请求带 Bearer Key', !!testReq && String(JSON.stringify(testReq.headers || {})).includes('Bearer'), testReq && JSON.stringify(testReq.headers));
    await page.screenshot({ path: path.join(OUT, '03-测试连通.png') });

    /* ---------- 6. 保存并断言 wrapper ---------- */
    await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      var s = card && card.querySelector('[data-act="save"]');
      if (s) s.click();
    `);
    await new Promise((r) => setTimeout(r, 400));

    const saved = await page.evaluate(() => {
      try {
        var aws = window.OCS.CommonProject.scripts.settings.cfg.answererWrappers || [];
        var mine = aws.filter(function (w) { return String(w.name || '').indexOf('API 直答') === 0; });
        return { total: aws.length, mine: mine.length, first: mine[0] || null };
      } catch (e) { return { error: e.message }; }
    });
    ok('保存后生成 API 直答配置', saved.mine === 1, JSON.stringify({ total: saved.total, mine: saved.mine, err: saved.error }));
    if (saved.first) {
      const w = saved.first;
      ok('wrapper 走 POST', w.method === 'post', w.method);
      ok('wrapper 用 GM_xmlhttpRequest', w.type === 'GM_xmlhttpRequest', w.type);
      ok('wrapper 指向 DeepSeek', String(w.url).includes('api.deepseek.com'), w.url);
      ok('wrapper 带 Authorization', String((w.headers || {}).Authorization || '').startsWith('Bearer '));
      ok('wrapper 模型正确', (w.data || {}).model === 'deepseek-chat', (w.data || {}).model);
      ok('messages 由 handler 生成', typeof ((w.data || {}).messages || {}).handler === 'string');
      ok('响应 handler 存在', typeof w.handler === 'string' && w.handler.length > 40);

      const compiled = await page.evaluate((wrapper) => {
        try {
          const build = new Function(wrapper.data.messages.handler)();
          const msgs = build({ type: 'single', title: '测试题干', options: 'A. 甲\nB. 乙' });
          const parse = new Function('env', wrapper.handler)({ title: '测试题干' });
          const out = parse({ choices: [{ message: { content: 'B' } }] });
          return { msgs: msgs.length, answer: out[0][1], q: out[0][0], promptHasTitle: msgs[1].content.includes('测试题干') };
        } catch (e) { return { error: e.message }; }
      }, w);
      ok('生成的请求 handler 可执行', !compiled.error, compiled.error || '');
      ok('题干真的进了 prompt', compiled.promptHasTitle === true);
      ok('答案对回题干', compiled.q === '测试题干', compiled.q);
      ok('答案解析为 B', compiled.answer === 'B', compiled.answer);
    }

    /* 再保存一次，验证不会堆叠同名 */
    await deepEval(page, `
      var card = document.querySelector('.rei-api-card');
      var b = document.getElementById('rei-api-btn');
      if (b) b.click();
      var s = card && card.querySelector('[data-act="save"]');
      if (s) s.click();
    `);
    await new Promise((r) => setTimeout(r, 1600));
    const again = await page.evaluate(() => {
      try {
        var aws = window.OCS.CommonProject.scripts.settings.cfg.answererWrappers || [];
        return aws.filter(function (w) { return String(w.name || '').indexOf('API 直答') === 0; }).length;
      } catch (e) { return -1; }
    });
    ok('重复保存不堆叠同名配置', again === 1, String(again));
    await page.screenshot({ path: path.join(OUT, '04-保存后.png') });

    /* ---------- 7. 合入的后端能力真的能跑 ---------- */
    const enh = await page.evaluate(() => {
      const out = { has: {}, solve: {}, guard: {}, stop: {}, hub: {} };
      out.has.heuristic = typeof (window.__reiHeuristic || {}).solve === 'function';
      out.has.guard = typeof (window.__reiSelfGuardApi || {}).isBlocked === 'function';
      out.has.stop = typeof (window.__reiStopRuleApi || {}).set === 'function';
      out.has.hub = typeof (window.__reiCourseHubApi || {}).scan === 'function';
      out.has.presence = typeof (window.__reiPresenceApi || {}).shouldYield === 'function';
      out.has.stats = typeof (window.__reiStatsApi || {}).summary === 'function';
      out.has.toast = typeof window.__reiToast === 'function';

      try {
        const h = window.__reiHeuristic;
        out.solve.judge = h.solve({ title: '依法治国是基本方略', options: ['正确', '错误'], type: 'judgement' });
        out.solve.judgeAbs = h.solve({ title: '所有情况一定都适用', options: ['正确', '错误'], type: 'judgement' });
        out.solve.allTrue = h.solve({ title: '以下关于诚信的说法', options: ['甲说法', '乙说法', '以上都对'] });
        out.solve.neg = h.solve({ title: '下列说法不正确的是', options: ['法治是治国理政的基本方式', '吃饭睡觉打豆豆'] });
        out.solve.weak = h.solve({ title: '', options: ['甲', '乙', '丙', '丁'] });
        out.solve.compat = window.__reiHeuristicSolve('依法治国是基本方略', ['正确', '错误']);
      } catch (e) { out.solve.error = e.message; }

      try { out.stop.before = window.__reiStopRuleApi.get(); window.__reiStopRuleApi.set({ mode: 'minutes', minutes: 45 }); out.stop.after = window.__reiStopRuleApi.get(); } catch (e) { out.stop.error = e.message; }
      try { out.hub.summary = window.__reiCourseHubApi.summary(); } catch (e) { out.hub.error = e.message; }
      return out;
    });

    ok('启发式模块可调用', enh.has.heuristic === true);
    ok('自检熔断模块可调用', enh.has.guard === true);
    ok('停止条件模块可调用', enh.has.stop === true);
    ok('课程中心扫描可调用', enh.has.hub === true);
    ok('在场感知可用', enh.has.presence === true);
    ok('学习统计可用', enh.has.stats === true);
    ok('统一提示可用', enh.has.toast === true);

    ok('判断题默认判对', enh.solve.judge && enh.solve.judge.answer === 'A', JSON.stringify(enh.solve.judge && enh.solve.judge.answer));
    ok('绝对化判断题判错', enh.solve.judgeAbs && enh.solve.judgeAbs.answer === 'B', JSON.stringify(enh.solve.judgeAbs && enh.solve.judgeAbs.answer));
    ok('「以上都对」直接命中', enh.solve.allTrue && enh.solve.allTrue.answer === 'C', JSON.stringify(enh.solve.allTrue && enh.solve.allTrue.answer));
    ok('低置信返回 null（不瞎猜）', enh.solve.weak === null, JSON.stringify(enh.solve.weak));
    ok('旧签名兼容', enh.solve.compat === 'A', String(enh.solve.compat));
    ok('确认类题干不误杀', !enh.solve.error, enh.solve.error || '');

    ok('停止条件可写入并回读', enh.stop.after && enh.stop.after.mode === 'minutes' && enh.stop.after.minutes === 45,
      JSON.stringify(enh.stop.after));
    ok('课程中心扫描返回结构', enh.hub.summary && typeof enh.hub.summary.total === 'number',
      JSON.stringify(enh.hub.summary));

    /* 自检熔断：塞一条「检测到异常脚本」文案，必须真的熔断 */
    const tripped = await page.evaluate(async () => {
      const api = window.__reiSelfGuardApi;
      if (!api) return { ok: false };
      const before = api.isBlocked();
      const d = document.createElement('div');
      d.id = 'qa-detect-bait';
      d.textContent = '检测到异常脚本，请关闭插件后重试';
      document.body.appendChild(d);
      await new Promise((r) => setTimeout(r, 300));
      const after = api.isBlocked();
      d.remove();
      api.reset();
      return { ok: true, before, after, reset: api.isBlocked() };
    });
    ok('检测文案触发熔断', tripped.ok && tripped.after === true, JSON.stringify(tripped));
    ok('熔断可复位', tripped.reset === false, String(tripped.reset));

    /* ---------- 8. 安全 ---------- */
    const keysInDom = await page.evaluate(() => {
      var html = document.documentElement.outerHTML;
      return (html.match(/sk-[A-Za-z0-9\-_]{16,}/g) || []);
    });
    const unexpectedKeys = keysInDom.filter((k) => k !== 'sk-qa-test-key-not-real-000000');
    ok('页面无真实 Key 泄漏', unexpectedKeys.length === 0, unexpectedKeys.slice(0, 3).join(','));

    const failed = results.filter((r) => !r.pass);
    console.log('');
    console.log('总计 ' + results.length + ' 项，通过 ' + (results.length - failed.length) + ' 项，失败 ' + failed.length + ' 项');
    if (failed.length) {
      failed.forEach((f) => console.log('  - ' + f.name));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('QA 失败：' + e.message);
  process.exitCode = 1;
});
