/* API 直答门禁：验证生成的 wrapper 处理器真能跑通，不是看起来像能跑。
 * 运行：node scripts/test-llm-direct.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { LLM_DIRECT_PANEL, LLM_DIRECT_STANDALONE, PROMPT_HANDLER, PARSE_HANDLER } = require('./llm-direct');

const DIST = path.resolve(__dirname, '..', 'dist', 'rui-course-assistant.user.js');

let pass = 0;
const fails = [];
function ok(name, cond, detail) {
  if (cond) {
    pass++;
    console.log('  ✓ ' + name);
  } else {
    fails.push(name + (detail ? ' → ' + detail : ''));
    console.log('  ✗ ' + name + (detail ? ' → ' + detail : ''));
  }
}

console.log('=== 1. 请求体处理器：把题干和选项喂给模型 ===');
{
  const build = new Function(PROMPT_HANDLER)();
  ok('handler 编译后是函数', typeof build === 'function');

  const env = { type: 'single', title: '中国特色社会主义最本质的特征是', options: 'A. 共同富裕\nB. 中国共产党领导' };
  const messages = build(env);
  ok('返回 messages 数组', Array.isArray(messages) && messages.length === 2);
  ok('含 system 角色', messages[0].role === 'system');
  ok('含 user 角色', messages[1].role === 'user');
  ok('题干进了 prompt', messages[1].content.includes('中国特色社会主义最本质的特征是'));
  ok('选项进了 prompt', messages[1].content.includes('B. 中国共产党领导'));
  ok('题型进了 prompt', messages[1].content.includes('single'));
  ok('要求只输出字母', messages[0].content.includes('只输出正确选项字母'));

  const empty = build({});
  ok('env 缺字段不抛错', Array.isArray(empty) && empty.length === 2);
}

console.log('=== 2. 响应处理器：把模型回复对回题目 ===');
{
  const parse = new Function("env", PARSE_HANDLER)({});
  ok('handler 编译后是函数', typeof parse === 'function');

  const env = { type: 'single', title: '中国特色社会主义最本质的特征是', options: 'A. 共同富裕\nB. 中国共产党领导' };
  const res = { choices: [{ message: { content: 'B' } }] };
  const out = (new Function("env", PARSE_HANDLER)(env))(res);
  ok('返回 [[题干, 答案]]', Array.isArray(out) && Array.isArray(out[0]));
  ok('题干被回填（答案才能匹配）', out[0][0] === env.title);
  ok('单选答案正确', out[0][1] === 'B');

  const multi = (new Function("env", PARSE_HANDLER)(env))({ choices: [{ message: { content: 'A、C' } }] });
  ok('多选去重并用 # 连接', multi[0][1] === 'A#C', multi[0][1]);

  const noisy = (new Function("env", PARSE_HANDLER)(env))({ choices: [{ message: { content: '正确答案是：b。因为……' } }] });
  ok('带解释的回复能提取字母', noisy[0][1] === 'B', noisy[0][1]);

  const dup = (new Function("env", PARSE_HANDLER)(env))({ choices: [{ message: { content: 'B B B' } }] });
  ok('重复字母去重', dup[0][1] === 'B', dup[0][1]);

  const nothing = (new Function("env", PARSE_HANDLER)(env))({ choices: [{ message: { content: '我不知道' } }] });
  ok('无答案返回空串（交给下一通道）', nothing[0][1] === '', JSON.stringify(nothing[0][1]));

  const broken = (new Function("env", PARSE_HANDLER)(env))({});
  ok('响应结构异常不抛错', Array.isArray(broken) && broken[0][1] === '');

  ok('H 之后的字母不误收', (new Function("env", PARSE_HANDLER)(env))({ choices: [{ message: { content: 'I' } }] })[0][1] === '');
}

console.log('=== 3. 面板源码完整性 ===');
{
  ok('含 API 直答标题', LLM_DIRECT_PANEL.includes('API 直答（推荐）'));
  ok('默认 DeepSeek 地址', LLM_DIRECT_PANEL.includes('https://api.deepseek.com/v1/chat/completions'));
  ok('默认 deepseek-chat', LLM_DIRECT_PANEL.includes('deepseek-chat'));
  ok('硅基流动地址', LLM_DIRECT_PANEL.includes('https://api.siliconflow.cn/v1/chat/completions'));
  ok('邀请码链接', LLM_DIRECT_PANEL.includes('cloud.siliconflow.cn/i/axOmWfWi'));
  ok('Key 输入是 password 型', LLM_DIRECT_PANEL.includes("type: 'password'"));
  ok('已存 Key 自动回填', LLM_DIRECT_PANEL.includes('savedKey'));
  ok('保存时去掉同名旧配置', LLM_DIRECT_PANEL.includes("indexOf('API 直答') === 0"));
  ok('有测试连通按钮', LLM_DIRECT_PANEL.includes('测试连通'));
  ok('不用模板字符串（防构建期被替换）', !LLM_DIRECT_PANEL.includes('${'));
}

console.log('=== 4. 独立弹窗版（主窗直达） ===');
{
  ok('占位符已全部替换', LLM_DIRECT_STANDALONE.indexOf('__REI_') === -1);
  ok('挂载 __reiApiDialog', LLM_DIRECT_STANDALONE.includes('window.__reiApiDialog'));
  ok('默认 DeepSeek 地址', LLM_DIRECT_STANDALONE.includes('https://api.deepseek.com/v1/chat/completions'));
  ok('硅基流动地址', LLM_DIRECT_STANDALONE.includes('https://api.siliconflow.cn/v1/chat/completions'));
  ok('邀请码链接', LLM_DIRECT_STANDALONE.includes('cloud.siliconflow.cn/i/axOmWfWi'));
  ok('Key 为 password', LLM_DIRECT_STANDALONE.includes('type="password"'));
  ok('含保存动作', LLM_DIRECT_STANDALONE.includes('data-act="save"'));
  ok('含测试动作', LLM_DIRECT_STANDALONE.includes('data-act="test"'));
  ok('写到 answererWrappers', LLM_DIRECT_STANDALONE.includes('cfg.answererWrappers = next'));
  ok('提示自动提交状态', LLM_DIRECT_STANDALONE.includes('自动提交'));
  ok('不用模板字符串', !LLM_DIRECT_STANDALONE.includes('${'));
  /* 独立版里的 handler 必须和面板版一致，否则两条入口行为会分叉 */
  ok('纳入 PROMPT_HANDLER', LLM_DIRECT_STANDALONE.includes(JSON.stringify(PROMPT_HANDLER)));
  ok('纳入 PARSE_HANDLER', LLM_DIRECT_STANDALONE.includes(JSON.stringify(PARSE_HANDLER)));
}

