/**
 * qa-yuketang-2.8.js —— 全量融合版真 Chrome 验收
 * 真产物注入 + iframe 暖橙学习台 + 模型配置/列表/保存/回填 + 清理/最小化/拖拽 + 宿主隔离。
 * 证据截图：docs/qa-screenshots-2.8.0；机器报告：同目录 report.json。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const puppeteer = require('./lib/deps').loadDep('puppeteer-core');
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist/rui-course-assistant.user.js');
const OUT = path.join(ROOT, 'docs/qa-screenshots-2.8.0');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const RAW = fs.readFileSync(DIST, 'utf8').replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/, '');
const QA_KEY = 'qa-fixture-key-not-real';
const GM_MOCK = [
'(function () {',
'  var _store = Object.create(null);',
'  window.__GM_STORE__ = _store;',
'  window.unsafeWindow = window;',
'  window.__SHADOW_HOSTS__ = [];',
'  var _origAttach = Element.prototype.attachShadow;',
"  Element.prototype.attachShadow = function (init) { window.__SHADOW_HOSTS__.push(this); return _origAttach.call(this, Object.assign({}, init, { mode: 'open' })); };",
'  window.__DIALOGS__ = [];',
'  window.alert = function (m) { window.__DIALOGS__.push(String(m)); };',
'  window.__OCR_CALLS__ = [];',
"  window.html2canvas = async function (el, opts) { window.__OCR_CALLS__.push({ lib: 'html2canvas', opts: opts }); return { mockCanvas: true }; };",
"  window.Tesseract = { recognize: async function (canvas, lang, opts) { window.__OCR_CALLS__.push({ lib: 'Tesseract', canvas: canvas, lang: lang, opts: opts }); if (opts && opts.logger) opts.logger({ status: 'recognizing text', progress: 0.5 }); return { data: { text: '1. 下列说法正确的是（ ） A. 甲 B. 乙' } }; } };",
"  window.GM_info = { script: { version: '2.8.0', name: 'qa-yuketang' } };",
'  window.GM_setValue = function (k, v) { _store[k] = v; };',
'  window.GM_getValue = function (k, d) { return _store[k] !== undefined ? _store[k] : d; };',
'  window.GM_deleteValue = function (k) { delete _store[k]; };',
'  window.GM_listValues = function () { return Object.keys(_store); };',
"  window.GM_getTab = function (cb) { cb({ _tab_uid_: 'qa-tab', _urls_: [location.href] }); };",
'  window.GM_saveTab = function () {};',
'  window.GM_notification = function () {};',
"  window.GM_getResourceText = function () { return ''; };",
"  window.GM_addStyle = function () {};",
'  var _lid = 0;',
'  window.GM_addValueChangeListener = function () { return ++_lid; };',
'  window.GM_removeValueChangeListener = function () {};',
'  window.__LLM_REQ__ = [];',
'  window.GM_xmlhttpRequest = function (opts) {',
'    window.__LLM_REQ__.push({ url: opts.url, method: opts.method, headers: opts.headers, data: opts.data });',
"    var isModels = /\\/models(?:\\?|$)/.test(opts.url);",
"    var body = isModels ? JSON.stringify({ data: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }] }) : JSON.stringify({ choices: [{ message: { content: '正确答案：A' } }] });",
'    setTimeout(function () {',
'      if (opts.onload) opts.onload({ status: 200, responseText: body, response: body, readyState: 4 });',
'      if (opts.onloadend) opts.onloadend();',
'    }, 10);',
'  };',
'})();'
].join('\n');
const PAGE_HTML = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>雨课堂仿真页 · ReTri QA</title><style>body{margin:0;font-family:"Microsoft YaHei",sans-serif;background:#F3F5F8;color:#334155}.nav{height:58px;background:#fff;border-bottom:1px solid #E6EAF0;display:flex;align-items:center;padding:0 28px;gap:20px}.nav b{color:#E2632B}.main{max-width:980px;margin:42px auto;padding:0 24px}.fixture{background:#fff;border:1px solid #E6EAF0;border-radius:16px;padding:24px 28px}.fixture h2{margin:0 0 8px;font-size:20px}.fixture p{margin:0;color:#8995A6;font-size:13px}</style></head><body><div class="nav"><b>雨课堂</b><span>课程学习</span><span style="color:#94A3B8">QA fixture · 非真实课程页面</span></div><div class="main"><div class="fixture"><h2>ReTri 雨课堂学习台 · 本地验收夹具</h2><p>这里只用于验证脚本注入后的悬浮工作台；课程内容与账号行为由后续模拟用例验证。</p></div></div></body></html>';

(async () => {
  const results = [], dialogs = [], pageErrors = [];
  const ok = (name, cond, extra) => { results.push({ name, pass: !!cond, extra: extra || '' }); console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra ? '  -> ' + extra : '')); };
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.setRequestInterception(true);
    page.on('request', (req) => { if (req.resourceType() === 'document') req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML }); else req.respond({ status: 200, body: '' }); });
    await page.evaluateOnNewDocument(GM_MOCK);
    await page.evaluateOnNewDocument('try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = e.message + " | " + e.stack; }');
    await page.goto('https://www.yuketang.cn/v2/web/index', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('#ykt-helper-iframe', { timeout: 8000 });
    await sleep(300);
    const iframeHandle = await page.$('#ykt-helper-iframe');
    const frame = await iframeHandle.contentFrame();
    await frame.waitForSelector('#n_button');

    console.log('\n=== 1. 宿主隔离与新引擎挂载 ===');
    const host = await page.evaluate(() => ({ err: window.__QA_ERR__ || null, engine: window.__RETRI_YKT_ENGINE__, shadowHosts: window.__SHADOW_HOSTS__.length, shadowInfo: window.__SHADOW_HOSTS__.map((el) => el.tagName + '#' + el.id), iframes: document.querySelectorAll('iframe').length, hasStart: typeof window.start === 'function' }));
    ok('产物在 document-start 注入无异常', !host.err, host.err || '');
    ok('新引擎版本标记为 2.8.0', host.engine === '2.8.0', String(host.engine));
    ok('仅出现一个 ReTri 学习台 iframe', host.iframes === 1, String(host.iframes));
    ok('旧 OCS 未在雨课堂域名启动（无 shadow 宿主）', host.shadowHosts === 0, host.shadowHosts + ' ' + host.shadowInfo.join(','));
    ok('页面桥接暴露 start()', host.hasStart);
    ok('启动至今无 pageerror', pageErrors.length === 0, pageErrors.join(' ; '));

    console.log('\n=== 2. 暖橙学习台初始屏与清晰步骤 ===');
    const ui = await frame.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
      return { brand: q('.rt-brand b').textContent, subtitle: q('.rt-brand small').textContent, steps: Array.from(document.querySelectorAll('.rt-step')).map((el) => el.innerText.replace(/\s+/g, ' ').trim()), hero: q('.rt-hero').innerText, buttons: Array.from(document.querySelectorAll('.n_footer button')).map((b) => ({ id: b.id, text: b.innerText.trim(), rect: r(b) })), header: getComputedStyle(q('#n_header')).backgroundImage, bodyBg: getComputedStyle(q('.n_body')).backgroundColor, footer: r(q('.n_footer')), body: r(q('.n_body')), vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth, footerOverflow: q('.n_footer').scrollWidth > q('.n_footer').clientWidth };
    });
    ok('标题为 ReTri 雨课堂学习台', ui.brand === 'ReTri 雨课堂学习台', ui.brand);
    ok('副标题说明三大能力', /自习连播/.test(ui.subtitle) && /OCR 刷题/.test(ui.subtitle) && /全流程任务/.test(ui.subtitle), ui.subtitle);
    ok('初始屏有三步指引（模型配置→开始学习→看日志）', ui.steps.length === 3 && /模型配置/.test(ui.steps[0]) && /开始学习/.test(ui.steps[1]) && /运行日志/.test(ui.steps[2]), ui.steps.join(' | '));
    ok('暖橙渐变头部', /rgb\(255, 153, 79\)/.test(ui.header) && /rgb\(255, 90, 69\)/.test(ui.header), ui.header);
    const visualButtons = ui.buttons.slice().sort((a, b) => a.rect.x - b.rect.x);
    ok('底栏视觉顺序：清除进度在左，模型配置 / 开始学习靠右', visualButtons.map((b) => b.text).join('|') === '清除进度|模型配置|开始学习', visualButtons.map((b) => b.id + '@' + b.rect.x).join(' '));
    ok('底栏完整可见且无横向溢出', ui.vw > 500 && ui.vh > 390 && !ui.overflowX && !ui.footerOverflow && ui.footer.y + ui.footer.h <= ui.vh, JSON.stringify({ vw: ui.vw, vh: ui.vh, footer: ui.footer }));
    ok('内容区与底栏分区明确', ui.body.h > 250 && ui.footer.h >= 40, ui.body.h + '/' + ui.footer.h);
    await iframeHandle.screenshot({ path: path.join(OUT, '01-学习台-初始三步.png') });
    await page.screenshot({ path: path.join(OUT, '02-全页-宿主仅一个新窗.png') });

    console.log('\n=== 3. 模型配置：预设、密钥输入、获取列表、保存 ===');
    await frame.click('#n_setting');
    await sleep(200);
    const cfg = await frame.evaluate(() => { const q = (s) => document.querySelector(s); return { display: getComputedStyle(q('#n_settings_panel')).display, provider: q('#ai_provider').value, url: q('#ai_url').value, readOnly: q('#ai_url').readOnly, urlBg: getComputedStyle(q('#ai_url')).backgroundColor, keyType: q('#ai_key').type, keyValue: q('#ai_key').value, model: q('#ai_model_select').value, options: Array.from(q('#ai_model_select').options).map((o) => o.value), overflow: q('#n_settings_panel').scrollHeight > q('#n_settings_panel').clientHeight + 1, panel: q('#n_settings_panel').getBoundingClientRect().toJSON() }; });
    ok('点「模型配置」打开暖色设置面板', cfg.display === 'block', cfg.display);
    ok('首次打开默认 DeepSeek', cfg.provider === 'deepseek', cfg.provider);
    ok('默认地址为官方补全接口', cfg.url === 'https://api.deepseek.com/v1/chat/completions', cfg.url);
    ok('预设地址只读且为暖底', cfg.readOnly === true && cfg.urlBg === 'rgb(255, 243, 234)', cfg.urlBg);
    ok('Key 输入框为 password 且默认空', cfg.keyType === 'password' && cfg.keyValue === '', cfg.keyType);
    ok('默认模型 deepseek-chat，可手动输入', cfg.model === 'deepseek-chat' && cfg.options.includes('__custom__'), cfg.options.join(','));
    ok('设置面板无纵向溢出（548×438 内完整显示）', !cfg.overflow, JSON.stringify({ top: Math.round(cfg.panel.top), bottom: Math.round(cfg.panel.bottom), h: Math.round(cfg.panel.height) }));
    await iframeHandle.screenshot({ path: path.join(OUT, '03-模型配置-默认DeepSeek.png') });
    await frame.click('#ai_key');
    await frame.type('#ai_key', QA_KEY);
    ok('API Key 用掩码输入（读取 type=password）', await frame.evaluate(() => document.querySelector('#ai_key').type === 'password'));
    await frame.click('#fetch_models_btn');
    await sleep(350);
    const models = await frame.evaluate(() => ({ options: Array.from(document.querySelector('#ai_model_select').options).map((o) => o.value), btn: document.querySelector('#fetch_models_btn').innerText, disabled: document.querySelector('#fetch_models_btn').disabled, logs: Array.from(document.querySelectorAll('#n_infoAlert li')).map((l) => l.innerText) }));
    const reqModel = await page.evaluate(() => { const r = window.__LLM_REQ__.slice(-1)[0] || {}; return { url: r.url, method: r.method, hasBearer: !!(r.headers && /^Bearer qa-fixture-key/.test(r.headers.Authorization || '')) }; });
    ok('「获取列表」走 GM_xmlhttpRequest GET /models', reqModel.method === 'GET' && reqModel.url === 'https://api.deepseek.com/v1/models', reqModel.method + ' ' + reqModel.url);
    ok('模型列表请求带 Bearer 鉴权', reqModel.hasBearer);
    ok('下拉框动态填入 deepseek-chat / deepseek-reasoner', models.options.includes('deepseek-chat') && models.options.includes('deepseek-reasoner'), models.options.join(','));
    ok('获取成功后按钮恢复且写成功日志', models.btn === '获取列表' && !models.disabled && models.logs.some((t) => t.includes('获取到 2 个模型')), models.btn);
    await frame.select('#ai_model_select', 'deepseek-reasoner');
    await frame.click('#save_settings');
    await sleep(200);
    const afterSave = await frame.evaluate(() => ({ display: getComputedStyle(document.querySelector('#n_settings_panel')).display, last: document.querySelector('#n_infoAlert li:last-child').innerText, lastClass: document.querySelector('#n_infoAlert li:last-child').className, time: document.querySelector('#n_infoAlert li:last-child').dataset.time }));
    ok('保存后关闭设置面板', afterSave.display === 'none', afterSave.display);
    ok('保存日志上屏且为绿色成功态', afterSave.last.includes('AI配置已保存') && afterSave.lastClass.includes('rt-success') && /\d{2}:\d{2}:\d{2}/.test(afterSave.time), afterSave.last + ' / ' + afterSave.time);
    const stored = await page.evaluate((expectedLength) => { const c = window.__GM_STORE__['ykt_ai_conf'] || {}; return { provider: c.provider, url: c.url, model: c.model, hasKey: typeof c.key === 'string' && c.key.length === expectedLength, gmSaved: !!c.provider, localSaved: !!localStorage.getItem('ykt_ai_conf') }; }, QA_KEY.length);
    ok('配置同时写入 GM 与 localStorage（仅返回布尔，不回显 Key）', stored.gmSaved && stored.localSaved && stored.provider === 'deepseek' && stored.model === 'deepseek-reasoner' && stored.hasKey, JSON.stringify(stored));
    await iframeHandle.screenshot({ path: path.join(OUT, '04-已保存-成功日志.png') });

    console.log('\n=== 4. 刷新回填、清理进度、提示、最小化、拖拽 ===');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ykt-helper-iframe', { timeout: 8000 });
    await sleep(300);
    const iframe2 = await page.$('#ykt-helper-iframe');
    const frame2 = await iframe2.contentFrame();
    await frame2.waitForSelector('#n_button');
    await frame2.click('#n_setting');
    await sleep(180);
    const restored = await frame2.evaluate(() => ({ provider: document.querySelector('#ai_provider').value, model: document.querySelector('#ai_model_select').value, url: document.querySelector('#ai_url').value, hasKey: document.querySelector('#ai_key').value.length > 0 }));
    ok('刷新后从本地配置回填 provider/model/url/key', restored.provider === 'deepseek' && restored.model === 'deepseek-reasoner' && restored.url.includes('api.deepseek.com') && restored.hasKey, JSON.stringify({ provider: restored.provider, model: restored.model, hasKey: restored.hasKey }));
    await frame2.click('#close_settings');

    await page.evaluate(() => { localStorage.setItem('[雨课堂脚本]刷课进度信息', JSON.stringify({ 'https://www.yuketang.cn/v2/web/index': { outside: 3, inside: 1 }, 'https://www.yuketang.cn/keep': { outside: 1, inside: 0 } })); localStorage.setItem('pro_lms_classCount', '4'); });
    await frame2.click('#n_clear');
    const cleared = await page.evaluate(() => { let p = {}; try { p = JSON.parse(localStorage.getItem('[雨课堂脚本]刷课进度信息') || '{}'); } catch (e) {} return { current: p['https://www.yuketang.cn/v2/web/index'], keep: p['https://www.yuketang.cn/keep'], classCount: localStorage.getItem('pro_lms_classCount') }; });
    ok('清除进度移除当前课程并清掉 pro_lms 集数', !cleared.current && cleared.classCount === null, JSON.stringify(cleared));
    ok('清理动作只触及当前课程进度（保留其它课程记录）', !!cleared.keep, JSON.stringify(cleared.keep || null));
    await frame2.click('#question');
    await sleep(80);
    const parentAlerts = await page.evaluate(() => window.__DIALOGS__.slice());
    ok('「?」给出三步操作说明', parentAlerts.some((m) => m.includes('使用顺序') && m.includes('模型配置') && m.includes('运行日志')), parentAlerts.slice(-1)[0] || '');

    const dragProbe = await frame2.evaluate(() => {
      const h = document.querySelector('#n_header');
      const fire = (target, type, x, y, extra) => target.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, screenX: x, screenY: y }, extra || {})));
      const btn = document.querySelector('#question');
      fire(btn, 'mousedown', 100, 100);
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, screenX: 170, screenY: 140 }));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, screenX: 170, screenY: 140 }));
      const afterTools = { left: document.querySelector('#ykt-helper-iframe'), parentLeft: window.frameElement.style.left, parentTop: window.frameElement.style.top };
      fire(h, 'mousedown', 100, 100);
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, screenX: 170, screenY: 140 }));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, screenX: 170, screenY: 140 }));
      return { afterToolsLeft: afterTools.parentLeft, afterToolsTop: afterTools.parentTop, afterDragLeft: window.frameElement.style.left, afterDragTop: window.frameElement.style.top, selectNone: document.body.style.userSelect };
    });
    ok('点工具区域不会误触发拖拽', dragProbe.afterToolsLeft === '32px' && dragProbe.afterToolsTop === '32px', JSON.stringify(dragProbe));
    ok('拖标题栏按位移移动悬浮窗 (+70,+40)', dragProbe.afterDragLeft === '102px' && dragProbe.afterDragTop === '72px', dragProbe.afterDragLeft + ',' + dragProbe.afterDragTop);
    ok('拖拽结束后释放文本选择锁定', dragProbe.selectNone === '');
    await frame2.evaluate(() => { window.frameElement.style.left = '32px'; window.frameElement.style.top = '32px'; });
    await frame2.click('#minimality');
    await sleep(150);
    const mini = await frame2.evaluate(() => ({ panel: getComputedStyle(document.querySelector('#n_panel')).display, mini: getComputedStyle(document.querySelector('#mini-basic')).display, miniText: document.querySelector('#mini-basic').innerText.replace(/\s+/g, ' ') }));
    const miniBox = await page.evaluate(() => { const f = document.querySelector('#ykt-helper-iframe'); return { w: f.style.width, h: f.style.height, ow: f.offsetWidth, oh: f.offsetHeight }; });
    ok('最小化变成 64×64 的 R RETRI 小标', mini.panel === 'none' && mini.mini === 'flex' && miniBox.ow === 64 && miniBox.oh === 64 && /R/.test(mini.miniText), JSON.stringify({ mini, miniBox }));
    await iframe2.screenshot({ path: path.join(OUT, '05-最小化-R-RETRI.png') });
    await frame2.click('#mini-basic');
    await sleep(150);
    const restoredBox = await page.evaluate(() => { const f = document.querySelector('#ykt-helper-iframe'); return { w: f.style.width, h: f.style.height, ow: f.offsetWidth, oh: f.offsetHeight }; });
    const afterRestore = await frame2.evaluate(() => ({ panel: getComputedStyle(document.querySelector('#n_panel')).display, mini: getComputedStyle(document.querySelector('#mini-basic')).display }));
    ok('点小标恢复 548×438 完整工作台', restoredBox.w === '548px' && restoredBox.h === '438px' && restoredBox.ow === 548 && restoredBox.oh === 438 && afterRestore.panel !== 'none' && afterRestore.mini === 'none', JSON.stringify({ restoredBox, afterRestore }));

    console.log('\n=== 5. 非学习页反馈与三家域名宿主白名单 ===');
    await page.evaluate(() => history.replaceState(null, '', '/qa/not-a-study-page'));
    await frame2.click('#n_button');
    await sleep(750); // 让日志区完成自动滚动，再取带警示日志的截图
    const invalid = await frame2.evaluate(() => ({ btn: document.querySelector('#n_button').innerText.trim(), logs: Array.from(document.querySelectorAll('#n_infoAlert li.rt-log')).map((l) => ({ text: l.innerText, cls: l.className })) }));
    ok('非学习页点开始会明确提示网址不匹配', invalid.logs.some((l) => l.text.includes('这不是刷课的页面')) && invalid.logs.some((l) => l.text.includes('v2/web')), invalid.logs.slice(-1)[0].text);
    ok('不匹配后按钮复位「开始学习」且提醒日志为橙色警示', invalid.btn === '开始学习' && invalid.logs.some((l) => l.text.includes('这不是刷课的页面') && l.cls.includes('rt-warn')), invalid.btn + ' / ' + invalid.logs.slice(-1)[0].cls);
    await iframe2.screenshot({ path: path.join(OUT, '06-运行日志-不匹配提示.png') });
    ok('整个真实交互过程无未捕获 pageerror', pageErrors.length === 0, pageErrors.join(' ; '));

    for (const url of ['https://www.gdufemooc.cn/v2/web/index', 'https://www.xuetangx.com/qa']) {
      const p = await browser.newPage();
      await p.setViewport({ width: 1280, height: 820 });
      await p.setRequestInterception(true);
      p.on('request', (req) => { if (req.resourceType() === 'document') req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML }); else req.respond({ status: 200, body: '' }); });
      await p.evaluateOnNewDocument(GM_MOCK);
      await p.evaluateOnNewDocument('try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = e.message; }');
      await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForSelector('#ykt-helper-iframe', { timeout: 8000 });
      await sleep(220);
      const h = await p.evaluate(() => ({ engine: window.__RETRI_YKT_ENGINE__, err: window.__QA_ERR__ || null, shadows: window.__SHADOW_HOSTS__.length, frames: document.querySelectorAll('iframe').length }));
      ok('新引擎接管 ' + new URL(url).hostname, h.engine === '2.8.0' && !h.err && h.shadows === 0 && h.frames === 1, JSON.stringify(h));
      await p.close();
    }
  } catch (e) {
    ok('验收脚本完成（无异常中断）', false, e.stack || String(e));
  } finally {
    if (browser) await browser.close();
  }
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  console.log('\n合计 ' + results.length + ' 项：通过 ' + passed + '，失败 ' + failed);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), version: '2.8.0', passed, failed, results, dialogs }, null, 2));
  process.exit(failed ? 1 : 0);
})();
