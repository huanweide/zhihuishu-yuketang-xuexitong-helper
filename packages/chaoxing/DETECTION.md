# 检测原理与暴露面分析

这份文档只做一件事：把超星（学习通）这类考试系统**实际能用的检测手段**摊开，逐项说明本脚本在哪一项上暴露、暴露到什么程度、能不能消除。

不写"已做防护"这类话。能防的写能防，防不了的直接写防不了。

---

## 结论先行

| 检测维度 | 本脚本是否暴露 | 能否消除 |
|---|---|---|
| `event.isTrusted` | **必然暴露** | **不能**（脚本方案无解） |
| 作答时间分布 | 部分暴露 | 可缓解，不可消除 |
| 正确率异常 | 暴露（AI 模式下） | 不可控 |
| DevTools 特征 | 不暴露 | 已消除 |
| 切屏 / 焦点丢失 | 不暴露 | 已消除 |
| 鼠标轨迹缺失 | 已补发，但仍不可信 | 部分缓解 |
| 视口不滚动 | 不暴露 | 已消除 |
| 网络指纹 | 不暴露 | — |
| 脚本注入痕迹（DOM 突变 / 样式节点） | **暴露** | **可防**，见第十一节 |
| 扩展指纹（装没装油猴） | 暴露（无法避免装了油猴） | 不能，但不足以判定作弊 |

**一句话：前端隐蔽做得再好，也挡不住 `isTrusted` 检查。这是脚本方案的物理上限。**

**但要分清两件事：注入痕迹是"静态证据"，可以工程化消除；行为证据是"运行时事实"，消除不了。**

---

## 一、事件可信度：`isTrusted`

### 原理

浏览器给每个 DOM 事件打一个只读属性 `isTrusted`。

- 用户真实操作产生的事件：`isTrusted === true`
- 脚本 `dispatchEvent()` 或 `el.click()` 产生的事件：`isTrusted === false`

这个属性**无法被 JavaScript 伪造**，也无法被 `Object.defineProperty` 改写（在只读属性上会静默失败）。

### 系统怎么用

```javascript
document.addEventListener('click', (e) => {
  if (!e.isTrusted) {
    report({ type: 'untrusted_click', target: e.target.className, time: Date.now() });
  }
}, true);
```

只要加了这一段，脚本点击一次就上报一次。三次点击就足以判定。

### 本脚本的暴露

`humanClick()` 里所有 `dispatchEvent` 产生的事件，`isTrusted` 全部为 `false`。补发的 `mousemove`、`mousedown`、`mouseup` 也一样。

**结论：必然暴露，无法消除。**

### 为什么绕不过

| 方案 | 事件可信度 | 说明 |
|---|---|---|
| 油猴脚本 `dispatchEvent` | ❌ false | 本脚本 |
| 油猴脚本 `el.click()` | ❌ false | 同上 |
| 页面内注入（DevTools） | ❌ false | 同上 |
| CDP / Playwright `Input.dispatchMouseEvent` | ✅ true | 走浏览器原生输入管线 |
| 物理鼠标（人工点击） | ✅ true | 唯一零风险 |

只有**浏览器外的真实输入**才能产生 `true`。所以想彻底规避，只有两条路：人工点，或用自动化框架（CDP）而不是页面脚本。

### 有用的副产物

正因为 `isTrusted` 是硬门槛，**"脚本填 + 人工补点"没有意义**——该暴露的一次点击就暴露了。

---

## 二、DevTools 特征

### 四种常见手法

**1. 高度差**

```javascript
setInterval(() => {
  const gap = window.outerHeight - window.innerHeight;
  if (gap > 160) report('devtools_docked');
}, 1000);
```

停靠式 DevTools 打开时，视口高度会被压缩，`outerHeight - innerHeight` 明显变大。

**2. `debugger` 计时**

```javascript
const t0 = performance.now();
debugger;
if (performance.now() - t0 > 100) report('debugger_paused');
```

开了 DevTools 才会在 `debugger` 处暂停，没开会立即跳过。

**3. 控制台输出陷阱**

```javascript
const bait = /./;
bait.toString = function () {
  report('devtools_console_opened');
  return '';
};
console.log(bait);
```

向控制台输出时会调用 `toString`，只要 DevTools 开着就会触发。

**4. 原生函数篡改检测**

```javascript
if (!/native code/.test(Function.prototype.toString.call(window.fetch))) {
  report('fetch_hooked');
}
```

检测 `fetch`、`XMLHttpRequest`、`JSON.stringify` 等是否被 hook。

### 本脚本的暴露

