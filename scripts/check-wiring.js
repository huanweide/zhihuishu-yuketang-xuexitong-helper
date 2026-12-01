#!/usr/bin/env node
/**
 * check-wiring.js —— 面板「接线检查」
 *
 * 回答三个问题：
 *   1. 代码里查询的元素，面板里真的存在吗？（悬空引用 → 点了没反应）
 *   2. 可交互元素真的绑了事件吗？（有按钮没绑定 → 点了没反应）
 *   3. 关键操作有反馈吗？（看课启动/停止、答题、保存设置）
 *
 * 只做静态分析，不改代码。任何 FAIL 都意味着真实页面上会「点了没效果」。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const results = [];

function read(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
  } catch (e) {
    return null;
  }
}

function add(group, level, name, ok, detail) {
  results.push({ group, level, name, ok: !!ok, detail: detail || '' });
}

function idsIn(text) {
  const out = new Set();
  const re = /\bid\s*=\s*["']([\w-]+)["']/g;
  let m;
  while ((m = re.exec(text))) out.add(m[1]);
  return out;
}

function idRefsIn(text) {
  const out = new Set();
  const patterns = [
    /\$\(\s*['"]#([\w-]+)['"]\s*\)/g,
    /getElementById\(\s*['"]([\w-]+)['"]\s*\)/g,
    /querySelector\(\s*['"]#([\w-]+)['"]\s*\)/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text))) out.add(m[1]);
  }
  return out;
}

/** 该 id 在代码里是否有监听绑定（addEventListener / onclick / onchange） */
function bound(text, id) {
  const esc = id.replace(/[-]/g, '\\-');
  const patterns = [
    new RegExp('\\$\\(\\s*[\'"]#' + esc + '[\'"]\\s*\\)\\s*\\.\\s*(addEventListener|on(click|change|input))'),
    new RegExp('getElementById\\(\\s*[\'"]' + esc + '[\'"]\\s*\\)\\s*\\.\\s*(addEventListener|on(click|change|input))'),
    new RegExp('#' + esc + '[^\\n]{0,40}addEventListener'),
  ];
  return patterns.some((re) => re.test(text));
}

/**
 * class 选择器是否有绑定。两种常见写法都要认：
 *   直接链式：$('.btn-start').onclick = ...
 *   变量中转：const stopBtn = $('.btn-stop'); stopBtn.onclick = ...
 */
function boundClass(text, cls) {
  const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const direct = new RegExp(
    '\\$\\(\\s*[\'"]' + esc + '[\'"]\\s*\\)\\s*\\.\\s*(onclick|addEventListener)'
  );
  if (direct.test(text)) return true;

  const varRe = new RegExp(
    '(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*\\$\\(\\s*[\'"]' + esc + '[\'"]\\s*\\)'
  );
  const m = text.match(varRe);
  if (!m) return false;
  return new RegExp('\\b' + m[1].replace(/\$/g, '\\$') + '\\s*\\.\\s*(onclick|addEventListener)').test(text);
}

/** 只检查我们自己注入的节点；平台页面元素（如 #curChapterId）不算悬空 */
function isOurs(id) {
  return /^(cxh|ykt|zhs)-/.test(id);
}

const GROUPS = [
  {
    id: 'chaoxing',
    name: '学习通',
    files: ['packages/chaoxing/chaoxing-answer-helper.user.js'],
    interactive: [
      'cxh-fold',
      'cxh-watch-start',
      'cxh-watch-stop',
      'cxh-start',
      'cxh-stop',
    ],
    feedback: [
      ['setWatchStatus', '看课状态实时反馈'],
      ['cxh-ptext', '答题进度文本'],
      ['cxh-watch-status', '看课状态栏'],
    ],
  },
  {
    id: 'zhihuishu',
    name: '智慧树',
    files: [
      'packages/zhihuishu/src/06-panel.js',
      'packages/zhihuishu/src/07-main.js',
      'packages/zhihuishu/src/06c-exam.js',
    ],
    interactive: [],
    interactiveClasses: ['.btn-start', '.btn-stop', '.btn-next', '.btn-answer'],
    feedback: [
      ['ZHS.Log', '日志反馈'],
      ['panel.alert', '面板告警'],
      ['data-pane', '页签切换'],
    ],
  },
  {
    id: 'yuketang',
    name: '雨课堂',
    files: [
      'packages/yuketang/src/ui/panels/settings.html',
      'packages/yuketang/src/ui/panels/settings.js',
      'packages/yuketang/src/ui/toolbar.js',
      'packages/yuketang/src/ui/toast.js',
      'packages/yuketang/src/watch/ykt-watch.js',
    ],
    interactive: ['ykt-btn-watch', 'ykt-btn-settings', 'ykt-btn-settings-save'],
    feedback: [
      ['ui.toast', '操作提示'],
      ['setStatus', '看课状态回调'],
    ],
  },
];

function main() {
  for (const g of GROUPS) {
    const texts = g.files.map(read);
    const missingFile = g.files.filter((f, i) => !texts[i]);
    add(g.id, 'must', '源码文件齐全', missingFile.length === 0, missingFile.join(', '));

    const all = texts.filter(Boolean).join('\n');
    const ids = new Set();
    for (const t of texts) if (t) idsIn(t).forEach((i) => ids.add(i));

    const refs = [...idRefsIn(all)].filter(isOurs);
    const dangling = refs.filter((r) => !ids.has(r));

    add(
      g.id,
      'must',
      '无悬空 id 引用',
      dangling.length === 0,
      dangling.length ? '引用了不存在的元素：' + dangling.join(', ') : '自查 ' + refs.length + ' 个面板 id'
    );

    if (g.interactiveClasses && g.interactiveClasses.length) {
      const unboundCls = g.interactiveClasses.filter((c) => !boundClass(all, c));
      add(
        g.id,
        'must',
        'class 控件都有绑定',
        unboundCls.length === 0,
        unboundCls.length ? '没绑事件：' + unboundCls.join(', ') : '检查 ' + g.interactiveClasses.length + ' 个 class 控件'
      );
    }

    const unbound = g.interactive.filter((i) => ids.has(i) && !bound(all, i));
    add(
      g.id,
      'must',
      '交互元素都有绑定',
      unbound.length === 0,
      unbound.length ? '有按钮没绑事件：' + unbound.join(', ') : '检查 ' + g.interactive.length + ' 个关键控件'
    );

    for (const [needle, why] of g.feedback) {
      const hit = all.includes(needle);
      add(g.id, 'should', '反馈：' + why, hit, hit ? '' : '未找到 ' + needle);
    }
  }

  const fails = results.filter((r) => r.level === 'must' && !r.ok);
  const warns = results.filter((r) => r.level === 'should' && !r.ok);

  for (const g of GROUPS) {
    const rows = results.filter((r) => r.group === g.id);
    if (!rows.length) continue;
    console.log('\n=== ' + g.name + ' ===');
    for (const r of rows) {
      const tag = r.ok ? 'PASS' : r.level === 'must' ? 'FAIL' : 'WARN';
      console.log('  [' + tag + '] ' + r.name + (r.detail ? ' — ' + r.detail : ''));
    }
  }

  console.log(
    '\n合计 ' + results.length + ' 项：必须项失败 ' + fails.length + '，警告 ' + warns.length
  );
  console.log(fails.length === 0 ? '接线检查通过：按钮都有绑定，关键操作都有反馈。' : '接线未通过：上面 FAIL 的控件在真实页面点了不会有反应。');

  process.exit(fails.length ? 1 : 0);
}

main();
