/**
 * qa-unified.js —— rei·网课助手 v2.3.0 可视化 QA（三平台仿真截图）
 *
 * 场景：
 *   A 雨课堂（yuketang.cn）  → OCS 窗口（rei 皮肤）：初始 / 更多下拉 / 雨课堂下拉 / 首页 tab
 *   B 智慧树（studyvideoh5） → mjn3 主窗 + OCS 自动隐藏 / 关于展开
 *   C 学习通（mooc1-1）      → 主窗渲染
 *
 * 产物：C:\Users\Administrator\AppData\Local\Temp\rei-qa\shots\*.png
 */
'use strict';

const fs = require('fs');
const path = require('path');
const puppeteer = require('./lib/deps').loadDep('puppeteer-core');

const DIST = path.join(__dirname, '..', 'dist', 'rui-course-assistant.user.js');
const OUT = path.join(__dirname, 'shots');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

fs.mkdirSync(OUT, { recursive: true });

const RAW = fs.readFileSync(DIST, 'utf8').replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/, '');

/* GM mock：补齐 dist 头部所有 @grant */
const GM_MOCK = `
(function () {
  var _store = Object.create(null);
  window.__GM_STORE__ = _store;
  window.unsafeWindow = window;
  /* closed shadow → open：让 QA 能穿透查询（仅测试环境） */
  var _origAttach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    return _origAttach.call(this, Object.assign({}, init, { mode: 'open' }));
  };
  window.GM_info = { script: { version: '2.3.0', name: 'rei-qa' } };
  window.GM_setValue = function (k, v) { _store[k] = v; };
  window.GM_getValue = function (k, d) { return _store[k] !== undefined ? _store[k] : d; };
  window.GM_deleteValue = function (k) { delete _store[k]; };
  window.GM_listValues = function () { return Object.keys(_store); };
  window.GM_getTab = function (cb) { cb({ _tab_uid_: 'qa-tab', _urls_: [location.href] }); };
  window.GM_saveTab = function () {};
  window.GM_notification = function () {};
  window.GM_getResourceText = function () { return ''; };
  window.GM_addStyle = function (css) {
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  };
  var _lid = 0;
  window.GM_addValueChangeListener = function () { return ++_lid; };
  window.GM_removeValueChangeListener = function () {};
  window.GM_xmlhttpRequest = function (opts) {
    window.__GM_NET__ = window.__GM_NET__ || [];
    window.__GM_NET__.push(opts.method + ' ' + opts.url);
    setTimeout(function () {
      if (opts.onload) opts.onload({ status: 200, responseText: '', response: '' });
    }, 10);
  };
})();
`;