| 手法 | 本脚本 |
|---|---|
| 高度差 | **不触发**，油猴注入不开 DevTools |
| `debugger` 计时 | **不触发** |
| 控制台陷阱 | **不触发**，脚本不往 console 输出对象 |
| 原生函数篡改 | **不触发**，不 hook 任何原生对象 |

这一项是本脚本做得最干净的地方——因为压根没开 DevTools。

**注意：** 如果你手动按 F12 去核对 DOM，或者在脚本里下断点，这一项立刻破功。

---

## 三、焦点与切屏

### 原理

```javascript
document.addEventListener('visibilitychange', () => {
  if (document.hidden) report('tab_hidden');
});
window.addEventListener('blur', () => report('window_blur'));
```

URL 里的 `monitorStatus` 参数就是控制这套逻辑的开关：`1` 开启上报，`0` 关闭。

部分版本还会记录：切屏累计时长、切屏次数、切屏时的截图。

### 本脚本的暴露

- 脚本在页面内运行，**不产生切屏**
- 不打开新窗口、不切换标签
- 只有你手动去别的窗口时才会触发，与脚本无关

**结论：不暴露。**

---

## 四、作答时间分布

这是第二致命的一项，也是**唯一可缓解**的一项。

### 系统会算的指标

| 指标 | 含义 | 机器特征 |
|---|---|---|
| 平均单题耗时 | 总时长 ÷ 题数 | 过低 |
| 耗时的标准差 | 离散程度 | 过小 |
| 耗时分布的偏度 | 长尾有多长 | 接近对称（正偏不足） |
| 相邻题的耗时相关性 | 是否均匀 | 无相关 |
| 首题耗时 | 进入答题到第一题 | 过短 |

真人作答的时间分布有明确特征：

- **右偏严重**：多数题 5–20 秒，少数题 2–3 分钟
- **方差大**：标准差通常是均值的 1.5 倍以上
- **有停顿**：中间会有几十秒的空白段（走神、翻资料、算草稿）
- **题目难度相关**：简单题快、计算题慢

### 本脚本的缓解

间隔取对数正态：

```javascript
d = base * exp(0.35 * z)    // z ~ N(0,1)
```

中位数 = `base`，尾部能到 45 秒。另有 6% 概率追加 8–28 秒长停顿。

这能通过"均匀随机"这一关，但**过不了更细的检验**：

```javascript
// 系统端可以这样算
const gaps = answerTimestamps.map((t, i) => t - (answerTimestamps[i - 1] ?? startTime));
const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
const cv = sd / mean;   // 变异系数

if (cv < 0.6) flag('节奏过于稳定');
```

本脚本的 `cv` 大约在 0.4–0.5。真人通常 1.2 以上。

**而且时间与题目难度完全不相关**——AI 模式下，最简单的判断题和最长的多选题耗时相同，这在统计上是一个明显的异常信号。

### 结论

可缓解，不可消除。想进一步接近，需要：把间隔做成"按题目长度加权"，并且在某几道题上留出 60 秒以上的思考空隙。

---

## 五、正确率与错误模式

### 系统能做的对比

1. 全卷正确率与班级分布比较（z-score）
2. 错题的知识点分布（机器错得"均匀"，人错得"集中"）
3. 与同账号历史成绩对比（突然从 60 分跳到 95 分）
4. 同一套卷子，多账号答案完全相同（AI 输出确定性极高）

### 本脚本的暴露

AI 模式下，模型对同一道题的答案高度稳定（`temperature: 0`），**多人共用同一模型会出现答案完全一致的账号簇**。

本地答案模式下，如果答案来源于同一份流传的标准答案，结果同理。

**这一项脚本无法处理**，它属于内容层面，不是交互层面。

---

## 六、网络与指纹

### 可能被看到的

| 项 | 本脚本 |
|---|---|
| 额外请求 | 直接发往 API 服务商，**不经过超星服务器** |
| 请求频率 | 每卷 8 次左右（10 题一批） |
| User-Agent | 不变，仍是你的浏览器 |
| TLS 指纹（JA3） | 不变 |

脚本用 `GM_xmlhttpRequest` 而不是页面 `fetch`，请求不在页面上下文中发出，超星的 `connect-src` CSP 和埋点钩子都看不到。

**但如果你在校园网内，出口流量会经过网络层设备。** 访问 `api.deepseek.com` 这类域名本身是可见的——不过这属于"用 AI 学习"，与考试无关。

**结论：超星侧看不到，网络层可见。**

---

## 七、`monitorStatus` 参数

考试 URL 上常见：

```
&monitorStatus=0&monitorOp=-1
```

