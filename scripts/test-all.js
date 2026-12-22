#!/usr/bin/env node
/** 统一版的逻辑回归入口。真 Chrome 界面验收另跑 npm run test:browser。 */
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const suites = ['verify.js', 'check-wiring.js', 'test-llm-direct.js', 'test-yuketang-silent.js', 'test-yuketang-merge.js'];
let failed = 0;
for (const file of suites) {
  console.log('\n========== ' + file + ' ==========');
  const result = spawnSync(process.execPath, [path.join(__dirname, file)], { cwd: ROOT, stdio: 'inherit' });
  if (result.status !== 0) failed++;
}
if (failed) { console.error('\n' + failed + ' 个测试入口失败'); process.exit(1); }
console.log('\n统一版逻辑回归全部通过；另可运行 npm run test:browser 做真 Chrome 验收。');
