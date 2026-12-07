#!/usr/bin/env node
/**
 * build-all.js —— 构建唯一产物
 *
 * 项目为单版本：底座（packages/base/base-ocs.user.js，已 ReTri 化）
 * 经 scripts/build-dist.js 完成头部定稿、皮肤覆盖、界面重构与附加模块注入。
 *   输出 = dist/rui-course-assistant.user.js
 *
 * packages/ 下保留三个自研平台源码作为参考，但不再单独发布产物。
 *
 * 用法：node scripts/build-all.js
 */
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const script = path.join(__dirname, 'build-dist.js');
const r = spawnSync(process.execPath, [script], { stdio: 'inherit' });

process.exit(r.status || 0);