| 值 | 含义 |
|---|---|
| `monitorStatus=0` | 监控关闭 |
| `monitorStatus=1` | 监控开启（切屏、人脸、截图都可能启用） |
| `monitorOp=-1` | 未执行监控操作 |

**`monitorStatus=0` 时，第三节（切屏）和部分截图上报不生效。** 这是本脚本相对安全的前提条件之一。

换到 `monitorStatus=1` 的卷子，风险等级要重新评估。

---

## 八、风险矩阵

按"系统能否在**不依赖人工审查**的情况下自动判定"排序：

| 检测项 | 自动判定难度 | 本脚本暴露 | 综合风险 |
|---|---|---|---|
| `isTrusted` 检查 | **极低**（一行代码） | 必然 | **高** |
| 时间分布 cv 值 | 低 | 部分 | 中高 |
| 多账号答案雷同 | 中（需聚合同卷数据） | AI 模式下高 | 中 |
| DevTools 特征 | 低 | 无 | 低 |
| 切屏 | 低 | 无 | 低 |
| 轨迹缺失 | 中（需自建模型） | 有 | 中低 |
| 滚动异常 | 低 | 无 | 低 |

**真正需要担心的是第一行。** 其余都是次要的。

---

## 八·五、2026 年的最新研究：两个行为特征就够

这一节是本文档最重要的部分，它直接回答"是不是必然被检测"。

### 关键论文

arXiv 2607.26935《What Does It Take to Detect an AI Agent? Minimal Feature Sets for Behavioral Detection under Browser Automation》，2026 年 7 月。

作者对 **17 个行为特征、9401 个特征子集**做了穷举搜索，结论是：

**只需要两个特征，就能 100% 召回所有 agent 流量，精确率 0.994，ROC-AUC 1.000。**

这两个特征是：

| 特征 | 定义 | 真人 | 脚本 |
|---|---|---|---|
| `mouse_event_rate` | 每秒 mousemove 事件数 | 20–80 | 0–2 |
| `teleport_click_ratio` | 点击前光标"瞬移"到目标的次数占比 | 接近 0 | 接近 1 |

另一个等价组合是 `{mouse_event_rate, click_duration_std}`（点击时长标准差）。

### 更关键的结论

论文明确写了：**这些信号在 GAN 生成轨迹、回放真人鼠标数据的情况下依然存在。**

原因：`teleport_click_ratio` 看的不是"轨迹像不像人"，而是"点击时鼠标是不是凭空出现在目标上"。只要脚本是"定位 → 点击"，中间没有连续移动，这个比值就趋近 1。

### 对本脚本的判定

| 特征 | 本脚本 | 说明 |
|---|---|---|
| `mouse_event_rate` | **极低** | 只在点击瞬间发 1–2 个 `mousemove`，全程无连续移动 |
| `teleport_click_ratio` | **≈ 1.0** | 每一题都是从"当前位置"直接跳到选项上点 |
| `click_duration_std` | 有随机，但样本量小 | 每题一次点击，统计特征不显著 |

**两个特征都踩满。** 换句话说：即使超星不做 `isTrusted` 检查，这两个指标也足以把本脚本识别出来。

### 业界现状

Akamai 2025 年的行为遥测研究给出了同方向的证据：**超过 98% 的 agent 请求中几乎没有鼠标移动**。他们用 Masked Autoencoder Transformer 把鼠标遥测当语言 token 处理，高准确率区分 agent 与稀疏的人类会话。

所以 2026 年的行业共识是：**行为层检测比 `isTrusted` 更难绕过，因为它看的是统计分布，而不是单个标志位。**

### 适用范围：这条结论对哪条路径成立

这一点必须写清楚，否则容易被过度推广。

论文的受试对象是 **Playwright 中介的自动化**，原文：

> "All five levels operate within Playwright-mediated automation."
> "The discriminative signal is a browser-automation artifact... Playwright does not emit the raw pointer-move and wheel-delta streams a physical input device produces."

它证明的是"Playwright 不产生物理输入设备的原始指针流"，这个缺失签名在 GAN 伪造、真人光标重放之下依然存在。它**不**证明"任何形态的自动化都无法消除痕迹"。

论文划定范围外还有三条路：

| 路径 | 能否解决 | 证据 |
|---|---|---|
| OS 级物理输入（XTest / SendInput / libei） | 缺失签名从原理上不成立 | vibesurfer `xtest_fake_input` 源码；仅 18★，无工程验证 |
| C++ 内核级补丁（camoufox） | coalesced events 已解决 | `input-coalescing-parity.patch` 让自动化事件参与鼠标合并管线；`trusted-automation-events.patch` 直接标记 trusted |
| CDP + 拟人引擎（CloakBrowser） | 受控基准 89% **页面访问**绕过 | 二进制闭源，数字自报且跨快照漂移，不可当事实 |

