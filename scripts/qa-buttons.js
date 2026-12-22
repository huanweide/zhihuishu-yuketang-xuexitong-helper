/**
 * qa-buttons.js —— 首页按钮「可运动」端到端验证
 *
 * 用真实 Chrome 打开仿真网课页，注入产物脚本，逐个点击截图里的按钮：
 *   - 顶部 5 个 tab（首页/看课/查题/设置/更新）
 *   - 顶部 3 个下拉（智慧树/设置/更多）
 *   - 首页 3 个平台按钮
 *   - 首页 4 个快捷访问按钮
 * 判据：点击后必须出现 message-element 面板内提示，或打开新标签页/弹窗。
 *
 * 产物：scripts/shots/buttons/*.png
 */
'use strict';

const fs = require('fs');
const path = require('path');
const puppeteer = require('./lib/deps').loadDep('puppeteer-core');

const DIST = path.join(__dirname, '..', 'dist', 'rui-course-assistant.user.js');
const OUT = path.join(__dirname, 'shots', 'buttons');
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
  window.GM_info = { script: { version: '2.4.0', name: 'qa-buttons' } };
  window.GM_setValue = function (k, v) { _store[k] = v; };
  window.GM_getValue = function (k, d) { return _store[k] !== undefined ? _store[k] : d; };
  window.GM_deleteValue = function (k) { delete _store[k]; };
  window.GM_listValues = function () { return Object.keys(_store); };
  window.GM_getTab = function (cb) { cb({ _tab_uid_: 'qa-tab', _urls_: [location.href] }); };
  window.GM_saveTab = function () {};
  window.GM_notification = function () {};
  window.GM_getResourceText = function () { return ''; };
  window.GM_addStyle = function (css) { var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); };
  var _lid = 0;
  window.GM_addValueChangeListener = function () { return ++_lid; };
  window.GM_removeValueChangeListener = function () {};
  window.GM_xmlhttpRequest = function (opts) {
    setTimeout(function () { if (opts.onload) opts.onload({ status: 200, responseText: '# 更新日志测试', response: '' }); }, 10);
  };
  /* 记录 window.open，验证快捷按钮是否指向不同目标 */
  window.__OPENED__ = [];
  var _origOpen = window.open;
  window.open = function (url) { window.__OPENED__.push(url); return { opener: null, focus: function () {} }; };
})();
`;

const PAGE_HTML = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>雨课堂仿真</title>
<style>body{margin:0;font-family:"Microsoft YaHei",sans-serif;background:#f5f7fa}
.nav{height:52px;background:#fff;border-bottom:1px solid #e8e8e8;display:flex;align-items:center;padding:0 24px;gap:18px}
.nav .logo{font-weight:800;font-size:17px}.nav .item{color:#666;font-size:14px}
.main{max-width:960px;margin:24px auto}.card{background:#fff;border-radius:10px;padding:18px 22px;margin-bottom:14px;box-shadow:0 1px 4px rgba(0,0,0,.06)}
.card h3{margin:0 0 8px;font-size:15px}.card p{margin:0;color:#888;font-size:13px}</style></head>
<body><div class="nav"><span class="logo">雨课堂</span><span class="item">首页</span><span class="item">课程</span></div>
<div class="main"><div class="card"><h3>第四节 文化自信与文化强国</h3><p>视频时长 45:12 · 已学习 32%</p></div>
<div class="card"><h3>单元测验 3</h3><p>10 题 · 截止 2026-12-20</p></div></div></body></html>`;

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
    results.push({ name, pass: !!cond, extra: extra || '' });
    console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra ? '  → ' + extra : ''));
  };

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.resourceType() === 'document') {
        req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML });
      } else req.respond({ status: 200, body: '' });
    });
    await page.evaluateOnNewDocument(GM_MOCK);
    await page.evaluateOnNewDocument('try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = e.message; }');
    await page.goto('https://www.yuketang.cn/v2/web/index', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 4000));

    const err = await page.evaluate(() => window.__QA_ERR__ || null);
    ok('脚本注入无异常', !err, err || '');

    // 切到首页 tab，确保看到快捷访问
    await deepEval(page, `
      var t = deepAll(document, '.script-panel-link').filter(function (a) { return a.textContent.indexOf('首页') >= 0; })[0];
      if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    `);
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(OUT, '01-首页-初始.png') });

    /* ---- 顶部 tab：存在的 tab 点击必须有反馈；平台无对应脚本的 tab 不该出现 ---- */
    const tabLabels = await deepEval(page, `
      return deepAll(document, '.script-panel-link').map(function (a) { return a.textContent.trim(); });
    `);
    ok('顶部 tab 已渲染', tabLabels.length >= 2, JSON.stringify(tabLabels));
    for (const label of tabLabels) {
      // message 有 2 秒自动消失，数数量会误判；清空后按文案断言
      await deepEval(page, `deepAll(document, 'message-element').forEach(function (m) { m.remove(); });`);
      await deepEval(page, `
        var t = deepAll(document, '.script-panel-link').filter(function (a) { return a.textContent.trim() === ${JSON.stringify(label)}; })[0];
        if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      `);
      await new Promise((r) => setTimeout(r, 500));
      const texts = await deepEval(page, `
        return deepAll(document, 'message-element').map(function (m) { return m.textContent || ''; }).join(' | ');
      `);
      ok('tab「' + label + '」点击有面板反馈', texts.includes('已切换到'), texts.slice(0, 60));
    }
    ok('无对应脚本的平台不显示空 tab', !tabLabels.includes('看课'), JSON.stringify(tabLabels));
    await page.screenshot({ path: path.join(OUT, '02-顶部tab反馈.png') });

    // 回到首页
    await deepEval(page, `
      var t = deepAll(document, '.script-panel-link').filter(function (a) { return a.textContent.indexOf('首页') >= 0; })[0];
      if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    `);
    await new Promise((r) => setTimeout(r, 900));

    /* ---- 顶部下拉：点击必须展开 + 加 tap-pulse class ---- */
    const ddBefore = await deepEval(page, 'return deepAll(document, "header-element .dropdown-content.show").length;');
    await deepEval(page, `
      var t = deepAll(document, 'header-element .dropdown-trigger-element')[0];
      if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    `);
    await new Promise((r) => setTimeout(r, 300));
    const ddAfter = await deepEval(page, `
      var t = deepAll(document, 'header-element .dropdown-trigger-element')[0];
      return { shown: deepAll(document, 'header-element .dropdown-content.show').length, pulse: t ? t.classList.contains('tap-pulse') : false };
    `);
    ok('下拉点击展开且有脉冲动画', ddAfter.shown > ddBefore && ddAfter.pulse, JSON.stringify(ddAfter));
    await page.screenshot({ path: path.join(OUT, '03-下拉点击脉冲.png') });

    // 关掉下拉
    await deepEval(page, `deepAll(document, 'header-element .dropdown-content').forEach(function(c){c.classList.remove('show');});`);

    /* ---- 首页平台按钮：点击必须弹 modal + message ---- */
    const platformBtns = await deepEval(page, `
      return deepAll(document, '.user-guide button').filter(function (b) {
        return /超星学习通|知到智慧树|雨课堂/.test(b.textContent);
      }).map(function (b) { return b.textContent.trim(); });
    `);
    ok('首页平台按钮存在', platformBtns.length >= 3, JSON.stringify(platformBtns));

    if (platformBtns.length) {
      const msgBefore = await deepEval(page, 'return deepAll(document, "message-element").length;');
      await deepEval(page, `
        var b = deepAll(document, '.user-guide button').filter(function (x) { return /超星学习通|知到智慧树|雨课堂/.test(x.textContent); })[0];
        if (b) b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      `);
      await new Promise((r) => setTimeout(r, 600));
      const modalShown = await deepEval(page, 'return deepAll(document, "modal-element").length > 0;');
      const msgAfter = await deepEval(page, 'return deepAll(document, "message-element").length;');
      ok('平台按钮点击有弹窗+反馈', modalShown && msgAfter > msgBefore, msgBefore + ' → ' + msgAfter);
      await page.screenshot({ path: path.join(OUT, '04-平台详情弹窗.png') });
      await deepEval(page, `
        deepAll(document, 'modal-element').forEach(function (m) { m.remove(); });
      `);
    }

    /* ---- 四个快捷访问按钮：目标互不相同 + 有反馈 ---- */
    const shortcuts = [
      ['使用须知', '已在新标签打开使用须知'],
      ['GitHub', '已在新标签打开 GitHub 仓库'],
      ['更新日志', '正在加载更新日志'],
      ['如何关闭脚本', '已打开关闭说明'],
    ];
    for (const [label, expect] of shortcuts) {
      await deepEval(page, `deepAll(document, 'message-element').forEach(function (m) { m.remove(); });`);
      await deepEval(page, `
        var b = deepAll(document, '.user-guide button').filter(function (x) { return x.textContent.indexOf(${JSON.stringify(label)}) >= 0; })[0];
        if (b) b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      `);
      await new Promise((r) => setTimeout(r, 500));
      const texts = await deepEval(page, `
        return deepAll(document, 'message-element').map(function (m) { return m.textContent || ''; }).join(' | ');
      `);
      ok('快捷按钮「' + label + '」点击有反馈', texts.includes(expect), texts.slice(0, 60));
      await page.screenshot({ path: path.join(OUT, '05-快捷-' + label.replace(/[^\u4e00-\u9fa5]/g, '') + '.png') });
      await deepEval(page, `deepAll(document, 'modal-element').forEach(function (m) { m.remove(); });`);
    }

    const opened = await page.evaluate(() => window.__OPENED__ || []);
    ok('快捷按钮打开了 2 个不同链接', opened.length === 2 && new Set(opened).size === 2, JSON.stringify(opened));
    await page.close();
  } catch (e) {
    console.error('QA 运行异常: ' + e.message + '\n' + e.stack);
  } finally {
    await browser.close();
  }

  const pass = results.filter((r) => r.pass).length;
  console.log('\n===== 按钮 E2E: ' + pass + '/' + results.length + ' PASS =====');
  process.exit(pass === results.length ? 0 : 1);
})();
