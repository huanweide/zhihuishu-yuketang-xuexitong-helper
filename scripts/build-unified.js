#!/usr/bin/env node
/**
 * build-unified.js —— 把三平台产物合并成一个 userscript
 *
 * 产出：dist/rui-course-assistant.user.js
 * 用户只装这一个文件：按域名自动分派，智慧树 / 学习通 / 雨课堂互不干扰。
 *
 * 合并原则：
 *   1. @match / @grant / @connect 取三份并集；
 *   2. @run-at 统一为 document-start（雨课堂要在页面加载前拦截 WebSocket / XHR，
 *      智慧树和学习通各自有 readyState 守卫，提前执行是安全的）；
 *   3. 每段代码外面套一层域名判断 + 独立函数作用域，避免变量互相污染；
 *   4. 只剥离 UserScript 头，代码本体原样保留——分平台产物仍是同一份代码。
 *
 * 用法：node scripts/build-unified.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'rui-course-assistant.user.js');
const VERSION = '1.0.14';
const RAW_BASE =
  'https://cdn.jsdelivr.net/gh/huanweide/rui-course-assistant@main/dist/rui-course-assistant.user.js';

/** 每个平台生效的域名（子域由 isPlatform 统一处理） */
const GUARD = {
  zhihuishu: ['zhihuishu.com', 'zhihuishu.cn', 'polymas.com'],
  chaoxing: ['chaoxing.com'],
  yuketang: ['yuketang.cn'],
};

function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function splitUserscript(text) {
  const re = /\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==[^\n]*\n?/;
  const m = text.match(re);
  if (!m) throw new Error('缺少 UserScript 头');
  return { header: m[1], body: text.slice(m.index + m[0].length) };
}

function collect(header) {
  const out = {};
  const re = /^\/\/\s*@([\w-]+)\s+(.+)$/gm;
  let m;
  while ((m = re.exec(header))) {
    const k = m[1];
    const v = m[2].trim();
    (out[k] = out[k] || []).push(v);
  }
  return out;
}

function main() {
  const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'platforms.json'), 'utf8'));

  const sections = [];
  const matches = new Set();
  const grants = new Set();
  const connects = new Set();
  const requires = new Set();
  const resources = new Set();

  for (const p of reg.platforms) {
    const file = path.join(ROOT, p.userscript);
    if (!fs.existsSync(file)) {
      throw new Error('缺少产物 ' + p.userscript + '，先执行 node scripts/build-all.js');
    }
    const { header, body } = splitUserscript(stripBom(fs.readFileSync(file, 'utf8')));
    const h = collect(header);

    (h.match || []).forEach((v) => matches.add(v));
    (h.grant || []).forEach((v) => {
      if (v !== 'none') grants.add(v);
    });
    (h.connect || []).forEach((v) => connects.add(v));
    (h.require || []).forEach((v) => requires.add(v));
    (h.resource || []).forEach((v) => resources.add(v));

    const cond = (GUARD[p.id] || [])
      .map((d) => "isPlatform('" + d + "')")
      .join(' || ');

    // 去掉可能残留的 sourceMappingURL，避免浏览器去找不存在的 map
    const clean = body.replace(/\/\/#\s*sourceMappingURL=.*$/gm, '').trimEnd();

    sections.push(
      '/* ================= ' + p.name + ' ================= */\n' +
        'if (' + cond + ') {\n' +
        '(function () {\n' +
        clean +
        '\n})();\n' +
        '}\n'
    );
  }

  // 附加工具型脚本：不占三平台能力矩阵，但同一个包带出去
  const EXTRA = [
    {
      file: 'dist/rui-exam-export.user.js',
      domains: ['xuetangx.com', 'zhihuishu.com', 'zhihuishu.cn', 'polymas.com', 'chaoxing.com', 'yuketang.cn'],
      label: '打印 / 存 PDF（全平台）',
    },
  ];

  for (const extra of EXTRA) {
    const file = path.join(ROOT, extra.file);
    if (!fs.existsSync(file)) continue;
    const { header, body } = splitUserscript(stripBom(fs.readFileSync(file, 'utf8')));
    const h = collect(header);

    (h.match || []).forEach((v) => matches.add(v));
    (h.grant || []).forEach((v) => {
      if (v !== 'none') grants.add(v);
    });
    (h.connect || []).forEach((v) => connects.add(v));

    const cond = extra.domains.map((d) => "isPlatform('" + d + "')").join(' || ');
    const clean = body.replace(/\/\/#\s*sourceMappingURL=.*$/gm, '').trimEnd();

    sections.push(
      '/* ================= ' + extra.label + ' ================= */\n' +
        'if (' + cond + ') {\n' +
        '(function () {\n' +
        clean +
        '\n})();\n' +
        '}\n'
    );
  }

  if (!sections.length) throw new Error('没有可合并的平台产物');

  const head = [
    '// ==UserScript==',
    '// @name         Rui · 瑞的网课助手（三平台合一）',
    '// @namespace    https://github.com/huanweide/rui-course-assistant',
    '// @version      ' + VERSION,
    '// @description  一个文件覆盖智慧树 / 学习通 / 雨课堂：自动看课、课中弹题、作业与考试答题。按域名自动识别，装一次即可。',
    '// @author       huanweide',
    '// @license      MIT',
    '// @run-at       document-start',
    ...Array.from(matches).map((v) => '// @match        ' + v),
    ...Array.from(grants).sort().map((v) => '// @grant        ' + v),
    ...Array.from(connects).sort().map((v) => '// @connect      ' + v),
    ...Array.from(requires).sort().map((v) => '// @require      ' + v),
    ...Array.from(resources).sort().map((v) => '// @resource     ' + v),
    '// @downloadURL  ' + RAW_BASE,
    '// @updateURL    ' + RAW_BASE,
    '// ==/UserScript==',
    '',
  ].join('\n');

  const prelude = [
    '/* 三平台合一包：按域名分派，互不干扰。',
    ' * 由 scripts/build-unified.js 自动生成，不要手改。',
    ' * 分平台产物仍在 dist/rui-<platform>.user.js，与本文件对应片段一致。',
    ' */',
    '(function () {',
    "  'use strict';",
    "  var HOST = (location.hostname || '').toLowerCase();",
    '  function isPlatform(domain) {',
    "    return HOST === domain || HOST.slice(-(domain.length + 1)) === '.' + domain;",
    '  }',
    '',
  ].join('\n');

  const content = head + '\n' + prelude + '\n' + sections.join('\n') + '})();\n';

  fs.writeFileSync(OUT, content, 'utf8');

  const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
  console.log(
    '✓ dist/rui-course-assistant.user.js  ' +
      kb +
      ' KB  v' +
      VERSION +
      '  ' +
      matches.size +
      ' 条 @match  ' +
      grants.size +
      ' 条 @grant'
  );
  return 0;
}

try {
  process.exit(main());
} catch (e) {
  console.error('✗ 合并失败：' + e.message);
  process.exit(1);
}