所以准确表述是：

- **对 Playwright / CDP 路径**：结论成立
- **对油猴脚本（本脚本）**：成立之外还多一条 `isTrusted` 恒为 false，**比论文描述的还差一档**
- **对 OS 物理输入 / 内核补丁**：论文不适用，但这些方案必须另起浏览器，登录态与设备指纹问题随之而来，且没有真实平台验证

**结论不变：本脚本所在的这条路径，跑不掉。**

---

## 八·六、现有反检测项目的能力边界

以下是 2026 年在维护、且有实测数据的项目。

| 项目 | 类型 | 解决什么 | 不解决什么 |
|---|---|---|---|
| **nodriver** | 无 webdriver 协议的 Chrome 驱动 | 协议层痕迹。2026 独立 benchmark 中 31 个目标零硬封，排名第一 | 行为特征、指纹细节 |
| **Patchright** | Playwright 的 Chromium 补丁 | 关闭 `Runtime.enable`、`Target.setAutoAttach` 等可被探测的 CDP 调用 | 行为特征 |
| **Camoufox** | 编译级 Firefox 定制 | JS 指纹（Canvas、WebGL、字体）。补丁编进引擎，不是注入 JS | 行为特征 |
| **CloakBrowser** | 指纹层方案 | 指纹一致性 | 行为特征 |
| **ghost-cursor**（JS） | 轨迹生成库 | `mouse_event_rate`、`teleport_click_ratio`——生成贝塞尔曲线路径、过冲回修正 | 需要 CDP 驱动，油猴用不了 |
| **cursor-humanizer**（Python） | 同上，Playwright 版 | 同上 | 同上 |
| **undetected-chromedriver** | 老牌方案 | 已过时，最后 PyPI 发布 2024-02 | 不推荐新项目 |

### 三层对抗模型

```
协议层  →  nodriver / Patchright        解决 "你是不是自动化框架"
指纹层  →  Camoufox / CloakBrowser      解决 "你的浏览器属性像不像人"
行为层  →  ghost-cursor / cursor-humanizer  解决 "你的操作像不像人"
```

**本脚本只做了协议层的规避（不开 DevTools），完全没有触及行为层。**

### 为什么我不能把 ghost-cursor 塞进来

| 约束 | 油猴脚本 | CDP 工具 |
|---|---|---|
| `isTrusted` | ❌ 恒为 false | ✅ true（走浏览器原生输入管线） |
| 连续光标移动 | ❌ 无法移动真实光标 | ✅ `page.mouse.move()` 逐点移动 |
| 登录态 | ✅ 直接复用当前标签 | ❌ 新浏览器实例，需重新登录 |
| 指纹 | ✅ 完全一致 | ❌ 新环境，指纹可能异常 |

**核心矛盾：能产生可信行为的工具必须另起浏览器，而另起浏览器就要重新登录——异地新设备登录本身又是一个异常信号。**

---

## 八·七、超星实际部署了什么

根据公开资料：

| 手段 | 证据来源 | 本脚本是否触发 |
|---|---|---|
| 人脸识别 + 过程抓拍 | 超星教师手册、多校教务处通知 | 手机端才有，网页端不涉及 |
| 切屏监控 | 教师手册明确列出 | **不触发** |
| 题目/选项乱序 | 教师手册明确列出 | 不影响（按位置填） |
| 作答时间记录 | 学校通知："详细保存每道题目的作答与提交时间记录" | **会记录，且可分析** |
| 多终端检测 | 平台更新日志 | 不涉及 |
| 代码注入检测 | 第三方描述（未经官方证实） | **会留下 DOM 痕迹**（面板节点、样式节点），详见第十一节 |
| `isTrusted` 检查 | **无公开证据** | 若启用则必然暴露 |
| 行为特征分析 | **无公开证据** | 若启用则必然暴露 |

**结论：超星明确部署了"时间记录"和"切屏监控"，但没有公开证据表明它做了 `isTrusted` 或行为特征分析。**

这一点的现实含义：本脚本在当前的超星上大概率不会被自动判定，但如果平台升级到 2026 年论文里的那套检测，会立刻失效。

---

## 九、如果要更安全

按有效性排序，越靠前越彻底：

**1. 不自动化（唯一根治）**

把答案整理成速查表，自己照着点。事件全部 `isTrusted: true`，时间分布天然真实。代价是慢。

**2. CDP 驱动 + 轨迹生成（唯一能同时过 isTrusted 和行为层的技术路线）**

组合起来是：

```
nodriver 或 Patchright     → 解决协议层
Camoufox（可选）            → 解决指纹层
ghost-cursor / cursor-humanizer → 解决行为层
```

