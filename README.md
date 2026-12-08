# ReTri · 网课助手

> 一个系统，三个平台，**一个文件**。装一次，打开谁家的课就自动认谁家。
> 自动看课、课中弹题、作业与考试答题。只用前端能做的那部分，不碰登录、不碰验证码、不碰正式考试。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-orange)](https://www.tampermonkey.net/)
[![Platforms](https://img.shields.io/badge/platforms-3-blue)](#平台能力)
[![Version](https://img.shields.io/badge/version-2.7.0-blue)](CHANGELOG.md)
[![Verify](https://img.shields.io/badge/verify-42%20%2B%2029%20%2B%2051%20%2B%2047%20passing-brightgreen)](scripts/verify.js)

---

## v2.7.0 更新：题库改成 API 直答

**不用再拼题库 JSON，填地址和 Key，模型看完题目直接给答案。**

主窗头部点「AI 答题」就打开配置面板：

- **默认 DeepSeek**：地址和模型已预填（`api.deepseek.com` / `deepseek-chat`），粘个 Key 就能用
- **一键切硅基流动**：注册链接带邀请码 `axOmWfWi`，双方都有额度
- **测试连通**：当场试接口，不用等到答题页才发现配错
- **Key 只存本机**：password 输入框，写进油猴存储，不上传、不进仓库
- **自动提交提示**：保存后自动判断「答题完成后」设置，没开自动提交会明确告诉你改哪

> 老入口没动：OCS 设置页的「题库配置」里嵌了同一套面板，想接 TikuAdapter 或自建题库照旧。

同时修掉真机复现的**双悬浮窗**，并再并入 4 项智慧树后端能力：完整离线启发式、自检熔断、看满 N 分钟自动暂停、课程中心只读扫描。

## v2.6.0 更新：前端重建 + 智慧树增强并入

这次不是换皮，是把两套代码里**真正跑通过的能力**合进一个文件：

- **前端重建**：设计令牌驱动的主题 v2——暖橙品牌色、信息分层卡片、按钮三态 + 点击脉冲、无障碍减弱动画。每个菜单、每个按钮点了都有面板内反馈。
- **在场让权**：你在电脑前时脚本不抢控制，离开 90 秒才接管（源自智慧树包 `15-presence.js`，14 项单测覆盖）。
- **拟人节奏**：0.3%/tick 概率、30~90 秒随机短暂停顿，配合在场让权，避免机器特征。
- **离线启发式**：零网络零 Key 的题干推理（绝对化词 / 判断题 / 以上都对 / 关键词重合），低置信直接返回 `null` 交人工——不瞎蒙。
- **真实学习统计**：只在视频真播放时计时（原实现暂停也计），记录 bank/llm/heuristic 来源分布与习惯分进度。
- **进展看门狗**：4/8/12/16 分钟分级提示，T4 交人，不替用户做决定。

> 这些能力原本在独立的智慧树包里跑着，但**没进统一版**。这次按「有单测 / 真机证据」筛过才合，红线不变：不 seek、不碰正式考试、验证码交人。

## 一个文件，三个平台

**ReTri 网课助手** = 经大量真实课程实测的稳定看课/答题内核 + 暖橙主题 v2 + 打印入口与题库自配通道。

只做三家：超星学习通 / 知到智慧树 / 雨课堂。其余站点不注入、不运行（`@match` 白名单收缩，edu.cn/org.cn 泛域名全部移除）。

**安装 / 更新地址（点一次，之后油猴自动检查更新）：**

https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/dist/rui-course-assistant.user.js

> 纯前端实现：只在平台页面能力范围内自动化，不碰登录、不碰验证码、不碰正式考试。付费题库入口已移除，题库可接社区接口或自建 TikuAdapter。

## 平台能力

| 能力 | 智慧树 | 学习通 | 雨课堂 |
|---|:---:|:---:|:---:|
| 自动看课 | ✅ | ✅ | ✅ |
| 自动跳下一节 | ⚠️ | ✅ | ⚠️ |
| 课中弹题 | ✅ | ⚠️ | ✅ |
| 作业 / 考试答题 | ✅ | ✅ | ✅ |
| AI 解题（OpenAI 兼容） | ✅ | ✅ | ✅ |
| 自检熔断 | ✅ | ✅ | ✅ |

## 界面预览（v2.7.0 真浏览器截图）

**API 直答**：主窗头部点「AI 答题」直接开面板，地址与模型已预填 DeepSeek，「测试连通」当场验证 Key：

| 配置面板 | 测试连通 |
|---|---|
| ![API 面板](docs/qa-screenshots-2.7.0/API直答-配置面板.png) | ![测试连通](docs/qa-screenshots-2.7.0/API直答-测试连通.png) |

**单悬浮窗**：智慧树页面上只留一个主窗，OCS 设置层默认收起，需要时点主窗「设置」展开：

![单悬浮窗](docs/qa-screenshots-2.7.0/API直答-单悬浮窗.png)

**三平台同一套界面**：

| 平台 | 首页 | 菜单展开 |
|---|---|---|
| 雨课堂 | ![雨课堂首页](docs/qa-screenshots-2.7.0/雨课堂-01-首页.png) | ![雨课堂菜单](docs/qa-screenshots-2.7.0/雨课堂-02-菜单.png) |
| 智慧树 | ![智慧树首页](docs/qa-screenshots-2.7.0/智慧树-01-首页.png) | ![智慧树菜单](docs/qa-screenshots-2.7.0/智慧树-02-菜单.png) |
| 学习通 | ![学习通首页](docs/qa-screenshots-2.7.0/学习通-01-首页.png) | ![学习通菜单](docs/qa-screenshots-2.7.0/学习通-02-菜单.png) |

**首页四个快捷入口各归其位**：使用须知 → README 锚点，GitHub → 仓库，更新日志 → 弹窗加载，如何关闭脚本 → 三步说明弹窗。每个按钮点击后都有面板内提示，不再「点了跟没点一样」。

**增强模块挂载实测**：

![增强模块](docs/qa-screenshots-2.7.0/增强模块-全部挂载.png)

完整截图见 [docs/qa-screenshots-2.7.0](docs/qa-screenshots-2.7.0)。

三个平台都能看课。区别在**切下一节的方式**：

- **学习通** 调页面自带的 `PCount.next()`，零 DOM 点击 —— 最干净
- **雨课堂** 按任务点顺序点下一个 `leaf-item`，页面出现异常文案会自动停手
- **智慧树** 只能用无点击路径（SPA 方法 / URL 深链 / 原生按钮），合成点击会被判脚本

---

## 和同类项目怎么对齐的

逻辑不是拍脑袋写的，关键路径逐条对照了 GitHub 上两个成熟项目的源码：

| 平台 | 对照来源 | 对齐结论 |
|---|---|---|
| 学习通 | [ocsjs/ocsjs](https://github.com/ocsjs/ocsjs) `cx.ts`（分支 5.0） | `PCount.next(count, chapterId, courseId, clazzId, '')` 参数与顺序一致；跳转前回写 `top._preChapterId`；任务点媒体选择器对齐为 `#video,#audio` |
| 雨课堂 | 同上 `yuketang.ts` | 任务点选择器 `div.leaf-item` / `.leaf-item-tag` / `[class*=yuanquangou]` 一致；倍速必须走 `.xtplayer.__vue__.player.options.speed` 再 `init()`；补上 AI 数字人视频选择器 |
| 智慧树 | 同上 `zhs.ts` | 弹题容器 `#playTopic-dialog`、目录 `clearfix.video`、完成标记 `time_icofinish`、倍速面板 `speedList`、当前项 `current_play` 全部一致 |

本轮的修补点（0.5.0）：

- **学习通**：`findVideo()` 从只认 `<video>` 扩展到 `#video,#audio` + 容器下钻，纯音频课程也能看；切节前补 `top._preChapterId`
- **雨课堂**：`getVideo()` 补 `.digital-human-video-element-selector`，AI 数字人课件也能接管
- **智慧树**：对照后确认无需改动，只补了证据链

---

## 安装

### 1. 装 Tampermonkey

[Chrome](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) · [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) · [Firefox](https://addons.mozilla.org/firefox/addon/tampermonkey/)

### 2. 装脚本（只有一个文件）

| 下载 |
|---|
| [rui-course-assistant.user.js](https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/dist/rui-course-assistant.user.js) |

点链接 → Tampermonkey 弹出安装页 → 点「安装」。

按域名自动识别平台：打开谁家的课就只跑谁家的逻辑，三家平台共用同一个文件。

> 打不开就用 [Releases](https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper/releases) 下载同名文件，直接拖进浏览器。

### 3. 打开网课页面

面板 / 工具条自动出现。

---

## 各平台怎么用

### 智慧树

<details>
<summary>功能与注意事项</summary>

**自动看课**：面板启动后自动播放，静音 + 倍速（硬上限 1.5×）+ 断点续播。

**三条铁律**（真机踩出来的，违反会立刻被处理）：

1. **绝不 seek** —— 任何拖动进度条都会触发腾讯 Turing 滑块，脚本解不了
2. **绝不合成点击目录** —— `isTrusted=false` 的 MouseEvent 会被判脚本并踢回学堂
3. **弹题优先用题库/LLM** —— 无答案时默认不蒙，宁可不答也不制造错答

**在场让权**：你坐在电脑前，脚本不动；离开 90 秒后才接管。

**自检熔断**：页面出现「检测到异常脚本」立即停止全部合成点击，前台提示交人工。

</details>

### 学习通

<details>
<summary>功能与注意事项</summary>

**自动看课**：面板 →「看课」页签 → 选倍速 → 开始。递归穿透 3 层 iframe，媒体识别覆盖 `<video>`、`<audio>` 与 `#video` / `#audio` 容器，播完调 `PCount.next()` 切节。

**两种答题模式**：

| 模式 | 输入 |
|---|---|
| 本地答案 | 粘贴 `C,B,B,D,A` 或 `1.C 2.B 3.AB` |
| AI 答题 | 填 API 地址 + Key + 模型名 |

**界面隔离**：整个面板运行在 closed shadow root 内，页面只看到一个随机 id 的空浮层。

**硬限制**：`event.isTrusted` 恒为 `false`，无法消除。详见 [DETECTION.md](packages/chaoxing/DETECTION.md)。

</details>

### 雨课堂

<details>
<summary>功能与注意事项</summary>

**自动看课**：工具条第一个 ▶️ 按钮，默认 1.5× 静音。播完自动切下一个未完成任务点。

**实时题**：WebSocket 拦截 `fetchtimeline` / `unlockproblem`，题目一出现就能拿到。

**答题**：走协议层 `POST /api/v3/lesson/problem/answer`，不产生 DOM 点击事件。

**代价**：接口一改就失效；`dt` 时间戳是伪造的，服务端可校验。

</details>

---

## AI 配置

三个平台各自独立存储（Tampermonkey 按脚本隔离），都支持任意 OpenAI 兼容接口：

| 服务 | API 地址 | 模型名 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com/v1/chat/completions` | `deepseek-chat` |
| 月之暗面 | `https://api.moonshot.cn/v1/chat/completions` | `moonshot-v1-8k` |
| 智谱 | `https://open.bigmodel.cn/api/paas/v4/chat/completions` | `glm-4-flash` |
| 本地 Ollama | `http://localhost:11434/v1/chat/completions` | `qwen2.5:7b` |
| OpenAI | `https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` |

Key 只存在本机脚本存储里，不上传。

学习通默认开启「只预览不填涂」——第一次跑先看模型答得准不准，再取消勾选。

---

## 自我验收（完成判别标准）

这个仓库有三个独立子项目，改动容易「构建成功但实际失效」。所以把「能用」拆成机器可判定的条目，跑一条命令出结论：

```bash
node scripts/verify.js
```

**判定规则：`必须项` 失败为 0 = 本轮迭代完成。** 有 `必须项` 失败就返回非 0，不允许提交。

检查分五类，共 89 项：

| 类别 | 检查什么 |
|---|---|
| 产物完整性 | 文件存在、UserScript 头、版本号、`@run-at`、`@match` 覆盖各平台域名 |
| 功能契约 | 每个平台的关键实现必须在产物里：`PCount.next`、`_preChapterId`、`#video,#audio`、`xtplayer`、`leaf-item`、`fetchtimeline`、`/api/v3/lesson/problem/answer`、`playTopic-dialog`、`SelfGuard` 等 |
| 安全基线 | 无硬编码 API Key / 私钥 / GitHub Token、无 `eval` / `new Function`、无明文 http 外链 |
| 能力声明 | `SKILL.md` 的能力矩阵必须覆盖三个平台 |
| 单文件包 | 三平台关键实现都在、域名门控完整、`@run-at document-start`、`@match` 覆盖三家 |

另有一条独立的接线检查，专治「改样式把按钮绑定改断」：

```bash
node scripts/check-wiring.js
```

它比对面板里的元素与代码里的引用，确认三件事：引用的 id 真的存在、13 个关键控件都绑了事件、看课/答题/保存都有状态反馈。当前 18 项全过。

配套的每平台门禁：

```bash
node scripts/build-all.js                 # 三平台构建
cd packages/zhihuishu && node test/run.js # 智慧树 762 项单测
```

**每轮改动的固定闭环**：改代码 → 构建 → `verify.js` → 平台单测 → 提交。任何一环不过就停下来修，不带病提交。

`verify.js` 支持 `--json`（给 CI 消费）和 `--strict`（警告也算失败）。

---

## 给 Agent 的技能包

`skills/` 下是三份平台操作知识：页面怎么认、元素怎么找、操作按什么顺序、哪里不能碰。

| 技能 | 内容 |
|---|---|
| [智慧树](skills/platform-zhihuishu/SKILL.md) | 视频接管、弹题处理、无点击切节路径 |
| [学习通](skills/platform-chaoxing/SKILL.md) | `#video,#audio` 识别、`PCount.next` 切节、填涂节奏 |
| [雨课堂](skills/platform-yuketang/SKILL.md) | Vue 实例倍速、任务点切节、WebSocket 实时题 |

**没有做「操控电脑的 MCP」**，原因写在 [skills/README.md](skills/README.md)：误点提交不可撤销、账号风险不可控，而且和页面内脚本能力重复。技能包只提供知识，执行由人或用户明确授权的工具完成。

脚本负责「一直在」，Agent 负责「想清楚」——这是两者的分工。

## 检测边界（必须说清楚）

**不存在"完全不被发现"的前端脚本。**

| 层 | 内容 | 能否消除 |
|---|---|---|
| 静态注入痕迹 | 面板节点、样式节点 | ✅ 学习通用 closed shadow root 已消除 |
| `event.isTrusted` | 脚本点击恒为 false | ❌ 浏览器硬限制 |
| 行为统计分布 | 鼠标事件密度、点击前瞬移 | ❌ 运行时事实 |
| 服务端审计 | 作答时长、IP、设备 | ❌ 不在前端控制范围 |

平台实际部署强度不同：**智慧树已在查 `isTrusted`**（有前端源码实证），学习通无公开证据，雨课堂未知。

完整分析：[学习通检测报告](packages/chaoxing/DETECTION.md) · [三平台反检测研究](docs/RESEARCH.md)

---

## 仓库结构

```
rui-course-assistant/
├── dist/
│   └── rui-course-assistant.user.js   唯一正式产物（三平台单文件）
├── packages/
│   ├── base/base-ocs.user.js          OCS 内核底座（唯一构建输入）
│   ├── zhihuishu/                     自研智慧树包（增强逻辑来源，独立产物）
│   ├── chaoxing/                      学习通看课 + 考试答题 + 检测文档
│   └── yuketang/                      WebSocket 拦截 + 实时题 + 看课
├── scripts/
│   ├── build-dist.js                  统一版构建（替换 + 末尾追加模块）
│   ├── theme-v2.js                    主题令牌 v2
│   ├── enhance-modules.js             5 个并入的增强能力（独立 IIFE）
│   ├── verify.js                      产物验收
│   ├── check-wiring.js                按钮接线检查（含 OCS 首页按钮组）
│   ├── qa-buttons.js                  按钮点击 E2E
│   └── qa-release.js                  三平台截图 + 增强模块验收
├── docs/qa-screenshots-2.7.0/         三平台真浏览器截图
├── skills/                            给 Agent 的三平台操作技能包
└── README.md
```

### 开发

```bash
node scripts/build-dist.js      # 构建统一版（v2.7.0）
node scripts/verify.js          # 产物验收 41 项
node scripts/check-wiring.js    # 按钮接线 29 项
node scripts/qa-buttons.js      # 按钮点击 E2E 15 项
node scripts/qa-release.js      # 三平台截图 + 增强模块 35 项
```

各平台包内可独立构建（智慧树 `node build.js`，雨课堂 `npm install && npm run build`）。

---

## 使用须知

- **只填不交**：学习通与智慧树默认不自动交卷，交卷永远手动
- **不做正式考试**：教育部令第 41 号覆盖章节测试与期末考试，行业头部项目全部划线「不支持正式考试」
- **验证码交人**：遇到滑块 / 人脸，脚本停手，不尝试破解
- **自担风险**：这是技术项目，不构成任何合规建议。用不用、怎么用，自己判断

## 协议

MIT