console.log('=== 5. 产物落地 ===');
{
  const dist = fs.readFileSync(DIST, 'utf8');
  ok('产物含 API 直答面板', dist.includes('API 直答（推荐）'));
  ok('产物含响应处理器补丁（能拿 env）', dist.includes('Function(handler)(env)'));
  ok('产物里没有旧的空参调用', !dist.includes('const responseHandler = Function(handler)();'));
  ok('面板插在题库配置首位', /content: lib\.\$ui\.notes\(\[\s*\[apiPanel\]/.test(dist));
  ok('旧教程降级为高级', dist.includes('题库填写教程（高级，可选）'));
  ok('默认 DeepSeek 在产物里', dist.includes('api.deepseek.com/v1/chat/completions'));
  ok('邀请码在产物里', dist.includes('axOmWfWi'));
}

console.log('=== 6. 安全：不许把 Key 写进产物 ===');
{
  const dist = fs.readFileSync(DIST, 'utf8');
  const leaks = [];
  const patterns = [
    /sk-[A-Za-z0-9]{20,}/g,
    /Bearer\s+[A-Za-z0-9\-_]{20,}(?=['"])/g,
    /ghp_[A-Za-z0-9]{20,}/g
  ];
  for (const re of patterns) {
    const m = dist.match(re);
    if (m) leaks.push(...m.slice(0, 3));
  }
  ok('产物内无硬编码 Key', leaks.length === 0, leaks.join(', '));
  ok('Key 只从输入框读取', dist.includes("String(inKey.value || '').trim()"));
}

console.log('');
if (fails.length) {
  console.log('失败 ' + fails.length + ' 项，通过 ' + pass + ' 项');
  fails.forEach((f) => console.log('  - ' + f));
  process.exit(1);
}
console.log('全部通过：' + pass + ' 项');