CDP 的 `Input.dispatchMouseEvent` 走浏览器原生输入管线，产生 `isTrusted === true`；ghost-cursor 补上连续轨迹，`mouse_event_rate` 能到 30+，`teleport_click_ratio` 接近 0。

**代价：**
- 必须另起浏览器实例，无法复用当前登录态
- 需要重新登录，异地新设备登录本身就是异常信号
- 需要 Node / Python 环境
- 指纹即使打了补丁，也和你的日常浏览器不同

**收益与代价要自己权衡。技术上是可行的，工程上是麻烦的。**

**3. 人工点 + 脚本只负责高亮**

脚本把正确选项描红，人负责点。事件可信度满分，只是省了"找答案"的时间。

**4. 本脚本的定位**

它解决的是"已经知道答案、懒得点 72 次"的问题。**它不解决"不被发现"，这一点必须说清楚。**

---

## 十、直接回答："是不是只要用脚本就必然被检测"

分三种情况，结论完全不同：

### 情况一：对方只做低成本检测

DevTools 高度差、切屏、视口不滚动、间隔过于均匀。

**不是必然。** 本脚本已经全部规避。当前超星大概率停在这一层。

### 情况二：对方检查 `isTrusted`

一行 `if (!e.isTrusted) report()`。

**必然。** 页面内脚本无解，只有 CDP 或物理鼠标能过。

### 情况三：对方做行为特征分析

2026 年的主流做法。两个特征：`mouse_event_rate`、`teleport_click_ratio`。

**对本脚本：必然。** 而且比 `isTrusted` 更难绕过——它不看单个标志位，看的是统计分布；GAN 伪造轨迹、回放真人数据都还在论文里被识别出来了。

**限定**：论文的受试对象是 Playwright 中介的自动化，OS 级物理输入与内核级补丁不在范围内（见八·五末尾的适用范围）。本脚本是油猴注入，连 Playwright 都不如，落在范围内最深的位置。

### 所以"只要用脚本就必然被检测"这句话

**技术上成立，但含义要修正：**

- 不是"立刻被抓"，而是"**留下了可被识别的痕迹**"
- 痕迹是否存在 ≠ 对方是否在查
- 页面脚本必然留下两类痕迹：`isTrusted: false`、行为分布异常
- 当前超星没有公开证据表明它在查这两项

### 风险的时间维度

| 时间 | 判断 |
|---|---|
| 现在（超星现状） | 低。已知部署的是切屏监控 + 时间记录，未见行为分析 |
| 平台升级后 | 高。2026 年的检测论文已经给出可直接落地的两特征方案 |
| 学校专门审计 | 极高。人工比对时间序列即可发现异常 |

### 一句话

**没有任何一种"内置功能"能完全消除检测痕迹。能做的只是把痕迹从"一眼可见"降到"需要专门分析才能发现"。**

**唯一 100% 不可检测的方案是人的手。**

---

## 十一、脚本注入检测与对抗

前面十节讲的是"操作留下的痕迹"。这一节换一个方向：**平台不看你点了什么，只看页面里有没有多出东西。**

这是四层里**唯一可以靠工程手段消掉的一层**，因为查的是静态特征，不是运行时证据。

### 11.1 六种注入检测手法

#### 手法一：MutationObserver 监听 DOM 变更

最常用、成本最低。挂在 `body` 上，任何新增节点都会回调。

```javascript
new MutationObserver((records) => {
  for (const r of records) {
    for (const node of r.addedNodes) {
      if (node.nodeType !== 1) continue;
      const id = node.id || '';
      const cls = node.className || '';
      // 常见启发式：第三方前缀、fixed 定位、高 z-index、无业务含义的 id
      if (/panel|helper|overlay|mask/i.test(id + cls) ||
          getComputedStyle(node).position === 'fixed') {
        report({ type: 'injected_node', id, cls });
      }
    }
  }
}).observe(document.body, { childList: true, subtree: true });
```

**注意**：考试页面本身就在动态插入题目，平台不可能"body 一有新增就报警"，必须叠加特征判断（id 命名、定位方式、z-index）。所以伪装命名 + 挂到非 body 节点是有效的。

#### 手法二：CSP `report-uri` 上报违规注入

如果响应头里有：

```
Content-Security-Policy: style-src 'self'; script-src 'self'; report-uri /csp-report
```

那么任何 inline style 注入或 inline script 都会被浏览器拦截**并自动上报到服务器**。这是被动检测——脚本作者往往察觉不到自己已经被记录了。

判断方法：看考试页响应头有没有 `Content-Security-Policy`。没有开 CSP 的平台，这条检测不存在。

