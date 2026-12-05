---
name: rui-exam-export
description: 考试页 / 已完成答卷页的取数与导出技能。用页面内 DOM 或接口响应一次拿到全部题目、选项和图片，导出为自包含 HTML 再打印 PDF。禁止用截图逐屏抄录。
---

# 考试页取数与导出

## 结论先行

| 做法 | 评价 |
|---|---|
| 页面内脚本导出整页 HTML | ✅ 默认流程，一次拿全 |
| 控制台一行提取结构化 JSON | ✅ 次选，适合只需文本 |
| 读取接口响应（performance / fetch hook） | ✅ 需要原始数据时用 |
| 逐屏截图再 OCR / 人眼抄 | ❌ 慢、丢信息、易错 |

题目、选项、图片、已作答标记，在页面加载完成后**全部存在于 DOM 里**。截图只是把这些数据重新降维成像素，没有任何收益。

## 标准流程

### 1. 已装 Rui 统一包（首选）

考试页右下角点「导出试卷」→ 下载 `考试名-日期.html` → 双击打开 → `Ctrl+P` → 另存为 PDF。

适用页面：
- `examination.xuetangx.com/exam/*`（未提交的考试页）
- 已完成 / 已批改的答卷页
- 任意 `*.xuetangx.com` 内容页

不依赖交卷状态，不依赖接口权限，只要页面能显示，就能导出。

### 2. 控制台一行（没装脚本时）

```js
(async()=>{const c=document.documentElement.cloneNode(!0);c.querySelectorAll('script,noscript,iframe').forEach(e=>e.remove());const css=[...document.styleSheets].flatMap(s=>{try{return[...s.cssRules].map(r=>r.cssText)}catch(e){return s.href?['@import url("'+s.href+'")']:[]}}).join('\n');const st=document.createElement('style');st.textContent=css;c.querySelector('head').appendChild(st);await Promise.all([...c.querySelectorAll('img')].map(async i=>{try{const r=await fetch(i.src,{credentials:'include'});const b=await r.blob();i.src=await new Promise(res=>{const f=new FileReader();f.onload=()=>res(f.result);f.readAsDataURL(b)})}catch(e){}}));const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['<!doctype html>'+c.outerHTML],{type:'text/html'}));a.download=document.title+'.html';a.click()})()
```

### 3. 结构化提取（要喂给模型时）

```js
(() => {
  const groups = new Map();
  document.querySelectorAll('input[type=radio],input[type=checkbox]').forEach((el) => {
    const k = el.name || '__none';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(el);
  });
  return [...groups.entries()].map(([name, els], i) => {
    const box = els[0].closest('li,div,section')?.parentElement || els[0].parentElement;
    return {
      index: i + 1,
      name,
      selected: els.filter((e) => e.checked).map((e) => e.value),
      text: (box?.innerText || '').trim().slice(0, 800),
    };
  });
})()
```

## 接口探测（需要原始 JSON 时）

页面数据来自 XHR / fetch。两种拿法：

```js
// 已经发生的请求
performance.getEntriesByType('resource')
  .map((e) => e.name)
  .filter((u) => /exam|question|problem|paper|api/i.test(u));

// 还没发生的请求：在页面加载前 hook
const raw = window.fetch;
window.fetch = async (...args) => {
  const res = await raw(...args);
  try {
    const url = String(args[0]);
    if (/exam|question|problem/i.test(url)) {
      res.clone().json().then((d) => console.log('[API]', url, d));
    }
  } catch (e) {}
  return res;
};
```

注意：接口通常带 token / 签名 / 时间戳，**只能在页面上下文里带 cookie 调用**，不要试图用裸 curl 复现。

## 会话冲突（实测踩过）

考试系统会检测「同一账号多端在线」。在第二个浏览器（包括无头 / 内置浏览器）打开考试页，会被重定向到 `isLogin` 并提示「您的账号可能在其他设备登录」。

**规则：考试页只在一个浏览器里操作。** 需要 Agent 读取时，让它操作你已经在用的那个浏览器会话，不要另开一个。

## 验收

- 导出文件大小 > 50 KB，且打开后图片可见 → 成功
- 打印预览里题目与选项完整、无遮挡 → 可存档
- 若图片仍是 http 链接而非 data:，说明跨域取图失败，保留联网打开即可
