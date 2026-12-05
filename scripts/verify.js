#!/usr/bin/env node
/**
 * verify.js —— 唯一产物验收（融合版）
 *
 * 项目已合并为单版本：底座为木金 4.16.3 的后端，外层是我们的品牌、皮肤与打印入口。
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
  add('must', '版本号', version === '2.0.0', 'v' + (version || '未知'));

  const name = (header.match(/@name\s+(.+)/) || [, ''])[1].trim();
  add('must', '品牌名', /Rui|瑞的网课助手/.test(name), name);

  const matches = (header.match(/@match/g) || []).length;
  add('must', '平台覆盖 @match', matches >= 30, matches + ' 条');

  add(
    'must',
    '真无付费声明',
    !/@antifeature/.test(header),
    /@antifeature/.test(header) ? '仍含 @antifeature' : ''
  );

  // ---------- C. 核心引擎（后端原样保留） ----------
  const engines = [
    ['PCount.next', '学习通零点击切节'],
    ['leaf-item', '雨课堂直播任务点'],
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
  add('must', '品牌皮肤', text.includes('#FF8A3D'), '');
  add(
    'must',
    '蓝色主题已替换',
    !text.includes('#1890ff'),
    text.includes('#1890ff') ? '仍有 #1890ff 残留' : ''
  );

  // ---------- E. 无商业夹带 ----------
  for (const host of ['bobo91', 'enncy.cn', 'icodef.com', 'zaizhexue.top']) {
    add('must', '无商业域名 ' + host, !text.includes(host), '');
  }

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