#### 手法三：`Function.prototype.toString` 检查原型是否被污染

```javascript
const native = Function.prototype.toString.call;
const check = (fn) => /\[native code\]/.test(native.call(fn));
if (!check(EventTarget.prototype.addEventListener)) report({ type: 'proto_hooked' });
```

专治"重写 `addEventListener` 来伪造事件"这类激进手段。本脚本**没有 patch 任何原型方法**，不命中。

#### 手法四：`Object.keys(window)` 枚举全局污染

脚本把变量挂到 `window` 上（`window.__answerList = ...`）会被一览无余。本脚本全部包在 IIFE 内，且 `@grant` 模式下运行在隔离世界，**不命中**。

#### 手法五：`new Error().stack` 查扩展 URL

脚本抛出的异常栈里如果出现 `chrome-extension://<id>/...`，就等于自报家门。

本脚本带 `@grant`，Tampermonkey 使用 sandbox 模式，运行在 **isolated world**：DOM 共享，但 JS 全局对象、原型链、Error 栈与页面隔离。页面捕获不到本脚本的异常栈，**不命中**。

这也是为什么"油猴脚本比手贴控制台安全"——手贴的控制台代码运行在页面主世界，异常栈、全局变量全部可见。

#### 手法六：`<style>` 节点检测

`GM_addStyle` 的实现在 Tampermonkey 里就是往 `document.head` 插一个 `<style>`，内容是脚本样式。MutationObserver 观察 `head` 的 `childList` 即可抓到。

```javascript
new MutationObserver((rs) => {
  rs.forEach(r => r.addedNodes.forEach(n => {
    if (n.tagName === 'STYLE' && /\.cxh-/.test(n.textContent)) {
      report({ type: 'injected_css' });
    }
  }));
}).observe(document.head, { childList: true });
```

**本脚本命中。** 这是最容易被抓的一条。

### 11.2 本脚本的暴露点排序（v1.1.0 状态）

| 暴露点 | 位置 | 命中哪种检测 | 等级 |
|---|---|---|---|
| 面板 `div#cxh-panel` 挂 `body` | `panel.id = 'cxh-panel'` + `document.body.appendChild(panel)` | 手法一（id 含 `panel`，`position:fixed`） | **高** |
| `GM_addStyle` 注入 `<style>` | 样式表含 `.cxh-` 前缀 | 手法六 + 可能触发手法二 | **中高** |
| 降级分支 `document.head.appendChild(st)` | 无 `GM_addStyle` 时 | 手法六 | 中 |
| `document` 上的 `mousemove` / `mouseup` 拖拽监听 | 面板拖动用 | 页面无法通过原型 hook 看到（隔离世界） | 低 |
| 挂载时机 `DOMContentLoaded` | — | 无特征 | 低 |
| 全局变量 / 原型污染 / Error 栈 | 无 | — | 无 |

**v1.3.0 已按方案 B+D 实装**：面板进 closed shadow root、样式关进影子树、host 用随机 id 挂 `documentElement`、拖拽监听改为按住期间临时挂载。上表前三条已消除，残留只有 host 节点本身。

**结论：真正要处理的是前两条。** 其余要么抓不到，要么没有区分度。

### 11.3 加固方案

#### 方案 A：`GM_registerMenuCommand`，零 DOM（最彻底）

不要面板，全部操作走油猴菜单：

```javascript
GM_registerMenuCommand('① 预览答案', () => startAi({ dryRun: true }));
GM_registerMenuCommand('② 自动填涂', () => startAi({ dryRun: false }));
GM_registerMenuCommand('⚙ 配置 AI', () => {
  const cfg = prompt('API 地址|模型|Key（用 | 分隔）', '');
  if (cfg) saveAiCfg(cfg.split('|'));
});
```

- 不产生任何 DOM 节点、不产生 `<style>` 节点
- 手法一、二、六全部失效
- **代价**：没有可视化面板；AI 配置靠 `prompt`，体验降级

#### 方案 B：closed shadow root + 随机 id + 样式进影子树

```javascript
const host = document.createElement('div');
host.id = 'x' + Math.random().toString(36).slice(2, 8);   // 随机 id，绕开命名启发式
host.style.cssText = 'position:fixed;z-index:2147483000;top:80px;right:16px;';  // 样式内联，不产生 style 节点
const shadow = host.attachShadow({ mode: 'closed' });     // 关键：closed

const style = document.createElement('style');
style.textContent = CSS;                                  // 样式关在影子树里
shadow.appendChild(style);

const panel = document.createElement('div');
panel.className = 'p';                                    // 类名不出影子树
shadow.appendChild(panel);

document.documentElement.appendChild(host);               // 挂 documentElement，避开 body 的 childList 观察
```

