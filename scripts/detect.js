#!/usr/bin/env node
/**
 * 平台自动识别
 *
 * 用法：
 *   node scripts/detect.js https://studyh5.zhihuishu.com/videoStudy.html
 *   node scripts/detect.js mooc1.chaoxing.com
 *   node scripts/detect.js --list
 *   node scripts/detect.js <url> --json
 *
 * 输出：平台 id、能力矩阵、风险清单、对应 userscript 路径
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'platforms.json'), 'utf8'));

const ICON = { full: '✅', partial: '⚠️', limited: '⚠️', none: '❌' };
const CAP_NAME = {
  watch: '自动看课',
  nextLesson: '自动跳节',
  popQuiz: '课中弹题',
  exam: '考试/作业答题',
};

function hostOf(input) {
  if (!input) return '';
  let s = String(input).trim();
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  try {
    return new URL(s).hostname.toLowerCase();
  } catch (e) {
    return s.toLowerCase();
  }
}

function matchPlatform(host) {
  if (!host) return null;
  return reg.platforms.find((p) =>
    p.hosts.some((h) => host === h || host.endsWith('.' + h))
  ) || null;
}

function report(platform, host) {
  if (!platform) {
    console.log(`未识别平台：${host}`);
    console.log('');
    console.log('已支持：' + reg.platforms.map((p) => `${p.name}(${p.hosts.join('/')})`).join(' · '));
    console.log('不在注册表里不等于不能做，只是没有现成产物。');
    return 2;
  }

  const lines = [];
  lines.push(`平台：${platform.name}  (${platform.id})`);
  lines.push(`域名：${host}`);
  lines.push('');
  lines.push('能力：');
  for (const [key, cap] of Object.entries(platform.capabilities)) {
    lines.push(`  ${ICON[cap.status] || '·'} ${CAP_NAME[key] || key} —— ${cap.note}`);
  }
  lines.push('');
  lines.push('风险（按实测严重度）：');
  for (const r of platform.risks) {
    lines.push(`  [${r.level}] ${r.what}`);
    lines.push(`      ${r.evidence}`);
  }
  lines.push('');
  lines.push(`脚本：${path.join(ROOT, platform.userscript)}`);
  const missing = !fs.existsSync(path.join(ROOT, platform.userscript));
  lines.push(missing ? '状态：产物未构建，先跑 node scripts/build-all.js' : '状态：已就绪');
  console.log(lines.join('\n'));
  return 0;
}

function list() {
  for (const p of reg.platforms) {
    const caps = Object.entries(p.capabilities)
      .map(([k, v]) => `${CAP_NAME[k]}${ICON[v.status]}`)
      .join('  ');
    console.log(`${p.id.padEnd(10)} ${p.name.padEnd(12)} ${caps}`);
  }
  return 0;
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('-h') || args.includes('--help')) {
    console.log('用法：node scripts/detect.js <url|host> [--json] | --list');
    return 1;
  }
  if (args.includes('--list')) return list();

  const input = args.find((a) => !a.startsWith('--'));
  const host = hostOf(input);
  const platform = matchPlatform(host);

  if (args.includes('--json')) {
    const out = platform
      ? { matched: true, host, platform, userscript: path.join(ROOT, platform.userscript) }
      : { matched: false, host, supported: reg.platforms.map((p) => p.id) };
    console.log(JSON.stringify(out, null, 2));
    return platform ? 0 : 2;
  }

  return report(platform, host);
}

process.exit(main());
