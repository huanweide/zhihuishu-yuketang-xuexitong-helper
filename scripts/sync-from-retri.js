#!/usr/bin/env node
/**
 * sync-from-retri.js —— 从 ReTri 统一产物派生 rei 版产物
 *
 * 为什么需要这个脚本：
 *   两套产物 26k 行 body 完全同源，只差品牌串、版本号、平台列表与几段主题 CSS。
 *   以前是手工复制再改字符串，改一次漏一次（rei 版停在 v2.2.1，还留着上游痕迹）。
 *   现在把「ReTri → rei」的差异逐条写成显式替换，每条校验命中；
 *   头部整段保留 rei 自己的（33 个 @match、v2.2.1、rei 品牌与 CDN 地址），
 *   所以同步只带 UI 与交互改进，不会把 rui 的三平台收缩覆盖到 rei 的全平台匹配。
 *
 * 用法：node scripts/sync-from-retri.js [--check]
 *   --check  只比对不写盘；有差异时退出码 1（给 CI / 构建链当门禁）
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RETRI = path.resolve(ROOT, '..', 'rui-course-assistant', 'dist', 'rui-course-assistant.user.js');
const REI = path.join(ROOT, 'dist', 'rei-course-assistant.user.js');

const HEAD_RE = /^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/;
const RELEASE_VERSION = '2.5.0';

function splitHeader(text) {
  const m = text.match(HEAD_RE);
  if (!m) throw new Error('找不到 UserScript 头');
  return { header: m[0], body: text.slice(m[0].length) };
}

// 每条 [说明, rui写法, rei写法, 期望命中次数]
// 期望 0 的条目表示「rui 版已删、rei 版要补回」，单独在 REI_ONLY 里处理。
const BRIDGE = [
  ['弹窗来自品牌', '"弹窗来自: ReTri "', '"弹窗来自: Rui "', 1],
  ['设置页标题', 'fontWeight: "600" } }, "ReTri · 网课助手")', 'fontWeight: "600" } }, "rei · 网课助手")', 1],
  ['设置页副标题', '"ReTri 内核 · 自动看课 + 自动答题"', '"内核 OCS 4.16.3 · 自动看课 + 自动答题"', 1],
  ['本地版本号', '{ "last-version": "2.5.0" }', '{ "last-version": "2.5.0" }', 1],
  ['更新日志地址', 'zhihuishu-yuketang-xuexitong-helper@master/CHANGELOG.md', 'rui-course-assistant@main/CHANGELOG.md', 1],
  ['平台列表回全平台', '...[CXProject, ZHSProject, YKTProject].map((project2) => {', '...[CXProject, ZHSProject, ZJYProject, IcveMoocProject, ICourseProject, YKTProject].map((project2) => {', 1],
  ['主题注释', '================= ReTri 主题覆盖', '================= Rui 主题覆盖', 1],
  ['窗口标题', 'title: "ReTri · 网课助手"', 'title: "rei · 网课助手"', 1],
  ['版权尾注', '// Copyright (c) 2026 huanweide. MIT License.\n', '// Copyright (c) 2026 huanweide. MIT License. 内核源自木金 4.16.3。\n', 1],
  ['队列更新地址', "UPDATE_URL: 'https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper'", "UPDATE_URL: 'https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper/mujin-course-queue.user.js'", 1],
  ['队列日志前缀', "method('[ReTri队列]', msg)", "method('[Rui队列]', msg)", 1],
  ['队列完成通知', "title: 'ReTri 课程队列'", "title: 'Rui 课程队列'", 1],
  ['主窗标题', '<h3>ReTri · 网课助手</h3>', '<h3>rei · 网课助手</h3>', 1],
  ['关于标题', '<span>ReTri 网课助手 · 永久免费</span>', '<span>rei · 网课助手 · 永久免费</span>', 1],
  ['新版本通知', "title: 'ReTri 网课助手有新版本'", "title: 'Rui 网课助手有新版本'", 1],
  ['单窗外壳注释', '================= ReTri 附加模块：单悬浮窗外壳', '================= rei 附加模块：单悬浮窗外壳', 1],
  ['单窗外壳目标注释', '只留「ReTri · 网课助手」一个悬浮窗', '只留「rei · 网课助手」一个悬浮窗', 1],
  ['自检注释', '================= ReTri 附加模块：平台异常自检', '================= rei 附加模块：平台异常自检', 1],
  ['打印模块注释', '================= ReTri 附加模块：打印 / 存 PDF', '================= Rui 附加模块：打印 / 存 PDF', 1],
];

// rui 版新增但 rei 版刻意没有的段落（上游痕迹清理，rei 保留旧口径）
const REI_ONLY = [
  {
    label: 'iframe 守卫注释（rei 原版没有这段）',
    from: "  /* 只在顶层 frame 挂按钮：学习通等平台视频页嵌套多层 iframe，\n   * 每层都会执行本模块，不加守卫会出现多个「打印 / 存 PDF」按钮 */\n  if (window !== window.top) return;\n",
    to: '',
  },
];

function build() {
  if (!fs.existsSync(RETRI)) throw new Error('找不到 ReTri 产物：' + RETRI);
  if (!fs.existsSync(REI)) throw new Error('找不到 rei 产物：' + REI);

  const retri = splitHeader(fs.readFileSync(RETRI, 'utf8'));
  const rei = splitHeader(fs.readFileSync(REI, 'utf8'));

  let body = retri.body;
  const report = [];
  let miss = 0;

  for (const [label, from, to, expect] of BRIDGE) {
    const count = body.split(from).length - 1;
    if (count !== expect) miss++;
    if (count > 0) body = body.split(from).join(to);
    report.push({ label, count, expect, miss: count !== expect });
  }
  for (const r of REI_ONLY) {
    const count = body.split(r.from).length - 1;
    if (count > 0) body = body.split(r.from).join(r.to);
    report.push({ label: r.label, count, expect: 1, miss: count === 0 });
    if (count === 0) miss++;
  }

  // rui 新增的下拉浮层深色文字 CSS：rei 版也要，否则「更多」菜单白底白字
  // 这段在 rui 的 build-dist.js 里已经注入，body 里自带，无需额外处理。

  // 头部版本号必须随发布升级，否则油猴检查更新不会提示用户
  const header = rei.header.replace(/(@version\s+)\S+/, '$1' + RELEASE_VERSION);
  const out = header + body;
  return { out, report, miss };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const { out, report, miss } = build();

  console.log('同步替换明细：');
  for (const r of report) {
    console.log('  ' + (r.miss ? '!' : '✓') + ' ' + r.label + '  (' + r.count + '/' + r.expect + ')');
  }

  const current = fs.readFileSync(REI, 'utf8');
  const same = current === out;
  const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1);
  console.log('\n输出：dist/rei-course-assistant.user.js  ' + kb + ' KB');
  console.log('头部：保留 rei 自有 ' + (current.match(HEAD_RE)[0].match(/@match/g) || []).length + ' 个 @match');
  console.log('与现有产物' + (same ? '一致' : '不同'));

  if (miss) {
    console.error('\n同步失败：' + miss + ' 项命中次数不符，拒绝写盘');
    process.exit(1);
  }
  if (checkOnly) {
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(REI, out, 'utf8');
  console.log('已写入 ' + REI);
}

main();
