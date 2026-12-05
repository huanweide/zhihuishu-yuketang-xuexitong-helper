#!/usr/bin/env node
/**
 * build-all.js —— 构建唯一产物
 *
 * 项目已融合为单版本：
 *   底座 = 木金网课助手 4.16.3（后端逻辑原样，实测可用）
 *   改造 = 品牌标识 / 商业入口清理 / 暖橙皮肤 / 打印入口
 *   输出 = dist/rui-course-assistant.user.js
 *
 * packages/ 下保留三个自研平台源码作为参考，但不再单独发布产物。
 *
 * 用法：node scripts/build-all.js
 */
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const script = path.join(__dirname, 'rebrand-mujin.js');
const r = spawnSync(process.execPath, [script], { stdio: 'inherit' });

process.exit(r.status || 0);
