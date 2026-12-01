#!/usr/bin/env node
/**
 * 构建三平台 userscript 到 dist/
 *
 * 用法：
 *   node scripts/build-all.js            # 全量
 *   node scripts/build-all.js zhihuishu  # 单个
 *
 * 每个平台的源项目路径、构建命令、产物路径都写在 platforms.json 里。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'platforms.json'), 'utf8'));

// 各源项目构建产物文件名（相对 source 目录）
const ARTIFACT = {
  zhihuishu: 'dist/zhihuishu-helper.user.js',
  chaoxing: 'chaoxing-answer-helper.user.js',
  yuketang: 'dist/ykt-helper.user.js',
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function buildOne(p) {
  const src = path.resolve(ROOT, p.source);
  const outName = path.basename(p.userscript);
  const target = path.join(DIST, outName);

  console.log(`\n=== ${p.name} (${p.id}) ===`);

  if (!fs.existsSync(src)) {
    console.log(`✗ 源项目不存在：${src}`);
    return false;
  }

  if (p.build && p.build.cmd) {
    // 只有 npm 构建才需要 node_modules；纯 node 构建脚本（如智慧树 build.js）无依赖
    const needsNpm = /\bnpm\b/.test(p.build.cmd);
    if (needsNpm && !fs.existsSync(path.join(src, 'node_modules'))) {
      console.log(`! 缺少 node_modules，先执行：cd "${src}" && npm install`);
      console.log('  跳过构建，尝试复用已有产物');
    } else {
      console.log(`$ ${p.build.cmd}`);
      const r = spawnSync(p.build.cmd, {
        cwd: src,
        shell: true,
        stdio: 'inherit',
      });
      if (r.status !== 0) {
        console.log(`✗ 构建失败（exit ${r.status}）`);
        if (!fs.existsSync(target)) return false;
        console.log(`· 沿用已有产物 ${outName}`);
        return true;
      }
    }
  }

  let artifact = path.join(src, ARTIFACT[p.id] || '');
  // 产物名可能随版本变化（如 ykt-helper-1212.user.js）——精确名不存在时扫 dist/*.user.js
  if (!fs.existsSync(artifact)) {
    const distDir = path.join(src, 'dist');
    if (fs.existsSync(distDir)) {
      const cand = fs.readdirSync(distDir).filter((f) => f.endsWith('.user.js'));
      if (cand.length === 1) artifact = path.join(distDir, cand[0]);
      else if (cand.length > 1) {
        // 多个时取修改时间最新的
        const newest = cand
          .map((f) => ({ f, t: fs.statSync(path.join(distDir, f)).mtimeMs }))
          .sort((a, b) => b.t - a.t)[0].f;
        artifact = path.join(distDir, newest);
      }
    }
  }
  if (!artifact || !fs.existsSync(artifact)) {
    if (fs.existsSync(target)) {
      console.log(`· 源产物缺失，沿用已有 ${outName}`);
      return true;
    }
    console.log(`✗ 找不到产物：${artifact}`);
    return false;
  }

  ensureDir(DIST);
  fs.copyFileSync(artifact, target);

  const kb = (fs.statSync(target).size / 1024).toFixed(1);
  const head = fs.readFileSync(target, 'utf8').slice(0, 3000);
  const meta = head.split('==/UserScript==')[0];
  const ver = (head.match(/@version\s+([\d.]+)/) || [, '?'])[1];
  const matches = (meta.match(/@match/g) || []).length;

  console.log(`✓ ${outName}  ${kb} KB  v${ver}  ${matches} 条 @match`);
  return true;
}

function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const targets = only.length
    ? reg.platforms.filter((p) => only.includes(p.id))
    : reg.platforms;

  if (!targets.length) {
    console.log('未匹配到平台。可选：' + reg.platforms.map((p) => p.id).join(', '));
    return 1;
  }

  const results = targets.map((p) => ({ id: p.id, ok: buildOne(p) }));

  // 全量构建后自动合并出单文件版；只构建单个平台时不重做
  if (!only.length) {
    console.log('\n=== 统一包 ===');
    const r = spawnSync(process.execPath, [path.join(__dirname, 'build-unified.js')], {
      stdio: 'inherit',
    });
    results.push({ id: 'unified', ok: r.status === 0 });
  }

  console.log('\n=== 汇总 ===');
  for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.id}`);
  return results.every((r) => r.ok) ? 0 : 1;
}

process.exit(main());
