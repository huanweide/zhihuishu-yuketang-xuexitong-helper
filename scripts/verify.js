#!/usr/bin/env node
/**
 * verify.js —— 唯一产物验收（融合版）
 *
 * 项目为单版本：底座已 ReTri 化，外层是品牌皮肤与打印入口。验收目标只有一句话：这个唯一文件能不能用、有没有夹带别人的商业入口。
 * 验收目标只有一句话：这个唯一文件能不能用、有没有夹带别人的商业入口。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const TARGET = path.join(DIST, 'rui-course-assistant.user.js');

const results = [];
function add(level, name, ok, detail) {
  results.push({ level, name, ok: !!ok, detail: detail || '' });
}

function main() {
  // ---------- A. 唯一产物 ----------
  if (!fs.existsSync(TARGET)) {
    add('must', '产物存在', false, 'dist/rui-course-assistant.user.js 不存在');
    finish();
    return;
  }
  const text = fs.readFileSync(TARGET, 'utf8');
  add(
    'must',
    '产物存在',
    true,
    Math.round(Buffer.byteLength(text, 'utf8') / 1024) + ' KB'
  );

  // 只发一份产物：ReTri 统一版。任何其它 .user.js 混进 dist 都判失败。
  const others = fs.existsSync(DIST)
    ? fs.readdirSync(DIST).filter((f) => f.endsWith('.user.js') && f !== path.basename(TARGET))
    : [];
  add(
    'must',
    '只保留一个版本',
    others.length === 0,
    others.length ? '仍有多余产物：' + others.join(', ') : 'dist 下仅此一个'
  );

  // ---------- B. 头部 ----------
  const headerMatch = text.match(/\/\/\s*==UserScript==[\s\S]*?\/\/\s*==\/UserScript==/);
  const header = headerMatch ? headerMatch[0] : '';
  add('must', 'UserScript 头', !!header);

  const version = (header.match(/@version\s+(\S+)/) || [, ''])[1];
  const buildSrc = fs.readFileSync(path.join(ROOT, 'scripts/build-dist.js'), 'utf8');
  const expectVersion = (buildSrc.match(/const VERSION = '([^']+)'/) || [, ''])[1];
  add('must', '版本号', version === expectVersion, 'v' + (version || '未知'));

  const name = (header.match(/@name\s+(.+)/) || [, ''])[1].trim();
  add('must', '品牌名', /retri/i.test(name), name);
  add('must', '无上游品牌痕迹(木金)', !text.includes('木金'), '');
  add('must', '无上游品牌痕迹(mujin)', !/mujin/i.test(text), '');
  add('must', '产物名品牌一致', text.includes('ReTri · 网课助手'), '');
  console.log('');

  // 2.3.0 起平台收缩为三平台白名单（智慧树 / 学习通 / 雨课堂）
  const matchLines = (header.match(/@match\s+\S+/g) || []).map((l) => l.replace(/@match\s+/, ''));
  const keepMatches = [
    '*://*.zhihuishu.com/*',
    '*://*.hike-teaching-center.polymas.com/*',
    '*://*.chaoxing.com/*',
    '*://chaoxing.com/*',
    '*://*.yuketang.cn/*',
    '*://*.gdufemooc.cn/*',
    '*://*.xuetangx.com/*',
  ];
  const matchesOk = matchLines.length === keepMatches.length && keepMatches.every((m) => matchLines.includes(m));
  add('must', '平台收缩为三家 @match', matchesOk, matchLines.length + ' 条');

  add(
    'must',
    '真无付费声明',
    !/@antifeature/.test(header),
    /@antifeature/.test(header) ? '仍含 @antifeature' : ''
  );

  // ---------- C. 核心引擎（后端原样保留） ----------
  const engines = [
    ['PCount.next', '学习通零点击切节'],
    ['function yuketang_v2()', '雨课堂 v2 全量融合引擎'],
    ['async function solveAssessment', '雨课堂 OCR 刷题与考核处理'],
    ['function yuketang_live_ppt', '雨课堂直播 PPT 监控'],
    ['leaf-detail', '雨课堂 v2 学习页任务点'],
    ['xtplayer', '雨课堂播放器 Vue 实例'],
    ['studentLog', '雨课堂学习页'],
    ['video-student', '雨课堂视频页'],
    ['#playTopic-dialog', '智慧树课中弹题'],
    ['clearfix.video', '智慧树目录'],
    ['#video-box', 'v2 视频容器'],
  ];
  for (const [needle, why] of engines) {
    const hit = text.includes(needle);
    add('must', '引擎：' + why, hit, hit ? '' : '未找到 ' + needle);
  }

  // ---------- D. 我们的增量 ----------
  add('must', '打印 / 存 PDF', text.includes('rui-print-bar'), '');
  add('must', '打印按钮顶层守卫（防 iframe 重复）', /__ruiPrintInstalled[\s\S]{0,200}window !== window\.top\) return/.test(text), '');
  add('must', '首页平台列表收敛三家', text.includes('[CXProject, ZHSProject, YKTProject]'), '');
  add('must', '平台异常自检', text.includes('rei-selfguard-tip'), '');
  add('must', '单悬浮窗外壳', text.includes('rei-settings-btn'), '');
  add('must', 'OCS 可整窗隐藏', text.includes('hidden: () => start_12'), '');
  add('must', '设置窗口已减负', !text.includes('窗口显示连点'), '');
  add('must', '主窗减负（考试区折叠）', text.includes('data-mjn3-fold'), '');
  add(
    'must',
    '配置同步已隐藏',
    /配置同步（已停用）[\s\S]{0,240}?hideInPanel: true/.test(text),
    ''
  );
  add('must', '品牌皮肤', text.includes('#FF8A3D'), '');
  add(
    'must',
    '蓝色主题已替换',
    !text.includes('#1890ff'),
    text.includes('#1890ff') ? '仍有 #1890ff 残留' : ''
  );
  add(
    'must',
    '主窗配色统一',
    !text.includes('#6366F1'),
    text.includes('#6366F1') ? '仍有 #6366F1 残留' : ''
  );

  // ---------- E. 无商业夹带 ----------
  // enncy.cn / icodef.com 是社区题库接口（用户自配），2.3.0 起刻意保留，不算商业域名
  for (const host of ['bobo91', 'zaizhexue.top', 'dati.bobo91.com', 'wk.bobo91.com']) {
    add('must', '无商业域名 ' + host, !text.includes(host), '');
  }
  add('must', '题库通道保留（社区题库 connect）', /@connect\s+enncy\.cn/.test(header), '');

  // ---------- F. 安全 ----------
  const safety = [
    [/\bsk-[A-Za-z0-9]{20,}/, '硬编码 API Key'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '硬编码私钥'],
    [/\bghp_[A-Za-z0-9]{30,}/, '硬编码 GitHub Token'],
    [/\beval\s*\(/, 'eval'],
  ];
  for (const [re, why] of safety) {
    add('must', '安全：无' + why, !re.test(text), re.test(text) ? '命中' : '');
  }

  // ---------- G. 语法 ----------
  const check = spawnSync(process.execPath, ['--check', TARGET], { encoding: 'utf8' });
  add('must', '语法检查', check.status === 0, check.status === 0 ? '' : (check.stderr || '').slice(0, 200));

  finish();
}

function finish() {
  const fails = results.filter((r) => r.level === 'must' && !r.ok);
  console.log('\n=== 融合版验收 ===');
  for (const r of results) {
    const tag = r.ok ? 'PASS' : 'FAIL';
    console.log('  [' + tag + '] ' + r.name + (r.detail ? ' — ' + r.detail : ''));
  }
  console.log(
    '\n合计 ' + results.length + ' 项：失败 ' + fails.length
  );
  console.log(fails.length === 0 ? '验收通过：唯一产物可用，无商业夹带。' : '验收未通过。');
  process.exit(fails.length ? 1 : 0);
}

main();