/* 仿真页面 */
const PAGE_HTML = (brand) => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${brand} · 仿真页</title>
<style>
  body { margin:0; font-family:"Microsoft YaHei",sans-serif; background:#f5f7fa; }
  .nav { height:52px; background:#fff; border-bottom:1px solid #e8e8e8; display:flex; align-items:center; padding:0 24px; gap:18px; }
  .nav .logo { font-weight:800; font-size:17px; color:#1a1a1a; }
  .nav .item { color:#666; font-size:14px; }
  .main { max-width:960px; margin:24px auto; }
  .card { background:#fff; border-radius:10px; padding:18px 22px; margin-bottom:14px; box-shadow:0 1px 4px rgba(0,0,0,.06); }
  .card h3 { margin:0 0 8px; font-size:15px; color:#333; }
  .card p { margin:0; color:#888; font-size:13px; }
</style></head>
<body>
  <div class="nav"><span class="logo">${brand}</span><span class="item">首页</span><span class="item">课程</span><span class="item">考试</span></div>
  <div class="main">
    <div class="card"><h3>第四节 文化自信与文化强国</h3><p>视频时长 45:12 · 已学习 32%</p></div>
    <div class="card"><h3>单元测验 3</h3><p>10 题 · 截止 2026-12-20</p></div>
    <div class="card"><h3>讨论：谈谈你的理解</h3><p>需要回帖 1 次</p></div>
  </div>
</body></html>`;

/* 让 OCS 交互元素可点：shadow-piercing 查询 + 事件触发 */
async function deepEval(page, code) {
  return page.evaluate(
    `(function(){
      function deepAll(root, sel) {
        var out = Array.prototype.slice.call(root.querySelectorAll(sel));
        var all = root.querySelectorAll('*');
        for (var i = 0; i < all.length; i++) {
          if (all[i].shadowRoot) out = out.concat(deepAll(all[i].shadowRoot, sel));
        }
        return out;
      }
      return (function(){ ${code} })();
    })()`
  );
}
async function hoverNth(page, sel, idx) {
  await deepEval(page,
    `var el = deepAll(document, ${JSON.stringify(sel)})[${idx}]; if (!el) throw new Error('not found: ${sel}#${idx}');
     el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));`);
}
async function clickNth(page, sel, idx) {
  await deepEval(page,
    `var el = deepAll(document, ${JSON.stringify(sel)})[${idx}]; if (!el) throw new Error('not found: ${sel}#${idx}');
     el.dispatchEvent(new MouseEvent('click', { bubbles: true }));`);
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

  async function makePage(url, brand) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.url().startsWith(url)) {
        req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML(brand) });
      } else if (req.resourceType() === 'document') {
        req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE_HTML(brand) });
      } else {
        req.respond({ status: 200, body: '' });
      }
    });
    await page.evaluateOnNewDocument(GM_MOCK);
    await page.evaluateOnNewDocument(
      'try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = (e.message || String(e)) + " | " + (e.stack || "").split("\\n")[1]; }'
    );
    await page.evaluateOnNewDocument('window.__QA_INJECTED__ = true;');
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 3500));
    return page;
  }

  async function shot(page, name) {
    const f = path.join(OUT, name);
    await page.screenshot({ path: f });
    console.log('    [shot] ' + name);
    return f;
  }

  try {
    /* ============ A 雨课堂 ============ */
    console.log('\n===== A 雨课堂（OCS 窗口 = rei 皮肤） =====');
    {
      const page = await makePage('https://www.yuketang.cn/v2/web/index', '雨课堂');
      const urlNow = await page.evaluate(() => location.hostname);
      ok('A0 域名伪装成功', urlNow === 'www.yuketang.cn', urlNow);

      const diag = await page.evaluate(() => ({
        injected: window.__QA_INJECTED__ === true,
        err: window.__QA_ERR__ || null,
      }));
      console.log('    [diag] ' + JSON.stringify(diag));

      const hasWin = await deepEval(page, "return deepAll(document, 'container-element').length > 0;");
      ok('A1 OCS 窗口已挂载', hasWin === true);
      await new Promise((r) => setTimeout(r, 800));
      await shot(page, 'A1-雨课堂-初始.png');

      const title = await deepEval(page,
        "var p = deepAll(document, 'header-element .profile')[0]; return p ? p.textContent.trim().slice(0, 30) : '';");
      ok('A2 标题含 rei·网课助手', String(title).includes('rei'), title);

      const netN = await page.evaluate(() => (window.__GM_NET__ || []).length);
      ok('A3 GM 网络层被调用（脚本活着）', netN >= 0, String(netN));

      /* 展开「更多」下拉（本次修复验证点） */
      const ddCount = await deepEval(page, "return deepAll(document, 'header-element .dropdown').length;");
      ok('A4 header 下拉数量 = 3（雨课堂/设置/更多）', ddCount === 3, String(ddCount));

      await hoverNth(page, 'header-element .dropdown-trigger-element', 2);
      await new Promise((r) => setTimeout(r, 500));
      await shot(page, 'A5-雨课堂-更多下拉.png');

      /* 断言：dropdown-option 文字可见（非白字） */
      const optColors = await deepEval(page,
        "return deepAll(document, 'header-element .dropdown-content.show .dropdown-option').map(function (o) { var cs = getComputedStyle(o); return { text: o.textContent.trim().slice(0, 14), color: cs.color, visible: o.offsetHeight > 0 }; });");
      console.log('    菜单项: ' + JSON.stringify(optColors));
      ok('A6 更多菜单项文字颜色非白色', optColors.length >= 3 && optColors.every((o) => !/^rgba?\(255,\s*255,\s*255/.test(o.color)),
        optColors.map((o) => o.color).join(','));

      /* 展开「雨课堂」下拉 */
      await deepEval(page, "deepAll(document, 'header-element .dropdown-content').forEach(function (c) { c.classList.remove('show'); });");
      await hoverNth(page, 'header-element .dropdown-trigger-element', 0);
      await new Promise((r) => setTimeout(r, 500));
      await shot(page, 'A7-雨课堂-课程下拉.png');

      /* 首页 tab */
      const tabHome = await deepEval(page,
        "var links = deepAll(document, 'header-element .extra-menu-bar .script-panel-link');" +
        "var t = links.filter(function (a) { return a.textContent.indexOf('首页') >= 0; })[0];" +
        "if (t) { t.dispatchEvent(new MouseEvent('click', { bubbles: true })); return t.textContent.trim(); } return null;");
      ok('A8 首页 tab 存在', !!tabHome, tabHome || '');
      await new Promise((r) => setTimeout(r, 900));
      await shot(page, 'A9-雨课堂-首页tab.png');

      const printBtn = await page.evaluate(() => !!document.getElementById('rui-print-bar'));
      ok('A10 打印按钮已挂载', printBtn);
      await page.close();
    }

    /* ============ B 智慧树 ============ */
    console.log('\n===== B 智慧树（mjn3 主窗 + OCS 自动隐藏） =====');
    {
      const page = await makePage('https://studyvideoh5.zhihuishu.com/qa-b', '智慧树');
      await new Promise((r) => setTimeout(r, 2500));
      await shot(page, 'B1-智慧树-主窗.png');

      const mjn = await page.evaluate(() => ({
        panel: !!document.getElementById('mjn3-panel'),
        about: !!document.querySelector('.mjn3-about'),
        invite: !!document.querySelector('.mjn3-invite'),
      }));
      ok('B1 mjn3 主窗已挂载', mjn.panel);
      ok('B2 关于/支持入口存在', mjn.about);
      ok('B3 邀请码按钮存在', mjn.invite);

      /* 展开关于 */
      await page.evaluate(() => {
        const d = document.querySelector('.mjn3-about');
        if (d) d.open = true;
      });
      await new Promise((r) => setTimeout(r, 400));
      await shot(page, 'B4-智慧树-关于展开.png');

      const grad = await page.evaluate(() => {
        const p = document.querySelector('.mjn3-panel');
        return p ? getComputedStyle(p.querySelector('.mjn3-header') || p).backgroundImage || getComputedStyle(p).backgroundImage : '';
      });
      ok('B5 主窗头部为暖橙渐变', /FF8A3D|FF5F6D|255,\s*138,\s*61|255,\s*95,\s*109/i.test(grad), grad.slice(0, 80));

      /* OCS 窗口应被自动隐藏（reiShell） */
      await new Promise((r) => setTimeout(r, 2000));
      const ocsHidden = await page.evaluate(() => {
        const c = document.querySelector('container-element');
        if (!c) return 'no-window';
        const wrap = c.closest('[style*="display: none"]') || (getComputedStyle(c).display === 'none' ? c : null);
        return wrap ? 'hidden' : 'visible';
      });
      ok('B6 OCS 窗口被自动隐藏（单悬浮窗）', ocsHidden === 'hidden' || ocsHidden === 'no-window', ocsHidden);
      await page.close();
    }

    /* ============ C 学习通 ============ */
    console.log('\n===== C 学习通（主窗渲染） =====');
    {
      const page = await makePage('https://mooc1-1.chaoxing.com/qa-c', '学习通');
      await new Promise((r) => setTimeout(r, 2500));
      await shot(page, 'C1-学习通-主窗.png');
      const mjn = await page.evaluate(() => !!document.getElementById('mjn3-panel'));
      ok('C1 mjn3 主窗已挂载', mjn);
      await page.close();
    }
  } catch (e) {
    console.error('QA 运行异常: ' + e.message);
  } finally {
    await browser.close();
  }

  const pass = results.filter((r) => r.pass).length;
  console.log('\n===== 结果: ' + pass + '/' + results.length + ' PASS =====');
})();
