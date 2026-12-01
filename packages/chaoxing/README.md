# Rui · 瑞的网课助手（学习通）

> 三平台合集之一：智慧树 / 学习通 / 雨课堂。本仓负责学习通的作业与考试答题。

> 两种模式：粘贴答案串直接填，或接入任意 OpenAI 兼容 API 让模型边读题边作答。只填不交，交卷永远手动。

> 另含「看课」页签：视频页自动播放 / 静音 / 倍速，播完调平台自带的 `PCount.next()` 切下一节（零 DOM 点击）。

> ⚠️ **脚本点击的 `event.isTrusted` 恒为 `false`，这是浏览器层面的硬特征，无法消除。** 用之前请先读 [DETECTION.md](DETECTION.md)。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-orange)](chaoxing-answer-helper.user.js)
[![Version](https://img.shields.io/badge/version-1.4.0-blue)](CHANGELOG.md)

---

## 两种模式

| 模式 | 输入 | 适合 |
|---|---|---|
| **本地答案** | 你自己整理的答案串 | 已经有标准答案，只缺人点 |
| **AI 答题** | 题目自动读取 → 调用 API → 返回答案 | 没有标准答案，想让模型做 |

两种模式共用同一套填涂引擎：同样的鼠标事件模拟、同样的随机节奏、同样的逐题滚动。

---

## 安装

1. 浏览器装 [Tampermonkey](https://www.tampermonkey.net/) 扩展
2. 打开脚本地址点「安装」：

```
https://raw.githubusercontent.com/huanweide/chaoxing-answer-helper/main/chaoxing-answer-helper.user.js
```

3. 进入考试页，右上角出现「答题助手」面板

---

## 模式一：本地答案

### 支持的答案格式

| 格式 | 示例 |
|---|---|
| 分隔符 | `C,B,B,D,A,C` |
| 带题号 | `1.C 2.B 3.AB 4.D` |
| 换行 | 每行一个答案 |
| 连续字母 | `CBBBDCCADD`（仅全单选） |

多选连写 `ABD`；判断题 A = 对，B = 错。

### 操作

粘贴 → 设间隔 → 「开始填涂」。可暂停、可停止、可中途续填（已选中的选项自动跳过）。

---

## 模式二：AI 答题

### 配置

切到「AI 答题」页签，填三项：

| 字段 | 说明 | 默认 |
|---|---|---|
| API 地址 | 完整的 chat/completions 端点 | `https://api.deepseek.com/v1/chat/completions` |
| API Key | 只保存在本机脚本存储 | 空 |
| 模型名 | 服务商的模型 ID | `deepseek-chat` |

任何 OpenAI 兼容接口都能用：

| 服务 | baseUrl | 模型名 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com/v1/chat/completions` | `deepseek-chat` |
| 月之暗面 | `https://api.moonshot.cn/v1/chat/completions` | `moonshot-v1-8k` |
| 智谱 | `https://open.bigmodel.cn/api/paas/v4/chat/completions` | `glm-4-flash` |
| 本地 Ollama | `http://localhost:11434/v1/chat/completions` | `qwen2.5:7b` |
| OpenAI | `https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` |

### 流程

```
读取页面题目 → 每 10 题一批 → 发请求 → 解析 JSON 答案 → 按节奏填涂
```

发送的 prompt 只包含题干和选项文本，不包含账号信息。

要求模型返回严格 JSON：

```json
{"answers": ["C", "AB", "A", "D"]}
```

解析层做了三重容错：剥离 markdown 代码块、截取首尾大括号、过滤非 A–H 字符。

### 「只预览不填涂」默认开启

第一次用建议先勾着它，点一次「AI 读取并填涂」，会弹出全部答案让你核对，**不会动页面**。

确认模型准确率可接受，再取消勾选正式填。

### 成本

72 题的卷子按 10 题一批，共 8 次请求，输入约 1.2 万 token。

以 DeepSeek 为例，一次全卷大约 0.002 元。**便宜到可以忽略。**

---

## 安全设计

这是最需要认真看的一节。

### Key 的处理

| 环节 | 做法 |
|---|---|
| 存储 | `GM_setValue`，存在 Tampermonkey 本地存储，随脚本域隔离 |
| 传输 | 只发给用户自己填的 baseUrl，不经过任何中转 |
| 页面 | 输入框 `type="password"`，不写入 DOM 属性，不写 `localStorage` |
| 日志 | 任何错误信息都不打印 Key |
| 代码 | 无硬编码、无上报、无统计 |

**唯一可能泄露的路径是你自己填了别人的 API 地址。** 所以 baseUrl 请确认是官方域名。

### 请求方式

走 `GM_xmlhttpRequest` 而不是页面 `fetch`，两个原因：

1. 绕过页面 CSP 的 `connect-src` 限制
2. 请求不经页面上下文，不与超星的埋点脚本共用连接

`@connect *` 是为了支持自定义端点。如果只用固定服务商，可以把这行改成具体域名，更严格。

### 不做什么

- 不自动交卷
- 不上传题目到自建服务器
- 不采集 cookie、不读账号信息
- 不修改页面 DOM 结构，只派发事件

---

## 工作原理

### 1. 定位题目与选项

```html
<div class="stem_answer">
  <div class="clearfix answerBg" onclick="saveSingleSelect(this,'886064526')">
    <span class="saveSingleSelect checkbox mono option fl"></span>
    <div class="fl answer_p">选项正文</div>
  </div>
</div>
```

**事件绑在 `.answerBg` 上，不在文字节点。** 点文字 `<div>` 不会触发选中——这是大多数人写这类脚本失败的第一步。

脚本对题目容器备了 `.stem_answer` / `.questionLi` / `.TiMu` / `.question-item` 四组选择器。

### 2. 模拟真实点击

```
mouseover → mousemove → (40~160ms) → mousedown → (50~130ms) → mouseup → click
```

坐标在元素矩形内随机取点，每次不同。

### 3. 节奏模拟

间隔取**对数正态分布**：

```javascript
d = base * exp(0.35 * z)     // z ~ N(0,1)
```

中位数落在设定值，尾部很长，会出现 12 秒、20 秒的自然拖尾。另有 6% 概率追加 8~28 秒长停顿。

均匀随机反而不自然——真实作答时间分布是右偏的。

### 4. 逐题滚动

每题 `scrollIntoView({block:'center', behavior:'smooth'})` 后等 300~800ms。真人不会视口不动点完 72 题。

---

## 兼容性

| 页面 | 状态 |
|---|---|
| `mooc1.chaoxing.com/exam-ans/*` 考试预览 | 已验证 |
| `mooc1.chaoxing.com/exam/*` 正式考试 | 选择器兼容，未实测 |
| `mooc2-ans.chaoxing.com/*` 新版 | 选择器已备，未实测 |
| 作业 / 章节测验 | 部分兼容 |

面板提示「未识别到题目容器」时，把 F12 里题目外层的 class 提 issue。

---

## 已知限制

- **不自动交卷**
- **图片题跳过**（选项是图片时无法匹配）
- **AI 准确率取决于模型**，第一次务必用预览模式核对
- **间隔设太短仍有风险**，1 秒/题统计特征明显

---

## 检测风险

**先说最难听的一条：脚本产生的点击事件 `event.isTrusted` 全部为 `false`。**

这个属性由浏览器内核写入，JavaScript 无法伪造、无法改写。系统只要加一行 `if (!e.isTrusted) report()`，脚本点击一次就暴露一次。

**这一项无法通过改脚本消除。** 只有物理鼠标点击或 CDP 原生输入才能产生 `true`。

**第二个硬伤：行为特征。**

2026 年 7 月的 arXiv 论文（[2607.26935](https://arxiv.org/abs/2607.26935)）对 9401 个特征子集做穷举，结论是**两个特征就能 100% 识别自动化 agent**：

| 特征 | 真人 | 本脚本 |
|---|---|---|
| `mouse_event_rate`（每秒 mousemove 数） | 20–80 | 0–2 |
| `teleport_click_ratio`（点击前光标瞬移的比例） | ≈0 | ≈1.0 |

而且是"统计分布"层面的识别，GAN 伪造轨迹、回放真人数据在论文里都没逃掉。**这一项比 `isTrusted` 更难绕过。**

**第三个硬伤：页面里会多出东西。**

早期版本的面板节点（`div#cxh-panel`）和 `GM_addStyle` 注入的 `<style>` 都在页面 DOM 里，MutationObserver 直接可见。

**1.3.0 起这一项已实装加固**：界面整体运行在 **closed shadow root** 内——外部 `el.shadowRoot` 恒为 `null`，样式不再进 `head`，host 节点使用随机 id 并挂在 `documentElement` 上。页面能看到的只剩一个无 class、无文本的定位浮层。

四套备选方案的取舍见 DETECTION.md 第十一节。

完整分析见 **[DETECTION.md](DETECTION.md)**，含四层检测模型、脚本注入检测的六种手法与对抗、2026 年反检测项目能力对比与风险矩阵。

本脚本能消除的：

| 特征 | 处理 |
|---|---|
| DevTools 高度差 `outerHeight - innerHeight > 160` | 油猴注入，不开 DevTools |
| `debugger` 计时 | 不触发 |
| 控制台陷阱 | 不往 console 输出对象 |
| 焦点丢失 / 切屏 | 页面内运行，不切标签 |
| 视口从未滚动 | 逐题 `scrollIntoView` |
| 间隔过于均匀 | 对数正态 + 6% 长停顿 |

本脚本消除不了的：

| 特征 | 原因 |
|---|---|
| `isTrusted: false` | 浏览器内核决定，脚本无解 |
| 时间分布 cv 值偏低 | 可调参缓解，无法逼近真人 |
| AI 答案跨账号雷同 | `temperature: 0` 导致确定性输出 |
| 无物理鼠标轨迹 | 只能合成，无法真实 |

前提条件：卷子 URL 里 `monitorStatus=0`（监控关闭）。若是 `1`，风险等级完全不同。

---

## 免责声明

仅供学习浏览器脚本编写、DOM 事件机制与 API 调用封装。

使用者自行承担全部后果。作者不对任何使用行为负责。

更稳妥的做法永远是把答案整理成速查表自己点——零风险，也不慢多少。

---

## License

[MIT](LICENSE)