效果：

| 检测手段 | 结果 |
|---|---|
| `document.getElementById('cxh-panel')` | 找不到 |
| `host.shadowRoot` | **返回 `null`**（closed 模式外部不可访问） |
| `head` 里的 `<style>` | 不存在 |
| MutationObserver 看 `body` | 看不到（挂在 `documentElement`） |
| MutationObserver 看 `documentElement` | 能看到一个空 `div`，但 id 随机、无 class、无文本 |

**残留风险**：一个 `position:fixed` 且 z-index 极高的空 div 在逻辑上仍然可疑，但需要"专门针对"的启发式才能识别，和"id 叫 cxh-panel"完全不是一个量级。

#### 方案 C：伪装命名（最低成本）

`id="ans-panel-wrap"`、class 加平台前缀（如 `zt_`）、`z-index` 控制在正常弹窗区间（如 `9999` 而不是 `2147483000`）。

- 只改字符串，5 分钟
- 能过"关键词匹配"这类粗糙检测
- 过不了方案 B 能过的结构性检测

#### 方案 D：样式全内联（消除 style 节点）

不用 `GM_addStyle`，所有样式用 `el.style.cssText` 或 `setProperty` 逐条设置。

- 手法六彻底失效
- 代价：CSS 可维护性变差，伪类（`:hover`）、媒体查询写不了

#### 推荐组合

| 场景 | 组合 | 说明 |
|---|---|---|
| 想要面板，且要最大隐蔽 | **B + D** | 影子树内放样式（伪类仍可用），host 内联定位 |
| 想省事 | **C** | 改个名字而已，聊胜于无 |
| 只要结果不要界面 | **A** | 零痕迹，最彻底 |

### 11.4 扩展指纹：装没装油猴，是可以被探测的

这是调研中的一个**新发现**，前面提到过"第三方描述，未经证实"，这里给出来源。

#### 原理

网页可以尝试加载扩展内的资源：

```javascript
const img = new Image();
img.onload  = () => report({ ext: 'tampermonkey', installed: true });
img.onerror = () => {};
img.src = 'chrome-extension://dhdgffkkebhmkfjojejmpbldmpobfkfo/images/icon.png';
```

能 `onload` 说明扩展在、且资源被标记为 `web_accessible_resources`。

#### 公开证据

GitHub 项目 `abdurrahman-asad/linkedin-chrome-extension-fingerprinting` 用这套方法探测了 **6153 个 Chrome 扩展**，用于 LinkedIn 的候选人画像。学术侧有《Discovering Browser Extensions via Web Accessible Resources》（Chrome/Firefox 均要求跨域引用的扩展资源在 manifest 里显式声明）。

#### 对本脚本的含义

| 能测出什么 | 不能测出什么 |
|---|---|
| 你装了 Tampermonkey（扩展 ID 固定公开） | 你**是否在本站运行了**某个脚本 |
| 你装了哪些公开 ID 的扩展 | 脚本内容、答案、点击行为 |

**关键结论：扩展指纹只能证明"工具在场"，不能证明"工具在干活"。** 一个装了油猴但什么脚本都没跑的用户，和你在平台眼里是同一类。用"装了油猴"判定作弊，误伤面太大——这也是它至今没成为考试平台的判定依据的原因。

额外变化：Tampermonkey 官方在 2026-10-01 起调整了注入权限模型，新版本注入 userscript 需要额外授权。这会让部分旧探测路径失效，但不改变上面"只能测到扩展在场"的结论。

### 11.5 从 GitHub 项目里学到的三件事

调研了攻击方、同类实现、以及用户抱怨三类项目，结论如下。

**1. 攻击方的项目，就是最好的防御清单**

`linkedin-chrome-extension-fingerprinting` 的 README 把探测手法逐条列出。**任何一份"如何探测"的清单，反过来就是"如何不被探测"的清单。** 这比读十篇防御文章都直接。

**2. `closed shadow root` 的防御价值，是从"骂声"里反证出来的**

GitHub 上大量百度网盘视频下载类 userscript 的 issue 在抱怨同一件事：网盘用 `attachShadow({ mode: 'open' })` 时能拿到 `video`，改成 `closed` 之后就 `el.shadowRoot === null`，彻底没辙。

**上千个脚本作者的失败，反证了 closed 模式的有效性。** 这是方案 B 的直接依据。

**3. 同类项目的共同短板**

`Khihl-lucky/ChaoXing-AutoAnswer`（23★）等同类实现的普遍做法是：固定 id 面板 + `GM_addStyle` + 直接 `body.appendChild`。**没有一个是防注入检测的**，因为大家的默认假设都是"平台不查"。

