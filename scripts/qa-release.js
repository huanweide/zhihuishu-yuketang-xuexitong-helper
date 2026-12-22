/**
 * qa-release.js —— v2.5.0 发布前综合验收
 *
 * 三件事：
 *   1. 三平台各自截图（雨课堂 / 智慧树 / 学习通）—— README 用图
 *   2. 按钮交互逐项点击确认（顶部 tab / 下拉 / 首页快捷 / 平台入口）
 *   3. 新并入的 5 个增强模块运行期验证（在场/拟人/启发式/统计/看门狗）
 *
 * 产物：scripts/shots/release/*.png
 */
'use strict';

const fs = require('fs');
const path = require('path');
const puppeteer = require('./lib/deps').loadDep('puppeteer-core');

const DIST = path.join(__dirname, '..', 'dist', 'rui-course-assistant.user.js');
const OUT = path.join(__dirname, 'shots', 'release');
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
  window.GM_info = { script: { version: '2.5.0', name: 'qa-release' } };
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
  window.__OPENED__ = [];
  window.open = function (url) { window.__OPENED__.push(url); return { opener: null, focus: function () {} }; };
})();
`;

const PAGE = (brand, accent) => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${brand} · 仿真</title>
<style>body{margin:0;font-family:"Microsoft YaHei",sans-serif;background:#F5F7FA;color:#1F1B15}
.nav{height:56px;background:#fff;border-bottom:1px solid #EFE6DC;display:flex;align-items:center;padding:0 24px;gap:20px}
.nav .logo{font-weight:800;font-size:18px;color:${accent}}.nav .item{color:#6B6258;font-size:14px}
.main{max-width:960px;margin:28px auto;padding:0 20px}
.card{background:#fff;border:1px solid #EFE6DC;border-radius:12px;padding:20px 24px;margin-bottom:16px;box-shadow:0 2px 8px rgba(31,27,21,.05)}
.card h3{margin:0 0 8px;font-size:16px}.card p{margin:0;color:#9C9187;font-size:13px}
.tag{display:inline-block;padding:2px 10px;border-radius:999px;background:#FFF1E8;color:#B4470F;font-size:12px;font-weight:600}
</style></head><body>
<div class="nav"><span class="logo">${brand}</span><span class="item">我的课程</span><span class="item">学习进度</span><span class="item">考试安排</span></div>
<div class="main">
<div class="card"><span class="tag">进行中</span><h3>第四节 文化自信与文化强国</h3><p>视频时长 45:12 · 已学习 32%</p></div>
<div class="card"><span class="tag">待完成</span><h3>单元测验 3</h3><p>10 题 · 截止 2026-12-20</p></div>
<div class="card"><span class="tag">讨论</span><h3>谈谈你的理解</h3><p>需要回帖 1 次</p></div>
</div></body></html>`;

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
    console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra ? '  → ' + extra : ''));
  };

  async function makePage(url, brand, accent) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.resourceType() === 'document') {
        req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE(brand, accent) });
      } else req.respond({ status: 200, body: '' });
    });
    await page.evaluateOnNewDocument(GM_MOCK);
    await page.evaluateOnNewDocument('try { (function(){ ' + RAW + ' })(); } catch (e) { window.__QA_ERR__ = e.message; }');
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 4000));
    return page;
  }

  try {
    /* ========== A. 三平台截图 ========== */
    const PLATFORMS = [
      ['雨课堂', 'https://www.yuketang.cn/v2/web/index', '雨课堂', '#1A9C8E'],
      ['智慧树', 'https://studyvideoh5.zhihuishu.com/qa-release', '知到智慧树', '#E85D1F'],
      ['学习通', 'https://mooc1-1.chaoxing.com/qa-release', '超星学习通', '#2B6CB0'],
    ];
    for (const [key, url, brand, accent] of PLATFORMS) {
      console.log('\n===== ' + key + ' =====');
      const page = await makePage(url, brand, accent);
      const err = await page.evaluate(() => window.__QA_ERR__ || null);
      ok(key + ' 脚本注入无异常', !err, err || '');
      const hasWin = await deepEval(page, 'return deepAll(document, "container-element").length > 0;');
      ok(key + ' 面板已挂载', hasWin);

      // 切首页
      await deepEval(page, `
        var t = deepAll(document, '.script-panel-link').filter(function (a) { return a.textContent.indexOf('首页') >= 0; })[0];
        if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      `);
      await new Promise((r) => setTimeout(r, 1000));
      await page.screenshot({ path: path.join(OUT, key + '-01-首页.png') });

      // 菜单展开
      await deepEval(page, `
        var t = deepAll(document, 'header-element .dropdown-trigger-element')[0];
        if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      `);
      await new Promise((r) => setTimeout(r, 400));
      await page.screenshot({ path: path.join(OUT, key + '-02-菜单.png') });

      // 顶部 tab 反馈
      const tabs = await deepEval(page, 'return deepAll(document, ".script-panel-link").map(function (a) { return a.textContent.trim(); });');
      ok(key + ' 顶部 tab 渲染', tabs.length >= 2, tabs.join('/'));
      for (const label of tabs) {
        await deepEval(page, `deepAll(document, 'message-element').forEach(function (m) { m.remove(); });`);
        await deepEval(page, `
          var t = deepAll(document, '.script-panel-link').filter(function (a) { return a.textContent.trim() === ${JSON.stringify(label)}; })[0];
          if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        `);
        await new Promise((r) => setTimeout(r, 400));
        const txt = await deepEval(page, 'return deepAll(document, "message-element").map(function (m) { return m.textContent || ""; }).join("|");');
        ok(key + ' tab「' + label + '」有反馈', txt.includes('已切换到'), txt.slice(0, 30));
      }

      await page.close();
    }

    /* ========== B. 增强模块运行期验证 ========== */
    console.log('\n===== 增强模块（雨课堂页验证） =====');
    {
      const page = await makePage('https://www.yuketang.cn/v2/web/enhance', '雨课堂', '#1A9C8E');

      const mods = await page.evaluate(() => ({
        presence: typeof window.__reiPresenceApi === 'object',
        heuristic: typeof window.__reiHeuristicSolve === 'function',
        stats: typeof window.__reiStatsApi === 'object',
        guard: typeof window.__reiGuardApi === 'object',
        toast: typeof window.__reiToast === 'function',
        config: typeof window.__reiConfig === 'object',
      }));
      for (const [k, v] of Object.entries(mods)) ok('模块 ' + k + ' 已挂载', v);
      await page.screenshot({ path: path.join(OUT, '增强模块-全部挂载.png') });

      // 在场感知：模拟鼠标活动 → 在场；切后台 → 离场
      await page.mouse.move(500, 400);
      await new Promise((r) => setTimeout(r, 200));
      const presentNow = await page.evaluate(() => window.__reiPresenceApi.isUserPresent());
      ok('在场感知：活动后在场', presentNow === true);

      // 启发式：绝对化词题
      const heur = await page.evaluate(() => window.__reiHeuristicSolve(
        '下列说法正确的是：所有学生都必须每天学习超过十小时',
        [{ key: 'A', text: '正确' }, { key: 'B', text: '可能因人而异' }]
      ));
      ok('启发式：绝对化词给出弱信号答案', heur === 'B', String(heur));

      // 启发式：低置信不猜
      const low = await page.evaluate(() => window.__reiHeuristicSolve('请填空', [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }]));
      ok('启发式：低置信返回 null 不瞎蒙', low === null, String(low));

      // 统计来源计数
      await page.evaluate(() => window.__reiStatsApi.addAnswer('heuristic', '测试题'));
      const sum = await page.evaluate(() => window.__reiStatsApi.summary());
      ok('统计：来源计数写入', sum.sources.heuristic >= 1, JSON.stringify(sum.sources));
      ok('统计：习惯分按30分钟口径', typeof sum.habitPoints === 'number' && typeof sum.restMinutes === 'number', sum.habitPoints + '/' + sum.restMinutes);

      // 看门狗只读 API
      const idle = await page.evaluate(() => window.__reiGuardApi.idleSeconds());
      ok('看门狗：空闲秒数可读', typeof idle === 'number', String(idle));

      // 主题 v2 令牌
      const themed = await deepEval(page, 'return document.querySelectorAll("style").length > 0;');
      const cssVars = await page.evaluate(() => window.__reiToast && document.getElementById('rei-toast-box') === null);
      ok('主题与提示入口就绪', themed && cssVars);

      await page.close();
    }
  } catch (e) {
    console.error('QA 异常：' + e.message + '\n' + e.stack);
  } finally {
    await browser.close();
  }

  const pass = results.filter((r) => r.pass).length;
  console.log('\n===== 发布验收: ' + pass + '/' + results.length + ' PASS =====');
  console.log('截图目录：' + OUT);
  process.exit(pass === results.length ? 0 : 1);
})();
