/**
 * test-yuketang-merge.js —— 雨课堂全量融合的静态契约 + 行为单测
 * 不访问真实账号、不连真实模型：OCR/模型响应为本地桩，动态用例从产物模块提取并注入测试钩子（不改生产源码）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const PKG = path.join(ROOT, 'packages/retri-lab/retri-lab.js');
const DIST = path.join(ROOT, 'dist/rui-course-assistant.user.js');
const { JSDOM } = require('./lib/deps').loadDep('jsdom');
// 跨平台：Windows 的 autocrlf 可能把检出文本变成 CRLF；构建会规范化，契约比较也用同一视图。
const norm = (s) => s.replace(/\r\n/g, '\n');
const src = norm(fs.readFileSync(PKG, 'utf8'));
const dist = norm(fs.readFileSync(DIST, 'utf8'));
const results = [];
function ok(name, cond, extra) { results.push({ name, pass: !!cond, extra: extra || '' }); console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra ? '  -> ' + extra : '')); }

(async () => {
  console.log('\n=== 1. 产物元数据、许可证与全量接入契约 ===');
  ok('产物内嵌当前完整引擎源码（构建未使用旧版简化件）', dist.includes(src.trimEnd()));
  ok('产物版本为 2.8.0', /\/\/ @version\s+2\.8\.0\b/.test(dist));
  ok('保留 ReTri 与上游翔子酱署名', dist.includes('huanweide（ReTri） · YuketangGoodbye 翔子酱'));
  ok('整体如实标注 GPL-3.0-or-later', /\/\/ @license\s+GPL-3\.0-or-later/.test(dist));
  ok('加载 html2canvas 1.4.1', dist.includes('// @require    https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'));
  ok('加载 tesseract.js v2.1.0', dist.includes('// @require    https://unpkg.com/tesseract.js@v2.1.0/dist/tesseract.min.js'));
  for (const dom of ['yuketang.cn', 'gdufemooc.cn', 'xuetangx.com']) ok('@match 覆盖 *.' + dom, new RegExp('// @match\\s+\\*://\\*\\.' + dom.replace(/\\./g, '\\.') + '/\\*').test(dist));
  ok('LICENSE 为完整 GPLv3 正文', fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').includes('GNU GENERAL PUBLIC LICENSE') && fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').length > 30000);
  ok('原 MIT 许可保留为独立副本', fs.existsSync(path.join(ROOT, 'LICENSE-MIT-RETRI')));

  console.log('\n=== 2. 上游全部学习函数与关键分支仍在 ===');
  const fns = ['getAIConf','saveAIConf','isTaskFinishedText','isTaskCompletedInList','recognizeTextFromElement','fetchAnswerFromAI','autoSelectAndSubmit','solveAssessment','autoTriggerExamStart','waitExamResultPage','autoExitExamPage','xuetang_exam','yuketang_live_ppt','addWindow','addUserOperate','getProviderFromUrl','populateModelSelect','applyProvider','loadSettings','start','yuketang_v2','autoSlide','yuketang_pro_lms','yuketang_pro_lms_new','nextCount','videoDetail','audioDetail','observePause','preventScreenCheck'];
  const missing = fns.filter((n) => !new RegExp('(?:async\\s+)?function\\s+' + n + '\\s*\\(').test(src) && !new RegExp('^[ \\t]+' + n + '\\s*\\(.*\\)\\s*\\{', 'm').test(src));
  ok('29 个上游函数全部存在（含辅助/存储/播放/配置）', missing.length === 0, missing.join(',') || '0 missing');
  const logic = [
    ['默认 2 倍速与课件停留 3000ms', /rate:\s*2[\s\S]{0,180}pptTime:\s*3000/],
    ['六家服务商预设', /PROVIDERS\s*=\s*\{[\s\S]{0,1500}deepseek:[\s\S]{0,1000}moonshot:[\s\S]{0,1000}dashscope:[\s\S]{0,1000}openai:[\s\S]{0,1000}gemini:[\s\S]{0,1000}custom:/],
    ['html2canvas scale=2 白底', /useCORS:\s*true[\s\S]{0,120}logging:\s*false[\s\S]{0,120}scale:\s*2[\s\S]{0,120}backgroundColor:\s*'#ffffff'/],
    ['Tesseract 简体中文识别', /ocrLib\.recognize\([\s\S]{0,180}'chi_sim'/],
    ['答案提示词：判断/单选/多选与 A-F', /正确答案：对[\s\S]{0,700}正确答案：错[\s\S]{0,700}正确答案：A[\s\S]{0,700}ABD/],
    ['对错答案分别映射到 A/B 选项', /targetIndices = \[0\];[\s\S]{0,140}targetIndices = \[1\];/],
    ['Element UI 单选/多选/提交按钮选择器', /\.list-inline\.list-unstyled-radio[\s\S]{0,1800}label\.el-radio[\s\S]{0,450}label\.el-checkbox[\s\S]{0,1100}el-button\.el-button--primary\.el-button--medium/],
    ['作业/考试导航与已答跳过、最终交卷确认', /\.subject-item\.J_order[\s\S]{0,3000}isAnswered[\s\S]{0,4500}交卷\|提交作业\|提交考试\|提交测验\|完成答题[\s\S]{0,500}confirmBtn\.click\(\)/],
    ['成绩页关键词：已交卷/试卷得分', /const keywords = \['已交卷', '试卷得分'/],
    ['直播 PPT 监控入口函数', /function yuketang_live_ppt\(\)/],
    ['雨课堂 v2 批量合集展开真实选择器', /\.leaf_list__wrap[\s\S]{0,100}\.activity__wrap/],
    ['视频/音频默认静音 2 倍速并监听暂停续播', /video\.play\(\)[\s\S]{0,150}video\.volume = 0[\s\S]{0,120}video\.playbackRate = basicConf\.rate[\s\S]{0,1800}observePause/],
    ['图文讨论首条评论定位', /#new_discuss \.new_discuss_list \.cont_detail/],
    ['课件 Swiper 逐页 pptTime 与内嵌视频进度轮询', /swiper-wrapper[\s\S]{0,2800}pptTime[\s\S]{0,5000}xt_video_player_current_time_display/],
    ['雨课堂 pro/lms 新旧入口与下一集持久化', /localStorage\.setItem\('n_type', true\)[\s\S]{0,350}pro_lms_classCount[\s\S]{0,2500}function yuketang_pro_lms_new[\s\S]{0,5500}btn-next/],
    ['切屏检测完整保留原钩子（visibilitychange/blur/pagehide）', /const blackList = new Set\(\["visibilitychange", "blur", "pagehide"\]\)[\s\S]{0,3000}hasFocus:[\s\S]{0,700}onpagehide/],
    ['ReTri 兼容 OCR 两种注入并保留原错误文本', /function __reiOcrLib\(name\)[\s\S]{0,2600}OCR识别出错/]
  ];
  for (const [name, re] of logic) ok(name, re.test(src));
  const missingTags = ['shipin', 'tuwen', 'taolun', 'zuoye', 'kaoshi', 'piliang', 'kejian', 'ketang'].filter((t) => !/shipin|tuwen|taolun|zuoye|kaoshi|piliang|kejian|ketang/.test(t) || !src.includes("includes('" + t + "')"));
  ok('雨课堂 v2 八类任务标记均可识别（视频/图文/讨论/作业/考试/批量/课件/课堂）', missingTags.length === 0, missingTags.join(',') || '8/8');
  function ordered(parts) { let pos = 0; for (const p of parts) { const hit = src.indexOf(p, pos); if (hit < 0) return false; pos = hit + p.length; } return true; }
  const flows = [
    ['作答：A/B 映射→优先 label→逐项点击→延时提交', ['targetIndices = [0];', 'targetIndices = [1];', "options[index].querySelector('label.el-radio')", "options[index].querySelector('label.el-checkbox')", 'clickable.click();', 'submitBtn.click();']],
    ['正式考试：自动开始→整卷作答→等成绩→退出', ['await autoTriggerExamStart();', 'await solveAssessment({', 'await waitExamResultPage();', 'await autoExitExamPage();']],
    ['PPT 监控：检查器内识别→模型→点击，再挂 MutationObserver', ['function yuketang_live_ppt()', 'const check = async () => {', 'const txt = await recognizeTextFromElement(box);', 'const ans = await fetchAnswerFromAI(txt);', 'await autoSelectAndSubmit(ans, box);', 'new MutationObserver(() => check()).observe(document.body']],
    ['图文讨论：定位首条正文→填编辑器→发布', ['#new_discuss .new_discuss_list .cont_detail', '.cont_detail.word-break', '.el-textarea__inner', '.el-button.submitComment']],
    ['批量合集展开后逐项查询活动元素', ['.leaf_list__wrap', '.activity__wrap']]
  ];
  for (const [name, parts] of flows) ok(name, ordered(parts));

  console.log('\n=== 3. 从真实模块加载行为测试环境（仅内存注入导出） ===');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://www.yuketang.cn/v2/web/index', pretendToBeVisual: true });
  const win = dom.window;
  if (!win.HTMLElement.prototype.innerText) Object.defineProperty(win.HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent; }, set(v) { this.textContent = v; } });
  Object.defineProperty(win.HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentElement; } });
  win.HTMLElement.prototype.scrollIntoView = function () {};
  const gmStore = new Map();
  const alerts = [];
  let gmImpl = () => { throw new Error('unexpected GM request'); };
  let gmCalls = 0;
  const gmLog = [];
  const nativeSetTimeout = setTimeout;
  const sandbox = {
    document: win.document, Element: win.Element, HTMLElement: win.HTMLElement, Node: win.Node, Event: win.Event, MouseEvent: win.MouseEvent,
    MutationObserver: win.MutationObserver, localStorage: win.localStorage, location: win.location,
    console: { log() {}, warn() {}, error() {} },
    setTimeout: (fn, ms, ...args) => nativeSetTimeout(fn, ms >= 200 ? 2 : ms, ...args), clearTimeout, setInterval, clearInterval,
    GM_getValue: (k, d) => gmStore.has(k) ? gmStore.get(k) : d,
    GM_setValue: (k, v) => gmStore.set(k, v),
    GM_deleteValue: (k) => gmStore.delete(k),
    GM_xmlhttpRequest: (opts) => { gmCalls++; gmLog.push(opts); return gmImpl(opts); },
    html2canvas: undefined, Tesseract: undefined
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.unsafeWindow = sandbox;
  const marker = '// 油猴执行文件';
  const cut = src.indexOf(marker);
  assert(cut > 0, '找不到自动启动分隔标记');
  const hook = '\n;globalThis.__YKT_TEST__ = { $, getAIConf, saveAIConf, isTaskFinishedText, isTaskCompletedInList, recognizeTextFromElement, fetchAnswerFromAI, autoSelectAndSubmit, solveAssessment, autoTriggerExamStart, waitExamResultPage, basicConf };\n})();\n';
  vm.createContext(sandbox);
  vm.runInContext(src.slice(0, cut) + hook, sandbox, { filename: 'retri-lab.testable.js' });
  const T = sandbox.__YKT_TEST__;
  T.$.alertMessage = (m) => alerts.push(String(m));
  ok('测试环境成功取得真实模块内部函数', !!T && typeof T.autoSelectAndSubmit === 'function');
  ok('默认配置值直接来自模块', T.basicConf.version === '2.8.0' && T.basicConf.rate === 2 && T.basicConf.pptTime === 3000);
  ok('任务完成文案判定', T.isTaskFinishedText('  学习完成 ') && T.isTaskFinishedText('进度100%') && !T.isTaskFinishedText('正在学习 30%'));

  console.log('\n=== 4. OCR 识别链：真实函数 + 本地 html2canvas/Tesseract 桩 ===');
  const ocrEl = win.document.createElement('div'); ocrEl.textContent = '题干元素'; win.document.body.appendChild(ocrEl);
  const ocrCalls = { canvas: null, tess: null, logger: false };
  sandbox.html2canvas = function (el, opts) { ocrCalls.canvas = { el, opts }; return Promise.resolve({ mockCanvas: true }); };
  sandbox.Tesseract = { recognize(canvas, lang, opts) { ocrCalls.tess = { canvas, lang, opts }; opts.logger({ status: 'downloading tesseract lang', progress: 0.5 }); return Promise.resolve({ data: { text: '  1. 下列  说法\n正确的是（ ） A.甲 B.乙  ' } }); } };
  alerts.length = 0;
  const ocrResult = await T.recognizeTextFromElement(ocrEl);
  ok('OCR 输出清理空白并 trim', ocrResult === '1. 下列 说法 正确的是（ ） A.甲 B.乙', ocrResult);
  ok('html2canvas 收到目标元素与完整参数', ocrCalls.canvas.el === ocrEl && ocrCalls.canvas.opts.useCORS === true && ocrCalls.canvas.opts.logging === false && ocrCalls.canvas.opts.scale === 2 && ocrCalls.canvas.opts.backgroundColor === '#ffffff', JSON.stringify(ocrCalls.canvas.opts));
  ok('Tesseract 收到 canvas、chi_sim、logger 回调', ocrCalls.tess.canvas.mockCanvas === true && ocrCalls.tess.lang === 'chi_sim' && typeof ocrCalls.tess.opts.logger === 'function');
  ok('截图/识别阶段有进度日志', alerts.some((m) => m.includes('正在截图')) && alerts.some((m) => m.includes('正在OCR识别')));
  sandbox.html2canvas = undefined; sandbox.Tesseract = undefined; alerts.length = 0;
  const ocrMissing = await T.recognizeTextFromElement(ocrEl);
  ok('OCR 库被拦截时优雅失败并明确报错', ocrMissing === 'OCR识别出错' && alerts.some((m) => m.includes('依赖未加载') && m.includes('@require')), alerts.slice(-1)[0]);
  ok('空元素返回上游约定的「无元素」', (await T.recognizeTextFromElement(null)) === '无元素');
  sandbox.html2canvas = function () { return Promise.resolve({ mockCanvas: true }); };
  sandbox.Tesseract = { recognize() { return Promise.resolve({ data: { text: '题干 OCR 文本：下列哪项正确 A 甲 B 乙' } }); } };

  console.log('\n=== 5. 多模型请求：OpenAI 兼容 / Gemini / 配置校验 ===');
  T.saveAIConf({ provider: 'deepseek', url: 'https://api.deepseek.com/chat/completions', key: 'qa-fixture-deepseek-key', model: 'deepseek-chat' });
  let lastOpts = null; alerts.length = 0;
  gmImpl = (opts) => { lastOpts = opts; opts.onload({ status: 200, responseText: JSON.stringify({ choices: [{ message: { content: '正确答案：ABD' } }] }) }); };
  const aiA = await T.fetchAnswerFromAI('多选：以下哪些正确 A 甲 B 乙 C 丙 D 丁');
  const bodyA = JSON.parse(lastOpts.data);
  ok('OpenAI 兼容调用解析 choices[0].message.content', aiA === '正确答案：ABD', aiA);
  ok('DeepSeek 缺 /v1 地址自动修正并提示', lastOpts.url === 'https://api.deepseek.com/v1/chat/completions' && alerts.some((m) => m.includes('自动修正 DeepSeek')), lastOpts.url);
  ok('请求 POST、JSON、Bearer、timeout=10000', lastOpts.method === 'POST' && lastOpts.headers['Content-Type'] === 'application/json' && lastOpts.headers.Authorization === 'Bearer qa-fixture-deepseek-key' && lastOpts.timeout === 10000);
  ok('请求体带所选 model、temperature=0.1、system+user', bodyA.model === 'deepseek-chat' && bodyA.temperature === 0.1 && bodyA.messages.length === 2 && bodyA.messages[0].role === 'system' && bodyA.messages[1].role === 'user');
  ok('发给模型的 user 文本包含完整 OCR 题干与输出规则', bodyA.messages[1].content.includes('多选：以下哪些正确 A 甲 B 乙 C 丙 D 丁') && bodyA.messages[1].content.includes('正确答案：对') && bodyA.messages[1].content.includes('正确答案：错') && bodyA.messages[1].content.includes('ABD'));
  T.saveAIConf({ provider: 'gemini', url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent', key: 'qa-fixture-gemini-key', model: 'gemini-2.0-flash' });
  gmImpl = (opts) => { lastOpts = opts; opts.onload({ status: 200, responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: '正确答案：错' }] } }] }) }); };
  const aiG = await T.fetchAnswerFromAI('判断题：这个说法错误');
  const bodyG = JSON.parse(lastOpts.data);
  ok('Gemini 响应解析 candidates[0].content.parts[0].text', aiG === '正确答案：错', aiG);
  ok('Gemini Key 只进 URL query，不用 Authorization 头', lastOpts.url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=qa-fixture-gemini-key' && !lastOpts.headers.Authorization && !lastOpts.headers.authorization);
  ok('Gemini 请求体用 contents/generationConfig 且携带题干', Array.isArray(bodyG.contents) && bodyG.contents[0].parts[0].text.includes('判断题：这个说法错误') && bodyG.generationConfig.temperature === 0.1 && lastOpts.timeout === 15000);
  T.saveAIConf({ provider: 'deepseek', url: 'https://api.deepseek.com/v1/chat/completions', key: '', model: 'deepseek-chat' });
  alerts.length = 0; const callsBefore = gmCalls; let missingKeyErr = '';
  try { await T.fetchAnswerFromAI('判断题'); } catch (e) { missingKeyErr = String(e); }
  ok('未配置 Key 时拒绝请求并提示先配置', missingKeyErr.includes('API Key') && gmCalls === callsBefore && alerts.some((m) => m.includes('API Key')), missingKeyErr);
  T.saveAIConf({ provider: 'deepseek', url: 'https://api.deepseek.com/v1/chat/completions', key: 'qa-fixture-deepseek-key', model: 'deepseek-chat' });
  gmImpl = (opts) => { lastOpts = opts; opts.onload({ status: 401, responseText: '{}' }); }; alerts.length = 0; let authErr = '';
  try { await T.fetchAnswerFromAI('题'); } catch (e) { authErr = String(e); }
  ok('模型 401 拒绝并解释 Key 无效/余额不足', authErr.includes('HTTP 401') && alerts.some((m) => m.includes('API Key 无效或余额不足')), authErr);

  console.log('\n=== 6. 答案解析、单选/判断/多选点击与提交 ===');
  function mountQuestion(kind) {
    const multi = kind === 'multi';
    const cls = multi ? 'el-checkbox' : 'el-radio'; const input = multi ? 'checkbox' : 'radio';
    win.document.body.innerHTML = '<div class="question-wrap"><div class="item-body"><ul class="list-unstyled list-unstyled-' + (multi ? 'checkbox' : 'radio') + '">' + ['A','B','C','D','E','F'].map((x) => '<li><label class="' + cls + '"><span class="' + cls + '__label">' + x + '</span><input type="' + input + '" name="opts"></label></li>').join('') + '</ul></div><div class="actions"><button class="el-button--primary">提交答案</button></div></div>';
    const clicks = { opts: [], submits: 0 };
    Array.from(win.document.querySelectorAll('label.' + cls)).forEach((el, i) => el.addEventListener('click', (e) => { e.preventDefault(); clicks.opts.push(i); }));
    win.document.querySelector('.actions .el-button--primary').addEventListener('click', () => clicks.submits++);
    return { body: win.document.querySelector('.item-body'), clicks };
  }
  let q = mountQuestion('single'); alerts.length = 0;
  await T.autoSelectAndSubmit('分析后，正确答案：A', q.body);
  ok('单选题点击 A 对应 label 并点局部提交', JSON.stringify(q.clicks.opts) === '[0]' && q.clicks.submits === 1, JSON.stringify(q.clicks));
  ok('选中有建议、提交有日志', alerts.includes('✅ AI建议选择: A') && alerts.includes('正在提交...'));
  q = mountQuestion('judge');
  await T.autoSelectAndSubmit('正确答案：错', q.body);
  ok('判断题「错」映射第二个选项 B', JSON.stringify(q.clicks.opts) === '[1]' && q.clicks.submits === 1, JSON.stringify(q.clicks));
  q = mountQuestion('multi'); alerts.length = 0;
  await T.autoSelectAndSubmit('正确答案：A,B,D', q.body);
  ok('多选题 ABD 依次点三个 label 后只提交一次', JSON.stringify(q.clicks.opts) === '[0,1,3]' && q.clicks.submits === 1, JSON.stringify(q.clicks));
  q = mountQuestion('single'); alerts.length = 0; const beforeBad = JSON.stringify(q.clicks);
  await T.autoSelectAndSubmit('我不确定选哪个', q.body);
  ok('模型回复没有合法答案时不乱点并提醒人工', JSON.stringify(q.clicks) === beforeBad && alerts.some((m) => m.includes('未提取到有效选项')), alerts.join('|'));

  console.log('\n=== 7. 作业/考试整段流程：OCR→模型→选择→提交→翻页→交卷确认 ===');
  win.document.body.innerHTML = '<div class="exam-main"><div class="exam-nav"><div class="subject-item J_order">1</div><div class="subject-item J_order">2</div></div><div class="question-wrap"><div class="item-body"></div></div><button id="final-exam" class="el-button big">交卷</button><div class="el-message-box__btns"><button id="confirm-exam" class="el-button--primary">确定提交吗</button></div></div>';
  const flow = { nav: [], picked: [], submits: 0, final: 0, confirm: 0 };
  const itemBody = win.document.querySelector('.item-body');
  function paint(n) {
    if (n === 1) {
      itemBody.innerHTML = '<div class="q1"><div>单选题：下列哪项正确</div><ul class="list-unstyled list-unstyled-radio"><li><label class="el-radio"><span>A</span><input type="radio" name="q1"></label></li><li><label class="el-radio"><span>B</span><input type="radio" name="q1"></label></li></ul><div class="actions"><button class="el-button--primary">提交答案</button></div></div>';
      Array.from(itemBody.querySelectorAll('label.el-radio')).forEach((el, i) => el.addEventListener('click', (e) => { e.preventDefault(); flow.picked.push(i); }));
      itemBody.querySelector('.actions .el-button--primary').addEventListener('click', () => flow.submits++);
    } else {
      itemBody.innerHTML = '<div class="q2"><div>已答对题目</div><ul class="list-unstyled list-unstyled-radio"><li><label class="el-radio is-checked"><span>A</span><input type="radio" name="q2" checked></label></li><li><label class="el-radio"><span>B</span><input type="radio" name="q2"></label></li></ul></div>';
    }
  }
  Array.from(win.document.querySelectorAll('.subject-item.J_order')).forEach((el, i) => el.addEventListener('click', () => { flow.nav.push(i + 1); paint(i + 1); }));
  win.document.querySelector('#final-exam').addEventListener('click', () => flow.final++);
  win.document.querySelector('#confirm-exam').addEventListener('click', () => flow.confirm++);
  gmImpl = (opts) => { lastOpts = opts; opts.onload({ status: 200, responseText: JSON.stringify({ choices: [{ message: { content: '正确答案：A' } }] }) }); };
  alerts.length = 0;
  await T.solveAssessment({ label: '作业' });
  ok('按导航依次进入第 1、2 题', JSON.stringify(flow.nav) === '[1,2]', JSON.stringify(flow.nav));
  ok('第 1 题自动识别、模型作答、点 A 并点提交', JSON.stringify(flow.picked) === '[0]' && flow.submits === 1, JSON.stringify({ picked: flow.picked, submits: flow.submits }));
  ok('第 2 题已选自动跳过，不重复点选/提交', alerts.some((m) => m.includes('第 2 题已选择，跳过')) && flow.picked.length === 1 && flow.submits === 1);
  ok('整份完成后点击「交卷」并确认弹窗', flow.final === 1 && flow.confirm === 1 && alerts.some((m) => m.includes('尝试点击作业提交按钮')) && alerts.some((m) => m.includes('作业识别完毕')), JSON.stringify({ final: flow.final, confirm: flow.confirm }));
  ok('全流程真实经过 OCR 与模型请求日志', alerts.some((m) => m.includes('正在处理作业第 1 题')) && alerts.some((m) => m.includes('正在截图')) && alerts.some((m) => m.includes('正在请求AI获取答案')) && alerts.some((m) => m.includes('AI建议选择: A')), alerts.filter((m) => /AI|识别|截图/.test(m)).join(' | '));
  win.document.body.innerHTML = '<button id="start-paper" class="el-button">开始答题</button>';
  let started = 0; win.document.querySelector('#start-paper').addEventListener('click', () => started++);
  let startResult = false; try { startResult = await T.autoTriggerExamStart(); } catch (e) { alerts.push('start-error:' + e.message); }
  ok('正式考试入口自动点击「开始答题」', startResult === true && started === 1, JSON.stringify({ startResult, started }));
  win.document.body.innerHTML = '<div>已交卷 · 试卷得分 95 · 错题数 1</div>';
  let resultSeen = false; try { resultSeen = await T.waitExamResultPage(1200); } catch (e) { alerts.push('wait-error:' + e.message); }
  ok('成绩页命中两个关键词后返回成功', resultSeen === true);
  win.document.body.innerHTML = '<div>考试进行中</div>';
  const noResult = await T.waitExamResultPage(12);
  ok('未出现成绩关键词会按超时返回 false', noResult === false);

  const passed = results.filter((r) => r.pass).length;
  console.log('\n合计 ' + results.length + ' 项：通过 ' + passed + '，失败 ' + (results.length - passed));
  win.close();
  process.exit(results.length === passed ? 0 : 1);
})().catch((e) => { console.error('TEST CRASH', e.stack || e); process.exit(2); });