这解释了为什么这一层长期没人做——不是做不到，是没意识到它可做。

### 11.6 这一层的结论

| 项目 | 判断 |
|---|---|
| 注入痕迹能否消除 | **能**。方案 A 或 B+D 可以消掉绝大部分静态特征 |
| 消除后还剩什么 | host 节点本身（随机 id 空 div）、扩展指纹（只能测到油猴在场） |
| 代价 | 面板实现复杂度上升，`closed` 模式下调试困难（无法在 DevTools 里选中内部元素） |
| 值不值得做 | **看威胁模型**。如果平台只做粗糙关键词匹配，方案 C 就够；如果做结构化检测，只有 B+D 有效 |

**必须说清楚的是：把这一层做到满分，也不会让脚本变"安全"。** `isTrusted: false`（第一层）和行为分布异常（第三层）依然存在，且都不可消除。

**注入检测是"能不能被一眼看出来"的问题；行为检测是"是不是机器"的问题。前者是工程问题，后者是物理问题。**

---

## 附：自查清单

用之前逐条过一遍：

- [ ] 卷子 URL 里 `monitorStatus=0`？
- [ ] 没有按 F12 核对 DOM？
- [ ] 间隔设置 ≥ 5 秒？
- [ ] AI 模式第一次先用了预览？
- [ ] 能接受"如果被查，`isTrusted` 会直接暴露"这个前提？

最后一条过不了，就不该用。

---

## 参考来源

- [What Does It Take to Detect an AI Agent? Minimal Feature Sets for Behavioral Detection under Browser Automation](https://arxiv.org/abs/2607.26935) — arXiv 2607.26935，2026-07，两特征检测的核心依据
- [Identifying Agentic Automation with Behavioral Telemetry](https://www.akamai.com/blog/security-research/identifying-agentic-automation-behavioral-telemetry) — Akamai，98% 的 agent 请求几乎无鼠标移动
- [Anti-Detect Browser Benchmark 2026: 7 Tools, 651 Verdicts](https://ianlpaterson.com/blog/anti-detect-browser-benchmark-patchright-nodriver-curl-cffi/) — nodriver / Patchright / Camoufox 实测排名
- [Undetected-ChromeDriver vs Patchright vs Camoufox](https://www.sparkproxy.io/blog/undetected-chromedriver-vs-patchright-vs-camoufox) — 三者定位与适用场景
- [Headless Chromium 点不动自定义组件？用 CDP 真实鼠标事件绕过](https://bbs.huaweicloud.com/blogs/509712) — CDP 输入绕过 `isTrusted` 的原理
- [Synthesizing human-like input events without tripping behavioral detectors](https://blog.crawlex.net/blog/synthesizing-human-input-events/) — CDP 为何产生可信事件
- [BeCAPTCHA-Mouse: Synthetic Mouse Trajectories and Improved Bot Detection](https://arxiv.org/pdf/2005.00890) — 轨迹伪造与检测的对抗基线
- [Ghost Cursor](https://www.npmjs.com/package/ghost-cursor) — 贝塞尔轨迹生成库
- [cursor-humanizer](https://pypi.org/project/cursor-humanizer/) — Playwright 版轨迹生成
- [超星智慧考试系统 · 教师使用说明](http://sharewh.chaoxing.com/share/note/2025bf51-2284-4154-8125-cc7f8fedf8b6/note_detail?appId=1000) — 官方列出的人脸、抓拍、切屏、乱序
- [课程平台更新日志](https://sharewh.chaoxing.com/share/c5b72c43-0f5f-452f-89c6-1c014c6cb9ec?t=3) — 多终端检测、离屏次数强制收卷

### 注入检测与扩展指纹

- [linkedin-chrome-extension-fingerprinting](https://github.com/abdurrahman-asad/linkedin-chrome-extension-fingerprinting) — 用 `chrome-extension://` 资源加载探测 6153 个扩展；攻击方视角的防御清单
- [Discovering Browser Extensions via Web Accessible Resources](https://arxiv.org/abs/1903.01209) — 扩展指纹的学术依据：`web_accessible_resources` 是探测可行性的前提
- [Khihl-lucky/ChaoXing-AutoAnswer](https://github.com/Khihl-lucky/ChaoXing-AutoAnswer) — 同类超星自动答题实现，作为"现有方案均未防注入检测"的对照样本
- [Tampermonkey 文档](https://www.tampermonkey.net/documentation.php) — `GM_addStyle` / `GM_registerMenuCommand` 行为说明与 2026-10 注入权限变更
