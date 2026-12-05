#!/usr/bin/env node
/**
 * verify.js —— 三平台产物验收（本项目的「完成判别标准」）
 *
 * 为什么需要它：
 *   三个平台是三个独立子项目，代码分散在 packages/ 下，产物汇总到 dist/。
 *   只靠人眼检查「这次改完还能不能用」很容易漏——改了选择器、打包漏了模块、
 *   版本号没同步，构建照样成功，但脚本在真实页面上已经失效。
 *   这个脚本把「能用」拆成可机器判定的条目，任何改动后跑一遍：
 *   全部 must 通过 = 本轮迭代完成；有 must 失败 = 必须修，不允许提交。
 *
 * 判定分三级：
 *   must   必须通过。失败即视为功能不可用，退出码非 0。
 *   should 应该通过。失败降级为 WARN，人工确认后可放行。
 *   info   只做信息展示（版本号、产物大小）。
 *
 * 用法：
 *   node scripts/verify.js          人类可读报告
 *   node scripts/verify.js --json   JSON（CI / 其他脚本消费）
 *   node scripts/verify.js --strict WARN 也算失败
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const JSON_MODE = process.argv.includes('--json');
const STRICT = process.argv.includes('--strict');

/** 各平台的「功能契约」：产物里必须能读到这些实现痕迹。 */
const CONTRACTS = {
  zhihuishu: {
    must: [
      ['SelfGuard', '自检熔断模块（页面出现异常脚本提示即停手）'],
      ['playTopic-dialog', '课中弹题容器选择器'],
      ['clearfix.video', '目录条目选择器（对齐 OCS legacy）'],
      ['time_icofinish', '任务点完成标记'],
      ['speedList', '平台倍速面板'],
      ['current_play', '当前播放条目标记'],
    ],
    should: [
      [/allowPointerEvents\s*:\s*false/, 'PointerEvent 派发默认关闭（避免 isTrusted 自伤）'],
      ['GM_setValue', '断点续播持久化'],
      ['focus-visible', '键盘焦点描边'],
    ],
    forbid: [
      [/\beval\s*\(/, '不得使用 eval'],
    ],
  },
  chaoxing: {
    must: [
      ['PCount.next', '切节走平台原生函数（零 DOM 点击）'],
      ['_preChapterId', '跳转前回写当前章节，保证上一节被结算'],
      ['#video, #audio', '媒体识别覆盖纯音频课程'],
      ['attachShadow', '面板运行在 shadow root 内'],
      [/mode\s*:\s*['"]closed['"]/, 'shadow root 必须是 closed（外部取不到）'],
    ],
    should: [
      ['#curChapterId', '读取章节上下文参数'],
      ['#prev_tab .prev_ul li', '章节总数统计'],
      ['cxh-sw', '开关控件（toggle）'],
      ['cxh-sec', '分组标题'],
      ['focus-visible', '键盘焦点描边'],
    ],
    forbid: [
      [/\beval\s*\(/, '不得使用 eval'],
    ],
  },
  yuketang: {
    must: [
      ['xtplayer', '雨课堂播放器 Vue 实例挂载点'],
      ['player.options.speed', '倍速必须经 Vue 实例下发（直改会被重置）'],
      ['leaf-item', '任务点条目选择器'],
      ['yuanquangou', '任务点完成标记'],
      ['fetchtimeline', '实时题：时间线拦截'],
      ['unlockproblem', '实时题：解锁题目拦截'],
      ['/api/v3/lesson/problem/answer', '协议层答题提交接口'],
      ['whenBodyReady', 'DOM 就绪后再挂 UI（document-start 下 body 为 null）'],
      ['student-lesson-report', '课堂回顾页识别'],
      ['xtplayer video', '课堂回顾页播放器选择器'],
      ['ykt-helper-sentinel', '存活哨兵（脚本注入后立即可见）'],
      ['[雨课堂助手][ERR]', '模块异常隔离日志'],
      ['#video-box', 'v2 视频页容器（对齐木金 waitForElement）'],
      ['leaf-detail', '学习页任务点条目（对齐木金 getNext）'],
      ['leaf_schedules', '任务点完成度数据（Vue chapter_list）'],
      ['icon--shipin', '视频类型任务点图标判定'],
      ['currentTime = 1', 'v2_watch 播放器状态刷新（木金原样）'],
      ['resumeIfNeeded', '跨页面导航自动续跑（sessionStorage）'],
      ['user didn\'t interact', '自动播放被拦时的点击引导（playMedia 移植）'],
    ],
    should: [
      ['digital-human', 'AI 数字人视频兼容'],
      ['isConnected', '播放器换片判断'],
      ['setting-actions', '设置面板头部操作组'],
      ['checkbox-label', '开关行结构'],
      ['repeating-linear-gradient', '分组虚线标题'],
      ['focus-visible', '键盘焦点描边'],
    ],
    forbid: [
      [/\beval\s*\(/, '不得使用 eval'],
    ],
  },
};

/** 三平台通用的安全基线。 */
const SAFETY = [
  [/\bsk-[A-Za-z0-9]{20,}/, '硬编码的 API Key（sk- 开头）'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '硬编码私钥'],
  [/\bghp_[A-Za-z0-9]{30,}/, '硬编码 GitHub Token'],
  [/\bnew\s+Function\s*\(/, '动态构造函数（容易被注入检测识别）'],
];

const results = [];
function add(platform, level, name, ok, detail) {
  results.push({
    platform,
    level,
    name,
    ok: ok ? true : false,
    detail: detail || '',
  });
}

function read(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch (e) {
    return null;
  }
}

function headerOf(text) {
  const m = text.match(/\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/);
  return m ? m[1] : '';
}

function meta(header, key) {
  const re = new RegExp('@' + key + '\\s+(.+)');
  const m = header.match(re);
  return m ? m[1].trim() : '';
}

function main() {
  const registry = JSON.parse(read(path.join(ROOT, 'platforms.json')) || '{}');
  const platforms = registry.platforms || [];

  if (!platforms.length) {
    console.error('无法读取 platforms.json，验收中止');
    process.exit(1);
  }

  for (const p of platforms) {
    const distPath = path.join(ROOT, p.userscript);
    const text = read(distPath);

    // ---------- A. 产物完整性 ----------
    if (!text) {
      add(p.id, 'must', '产物存在', false, p.userscript + ' 不存在');
      continue;
    }
    const sizeKB = Math.round(Buffer.byteLength(text, 'utf8') / 1024);
    add(p.id, 'info', '产物大小', true, sizeKB + ' KB');

    const header = headerOf(text);
    add(p.id, 'must', 'UserScript 头', !!header, header ? '' : '缺少 ==UserScript== 区块');

    const version = meta(header, 'version');
    add(p.id, 'must', '版本号', !!version, 'v' + (version || '未知'));

    const name = meta(header, 'name');
    add(p.id, 'should', '统一品牌名', /Rui|瑞的网课助手/.test(name), name);

    const runAt = meta(header, 'run-at');
    add(p.id, 'should', 'run-at', !!runAt, runAt || '未声明');

    // @match 覆盖主域名
    const hosts = p.hosts || [];
    const matches = header.split('\n').filter((l) => /@match/.test(l)).join('\n');
    const primary = hosts[0];
    add(
      p.id,
      'must',
      '主域名 @match',
      !!primary && matches.includes(primary),
      primary || '无'
    );
    for (const extra of hosts.slice(1)) {
      add(p.id, 'should', '扩展域名 @match', matches.includes(extra), extra);
    }

    // ---------- B. 功能契约 ----------
    const contract = CONTRACTS[p.id];
    if (!contract) {
      add(p.id, 'should', '功能契约定义', false, 'CONTRACTS 里没有该平台');
    } else {
      for (const [needle, why] of contract.must) {
        const hit = needle instanceof RegExp ? needle.test(text) : text.includes(needle);
        add(p.id, 'must', why, hit, hit ? '' : '产物中未找到 ' + String(needle));
      }
      for (const [needle, why] of contract.should) {
        const hit = needle instanceof RegExp ? needle.test(text) : text.includes(needle);
        add(p.id, 'should', why, hit, hit ? '' : '产物中未找到 ' + String(needle));
      }
      for (const [needle, why] of contract.forbid || []) {
        const hit = needle.test(text);
        add(p.id, 'must', why, !hit, hit ? '命中禁止项 ' + String(needle) : '');
      }
    }

    // ---------- C. 安全基线 ----------
    for (const [re, why] of SAFETY) {
      const hit = re.test(text);
      add(p.id, 'must', '安全：无' + why, !hit, hit ? '命中 ' + String(re) : '');
    }

    // 外链必须是 https（localhost 例外）
    const httpHits = (text.match(/http:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+/gi) || []);
    add(
      p.id,
      'should',
      '安全：无明文 http 外链',
      httpHits.length === 0,
      httpHits.slice(0, 3).join(', ')
    );
  }

  // ---------- D. 能力矩阵一致性 ----------
  const caps = read(path.join(ROOT, 'SKILL.md')) || '';
  for (const p of platforms) {
    add(p.id, 'info', '能力矩阵已声明', caps.includes(p.id) || caps.includes(p.name), p.name);
  }

  // ---------- E. 单文件统一包 ----------
  const uni = registry.unified || {};
  const uniText = read(path.join(ROOT, uni.userscript || 'dist/rui-course-assistant.user.js'));
  if (!uniText) {
    add('unified', 'must', '单文件产物存在', false, '先跑 node scripts/build-unified.js');
  } else {
    add('unified', 'must', '单文件产物存在', true, Math.round(Buffer.byteLength(uniText, 'utf8') / 1024) + ' KB');
    const h = headerOf(uniText);
    add('unified', 'must', '@run-at document-start', /@run-at\s+document-start/.test(h), '雨课堂需提前拦截网络层');
    const uniMatches = h.split('\n').filter((l) => /@match/.test(l)).join('\n');
    for (const d of ['zhihuishu.com', 'chaoxing.com', 'yuketang.cn']) {
      add('unified', 'must', '覆盖域名 ' + d, uniMatches.includes(d), '');
    }
    const marks = [
      ['PCount.next', '学习通零点击切节'],
      ['_preChapterId', '学习通章节回写'],
      ['SelfGuard', '智慧树自检熔断'],
      ['playTopic-dialog', '智慧树课中弹题'],
      ['xtplayer', '雨课堂播放器实例'],
      ['fetchtimeline', '雨课堂实时题拦截'],
    ];
    for (const [needle, why] of marks) {
      const hit = uniText.includes(needle);
      add('unified', 'must', '含' + why, hit, hit ? '' : '未找到 ' + needle);
    }
    const gated =
      uniText.includes("isPlatform('zhihuishu.com')") &&
      uniText.includes("isPlatform('chaoxing.com')") &&
      uniText.includes("isPlatform('yuketang.cn')");
    add('unified', 'must', '三平台域名门控', gated, gated ? '' : '缺少分派条件时会在错误页面执行代码');
    const printBtn = uniText.includes('rui-print-bar') && uniText.includes('打印 / 存 PDF');
    add('unified', 'must', '含全平台打印按钮', printBtn, printBtn ? '' : '未找到 rui-print-bar');
    for (const [re, why] of SAFETY) {
      const hit = re.test(uniText);
      add('unified', 'must', '安全：无' + why, !hit, hit ? '命中 ' + String(re) : '');
    }
  }

  // ---------- 汇总 ----------
  const mustFail = results.filter((r) => r.level === 'must' && !r.ok);
  const shouldFail = results.filter((r) => r.level === 'should' && !r.ok);
  const pass = results.filter((r) => r.ok).length;

  if (JSON_MODE) {
    console.log(
      JSON.stringify(
        {
          ok: mustFail.length === 0 && (!STRICT || shouldFail.length === 0),
          summary: {
            total: results.length,
            pass,
            mustFail: mustFail.length,
            warn: shouldFail.length,
          },
          results,
        },
        null,
        2
      )
    );
  } else {
    const byPlatform = {};
    for (const r of results) {
      (byPlatform[r.platform] = byPlatform[r.platform] || []).push(r);
    }
    for (const pid of Object.keys(byPlatform)) {
      console.log('\n=== ' + pid + ' ===');
      for (const r of byPlatform[pid]) {
        const tag = r.ok ? 'PASS' : r.level === 'info' ? 'INFO' : r.level === 'must' ? 'FAIL' : 'WARN';
        const line = '  [' + tag + '] ' + r.name + (r.detail ? ' — ' + r.detail : '');
        console.log(line);
      }
    }
    console.log(
      '\n合计 ' +
        results.length +
        ' 项：通过 ' +
        pass +
        '，必须项失败 ' +
        mustFail.length +
        '，警告 ' +
        shouldFail.length
    );
    if (mustFail.length === 0) {
      console.log('验收通过：三平台产物满足功能契约与安全基线。');
    } else {
      console.log('验收未通过：先修必须项，再提交。');
    }
  }

  const failed = mustFail.length > 0 || (STRICT && shouldFail.length > 0);
  process.exit(failed ? 1 : 0);
}

main();
