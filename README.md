# ReTri · 网课助手

> 一个系统，三个平台，**一个文件**。装一次，打开谁家的课就自动认谁家。
> 智慧树 / 学习通沿用既有看课、题库与直答内核；**雨课堂 v2.8.0 由 ReTri 暖橙工作台 + 全量融合学习引擎接管**。

[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-orange.svg)](LICENSE)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-orange)](https://www.tampermonkey.net/)
[![Platforms](https://img.shields.io/badge/platforms-3-blue)](#平台能力)
[![Version](https://img.shields.io/badge/version-2.8.0-blue)](CHANGELOG.md)
[![Tests](https://img.shields.io/badge/tests-273%20passing-brightgreen)](CHANGELOG.md#280-2026-12-22)

---

## master 仓库融合（2026-12-22）

默认分支 `master` 以前停在旧智慧树独立工程与早期 ReTri 合版；ReTri 统一版则从另一条根提交一路开发到 v2.8.0。两条历史没有共同祖先：合并基为空，曾各有 **186 / 34** 个独有提交。所以不是普通的分支落后，而是同一仓库的两套历史并行。

现在用真正的双父合并把两边接在默认 `master` 上，不改写任何一边的历史：

- **统一版仍是已经验收的 v2.8.0**，[唯一正式产物](dist/rui-course-assistant.user.js)内容与公开 Release 附件一致（SHA-256 `cc180f4540e4e92534665c99a5faf14871c85c38ea018db8627a6f954e8c6fdf`）。
- **master 独有的旧工程没有丢**：最新智慧树内核 v0.6.74 及它自己的 21 个 src 模块、test/tools、截图、历史文档、独立产物完整归档到 [packages/zhihuishu](packages/zhihuishu)。原 ReTri 分支里的旧副本只到 v0.6.71，保留它当归档会丢失 master 后续的 v0.6.72/73/74 修复，所以归档取 master 的较新版本。
- **根目录只留统一版**：master 里被统一版覆盖的旧 [rui 产物](dist/rui-course-assistant.user.js)已升级为 v2.8.0；早已退役、被统一底座取代的旧 `dist/rei-course-assistant.user.js` 不再放到根发布目录，它仍保存在 master 父提交中可随时取回。
- **工程门禁合流**：[CI](.github/workflows/ci.yml) 分别验证统一版 231 项逻辑/契约回归和归档内核 755 项单测；根 [package.json](package.json) 提供 `npm run build` / `npm test` / `npm run test:browser` / `npm run test:legacy`。测试不再写死某台电脑的依赖绝对路径。
- **可回滚**：合并前 master 的快照标签为 `snapshot-20261222-master-before-fusion`（指向 `56f6aff`）；v2.8.0 标签仍指向合并前的 `d337bc8`。回滚默认分支不应删历史或强推。

---

## v2.8.0 更新：雨课堂全量融合

按斯瑞提供的 **YuketangGoodbye v2.5.1 完整源码**（翔子酱，GPL-3.0）学习并整包融合：雨课堂不再只跑旧的静默续播，而是由原上游全部学习逻辑驱动，外层重做成 ReTri 的暖橙工作台。

### 三步开始

1. **模型配置**：打开雨课堂页面，页面左上默认出现可拖动的暖橙工作台，点「模型配置」。默认 DeepSeek，可切 Moonshot / DashScope / OpenAI / Gemini / 自定义；填 API Key，需要时点「获取列表」选模型，或手填模型名，保存并关闭。
2. **开始学习**：回到学习页点「开始学习」。脚本按当前网址识别 `v2/web` 目录、`pro/lms` 连播、直播课件或考试系统，并在运行日志里逐条说明进入哪个任务、做了什么。
3. **看日志与收尾**：成功为绿色、提醒为橙色并带时间。左下「清除进度」只清当前课程和 `pro/lms` 集数；「?」随时看三步说明；「−」收成 `R RETRI` 64×64 小标，点它恢复。

### 融合了什么

- **雨课堂 v2 目录与合集**：遍历课程日志，识别 `shipin` 视频、`tuwen` 图文、`taolun` 讨论、`zuoye` 作业、`kaoshi` 考试、`piliang` 批量、`kejian` 课件、`ketang` 课堂；展开批量合集逐项处理。视频进页后静音、默认 2×、监听暂停续播、轮询任务完成；音频、讨论、课件、内嵌视频均有对应流程。
- **作业、考试与课件**：`html2canvas` 截图 → `Tesseract` 简体中文 OCR → 多模型判定题型给答案 → 单选题/判断题/多选题点选提交；整份导航、已选跳过、最终交卷确认；含正式考试自动开始、等待成绩页与退出。课件 Swiper 逐页停留与视频进度到末尾检测照旧。
- **直播 PPT 与 pro/lms**：直播全屏页用 `MutationObserver` + 定时器抓题作答；`pro/lms` 新旧入口分别处理目录点击、下一集、集数持久化、20 秒无视频刷新重入，并保留上游切屏事件钩子。
- **上游配置预设与状态**：六家服务商预设与 `/models` 动态列表、模型手动输入、`GM_*` + `localStorage` 双写回填；日志、进度、集数与上游键名兼容。
- **源码入口**：完整函数与分支见 [融合引擎源码](packages/retri-lab/retri-lab.js)；上游作者署名保留在文件头与产物。

### 许可与依赖

- 从 v2.8.0 起整包按 **GPL-3.0-or-later** 分发（完整正文见 [LICENSE](LICENSE)）；原 ReTri MIT 副本保留为 [LICENSE-MIT-RETRI](LICENSE-MIT-RETRI)。再分发请保留署名与相同许可。
- 雨课堂 OCR 依赖两个 `@require`：jsDelivr 的 `html2canvas@1.4.1`、unpkg 的 `tesseract.js@v2.1.0`。首次识别需联网获取识别语言数据；若脚本管理器拦截外部依赖，工作台会提示 `OCR 依赖未加载`。
- API Key 只存本机油猴存储与页面 `localStorage`（上游 `ykt_ai_conf`），不要提交配置、截图或日志中的私密内容。

> 本次真实验收范围：真 Chrome 注入最终产物，在仿真学习页验证界面、配置、交互；OCR/模型/考核流程用本地桩与行为单测验证。没有登录真实账号或实际参加正式考试；平台改版、验证码、真人监考或网络拦截仍需按页面日志人工处理。

## 一个文件，三个平台

**ReTri 网课助手** = 智慧树 / 学习通沿用既有看课与答题内核；雨课堂由 v2.8.0 暖橙工作台 + 全量融合引擎接管。一个产物装进 Tampermonkey，不依赖后端服务。

只做三家：超星学习通 / 知到智慧树 / 雨课堂。主页名校验白名单覆盖 `*.yuketang.cn`、`*.gdufemooc.cn`、`*.xuetangx.com`；雨课堂这三家域名只执行新引擎，避免新旧悬浮窗和播放器双接管，其他平台走原逻辑。

**安装 / 更新地址（点一次，之后油猴自动检查更新）：**

https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@v2.8.0/dist/rui-course-assistant.user.js

> 付费题库入口已移除，题库可接社区接口或自建 TikuAdapter。雨课堂 v2.8 按用户要求保留上游的全部自动作答/提交/讨论/考试流程，具体行为与依赖见本页开头；使用前请确认所在课程允许的范围。

## 平台能力

| 能力 | 智慧树 | 学习通 | 雨课堂 |
|---|:---:|:---:|:---:|
| 自动看课 | ✅ | ✅ | ✅ |
| 自动进入下一任务 / 集数 | ⚠️ 受无点击限制 | ✅ | ✅ 上游目录/下一集流程 |
| 课中 / 直播 PPT 弹题 | ✅ | ⚠️ | ✅ |
| 作业 / 考试作答与提交 | ✅ | ✅ | ✅ 含整卷导航、交卷、正式考试自动开始/等成绩 |
| 多模型解题 | ✅ OpenAI 兼容 | ✅ OpenAI 兼容 | ✅ 六家预设 + 自定义 + OCR |
| 批量合集 / 课件逐页 / 讨论自动评论 | — | — | ✅ |
| 自检熔断 | ✅ | ✅ | — 新引擎使用上游流程与日志 |

## 界面预览（v2.8.0 真 Chrome 仿真验收）

以下是最终产物注入真 Chrome 后的 548×438 暖橙工作台，页面为本地仿真学习页，接口使用测试桩，不含个人账号或真实 Key。

| 初始三步指引 | 模型配置（默认 DeepSeek） |
|---|---|
| ![初始三步](docs/qa-screenshots-2.8.0/01-学习台-初始三步.png) | ![模型配置](docs/qa-screenshots-2.8.0/03-模型配置-默认DeepSeek.png) |
| **获取模型并保存成功（绿色日志）** | **网址不匹配（按钮复位 + 橙色提醒）** |
| ![保存成功](docs/qa-screenshots-2.8.0/04-已保存-成功日志.png) | ![运行日志](docs/qa-screenshots-2.8.0/06-运行日志-不匹配提示.png) |

最小化小标：![最小化](docs/qa-screenshots-2.8.0/05-最小化-R-RETRI.png)　完整整页截图与 JSON 报告见 [docs/qa-screenshots-2.8.0](docs/qa-screenshots-2.8.0)。v2.7.0 旧界面预览仅保留作历史截图，不代表当前雨课堂界面。

### 各平台进入下一节的路径

- **学习通**：调页面自带的 `PCount.next()`，零 DOM 点击。
- **智慧树**：沿用无点击路径（SPA 方法 / URL 深链 / 原生按钮）。
- **雨课堂 v2.8**：`v2/web` 逐项进入目录任务，完成后返回并继续下一项；`pro/lms` 通过页面下一集按钮/目录状态推进；`lesson/fullscreen` 监听翻页题目；考试系统整卷处理后等待成绩页。细节以上方融合说明与源码为准。

---

## 早期版本的对齐记录（智慧树 / 学习通仍沿用）

以下记录 v0.5–v2.7 对旧内核的对照与修补；v2.8.0 起雨课堂域名不再执行这一旧内核，而以本页上方的全量融合引擎为准。

| 平台 | 对照来源 | 对齐结论 |
|---|---|---|
| 学习通 | [ocsjs/ocsjs](https://github.com/ocsjs/ocsjs) `cx.ts`（分支 5.0） | `PCount.next(count, chapterId, courseId, clazzId, '')` 参数与顺序一致；跳转前回写 `top._preChapterId`；任务点媒体选择器对齐为 `#video,#audio` |
| 雨课堂（v2.7 及以前的旧内核） | 同上 `yuketang.ts` | 旧内核曾对齐 `div.leaf-item` / `.leaf-item-tag` / `[class*=yuanquangou]`、`.xtplayer.__vue__.player.options.speed` 与 AI 数字人选择器；v2.8 起雨课堂改用上游完整引擎 |
| 智慧树 | 同上 `zhs.ts` | 弹题容器 `#playTopic-dialog`、目录 `clearfix.video`、完成标记 `time_icofinish`、倍速面板 `speedList`、当前项 `current_play` 全部一致 |

当时的修补点（0.5.0）：

- **学习通**：`findVideo()` 从只认 `<video>` 扩展到 `#video,#audio` + 容器下钻，纯音频课程也能看；切节前补 `top._preChapterId`
- **雨课堂（旧内核，已被 v2.8 替代）**：`getVideo()` 曾补 `.digital-human-video-element-selector`，用于 AI 数字人课件
- **智慧树**：对照后确认无需改动，只补了证据链

---

## 安装

### 1. 装 Tampermonkey

[Chrome](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) · [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) · [Firefox](https://addons.mozilla.org/firefox/addon/tampermonkey/)

### 2. 装脚本（只有一个文件）

| 下载 |
|---|
| [rui-course-assistant.user.js](https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@v2.8.0/dist/rui-course-assistant.user.js) |

点链接 → Tampermonkey 弹出安装页 → 点「安装」。

按域名自动识别平台：打开谁家的课就只跑谁家的逻辑，三家平台共用同一个文件。雨课堂新工作台依赖脚本管理器加载 `@require` 与跨域请求 `@connect`，首次使用请允许 Tampermonkey 的网络请求授权。

> 打不开就用 [v2.8.0 Release](https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper/releases/tag/v2.8.0) 下载同名脚本文件，直接拖进浏览器。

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

### 雨课堂（v2.8.0 全量融合引擎）

<details open>
<summary>功能、页面分支与注意事项</summary>

**入口**：装好后打开雨课堂 / 粤港澳 / 学堂在线对应页面，左上角出现可拖动的暖橙「ReTri 雨课堂学习台」。这是独立工作台，不是 v2.7 的旧 OCS 浮窗；旧实时题协议由新引擎的上游 DOM/OCR 流程替代。

**模型配置**：首次默认 DeepSeek，预设 API 地址只读带入（自定义服务商可填地址）；输入 Key（密码框）→ 可选「获取列表」拉取 `/models` → 选择或手填模型 →「保存并关闭」。保存后日志变绿，刷新仍从本机配置回填。

**自习连播 / v2/web 目录**：

- 遍历课程日志中的任务，已完成的按页面完成标记跳过；视频进入后等待播放器，默认静音、2 倍速，监听播放提示并在暂停时恢复，按进度轮询到完成，再返回目录处理下一项。
- 音频、图文、讨论、课堂分支各有独立处理；图文/讨论会定位首条正文、填编辑器并点发布，用于满足讨论任务。
- 批量合集先展开任务容器再逐项进入；课件按页停留（上游 `pptTime=3000` ms），遇到内嵌视频则检查进度显示到末尾。作业/考试进入 OCR + 模型作答流程。

**刷题与考核**：对当前题目区域截图为白底 2× PNG，再用 Tesseract `chi_sim` 识别文字；提示词要求模型只返回「正确答案：对/错」或 A–F。对错映射 A/B，单选/多选按对应 label 点击，然后找局部或全局「提交」按钮。整份考核按题目导航逐题处理、跳过已选，最后交卷并确认；正式考试页可自动开始、等待成绩页并退出。

**直播 PPT / pro-lms 与考试系统**：`/lesson/fullscreen` 用 DOM 监听 + 定时器持续发现题目；`/pro/lms` 分新旧页面，旧页按目录点击视频，新页从当前集开始，处理视频或等待、完成后点下一集，并用本地集数避免重入。考试域名 `examination.xuetangx.com` 自动走考试流程。

**停止 / 清理**：当前版本按上游完整保留自动流程，没有单独的“暂停连播”开关；关闭或刷新页面会中止当前页面脚本。工作台左下「清除进度」只删除当前课程在本机的进度与 `pro_lms_classCount`，不是立即暂停正在执行的循环，也不会清掉 API 配置或其他课程。需要停手就直接关闭该页面。出现警告请先看日志，若页面结构变化或选项未匹配，需人工核对后操作。

**已知边界**：上游流程依赖页面 DOM、Element UI 类名、网络与模型输出；真实平台改版、OCR 错字、模型拒绝或验证码/外部监考会导致失败，不保证答案正确。本次没有对真实账号正式考试做端到端实测。API Key 会保存在本机油猴存储与页面 `localStorage`，敏感环境请勿共用浏览器配置。

</details>

---

## AI 配置

**雨课堂 v2.8** 用暖橙工作台自己的「模型配置」，与旧 OCS 配置分开。上游预设六家：DeepSeek、Moonshot（月之暗面）、DashScope（通义千问兼容接口）、OpenAI、Gemini、自定义。OpenAI 兼容接口走 `/chat/completions` 与 Bearer Auth，Gemini 走 `:generateContent` 且 Key 放 URL 参数；模型可用预设、`/models` 返回列表或手填。配置同时写 `GM_setValue('ykt_ai_conf')` 与 `localStorage['ykt_ai_conf']`，界面不提供第三方测试连通按钮，日志会报告模型列表、请求错误与作答结果。

**智慧树 / 学习通** 沿用旧 OCS 的独立配置，支持任意 OpenAI 兼容接口：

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

改动容易「构建成功但实际失效」，所以把「能用」拆成机器可判定的条目。先在仓库根目录构建唯一产物，再跑全量回归：

```bash
npm install                             # 根目录安装 jsdom / puppeteer-core
npm run build                           # 等价于 node scripts/build-all.js
npm test                                # 231 项逻辑/契约回归（下面前五条）
npm run test:browser                    # 42 项真 Chrome 验收；CHROME_PATH 可覆盖浏览器路径
```

逐项运行时仍可直接执行 `node scripts/verify.js`（43）、`node scripts/check-wiring.js`（29）、`node scripts/test-llm-direct.js`（51）、`node scripts/test-yuketang-silent.js`（41）、`node scripts/test-yuketang-merge.js`（67）与 `node scripts/qa-yuketang-2.8.js`（42）。

**判定规则：失败为 0 才算本轮通过。** 任一条目失败进程返回非 0，不带病交付。

| 门禁 | 本次实测 | 覆盖重点 |
|---|---:|---|
| `verify.js` | 43 / 43 | 唯一产物、版本与 GPL 头、七个 @match、功能契约、无硬编码凭据、语法 |
| `check-wiring.js` | 29 / 29 | OCS 主窗按钮 id 存在、事件绑定、状态反馈与主题样式 |
| `test-llm-direct.js` | 51 / 51 | 旧 OCS AI 配置、Provider、Key 不回显/不进产物 |
| `test-yuketang-silent.js` | 41 / 41 | 旧 OCS `v2_watch` / `ai_watch` 的既有不 seek、不主动暂停等基线 |
| `test-yuketang-merge.js` | 67 / 67 | 产物内嵌完整引擎、29 个函数/关键分支、OCR 选项与错误、OpenAI/Gemini/Key 校验、单选/判断/多选、整卷 OCR→模型→点击→交卷确认、考试开始/成绩等待 |
| `qa-yuketang-2.8.js` | 42 / 42 | 真 Chrome：单窗挂载、暖橙初始三步、设置面板无溢出、拉取模型、保存/刷新回填、GM+localStorage、清进度保留其它课程、拖动/最小化、无效网址复位与橙色警示、三家域名接管 |
| **合计** | **273 / 273** | 本次执行时间 2026-12-22；单元/集成使用本地桩，真浏览器使用仿真页面 |

`test-yuketang-silent.js` 验证的是仍保留在旧包中的 OCS 函数；在雨课堂三家域名上 v2.8 新引擎先接管，旧包被门控跳过。`test-yuketang-merge.js` 动态载入真实模块内部函数，不直接调用生产网络；`qa-yuketang-2.8.js` 截图写入 [docs/qa-screenshots-2.8.0](docs/qa-screenshots-2.8.0)，报告为其中 `report.json`。

`verify.js` 支持 `--json`（给 CI 消费）和 `--strict`（警告也算失败）。

**归档的智慧树独立内核（v0.6.74）**另有一套基线，不计入上表统一版的 273 项：

```bash
node packages/zhihuishu/tools/check-dist-fresh.js
node packages/zhihuishu/tools/check-test-registry.js
npm run test:legacy
node packages/zhihuishu/tools/check-docs-consistency.js --tests 755
```

它构建的是 [包内独立产物](packages/zhihuishu/dist/zhihuishu-helper.user.js)，只用于保留和验证旧内核；统一版发布始终只认 [根产物](dist/rui-course-assistant.user.js)。

---

## 早期平台技能包（雨课堂条目仅历史）

`skills/` 下保留三份早期平台知识；智慧树、学习通仍可参考，雨课堂条目描述 v2.8 之前的旧 OCS 内核，不再是当前雨课堂行为说明。雨课堂开发与验收请以本页 v2.8 段落、[全量引擎源码](packages/retri-lab/retri-lab.js)与 [更新日志](CHANGELOG.md)为准。

| 技能 | 内容 |
|---|---|
| [智慧树](skills/platform-zhihuishu/SKILL.md) | 视频接管、弹题处理、无点击切节路径 |
| [学习通](skills/platform-chaoxing/SKILL.md) | `#video,#audio` 识别、`PCount.next` 切节、填涂节奏 |
| [雨课堂](skills/platform-yuketang/SKILL.md)（历史） | v2.7 及以前的旧 OCS Vue 实例倍速、任务点切节、WebSocket 实时题；v2.8 已由全量融合引擎替代 |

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

平台实际部署强度不同：**智慧树已在查 `isTrusted`**（有前端源码实证），学习通无公开证据，雨课堂 v2.8 以上游 DOM 流程重做且保留其切屏事件钩子，实际平台检测与服务端审计未知。

完整分析：[学习通检测报告](packages/chaoxing/DETECTION.md) · [三平台反检测研究](docs/RESEARCH.md)

---

## 仓库结构

```
rui-course-assistant/
├── package.json                      根脚本与测试依赖
├── .github/workflows/ci.yml          统一版 + 归档内核两套自动化门禁
├── dist/
│   └── rui-course-assistant.user.js   唯一正式产物（三平台单文件，约 1.14 MB）
├── packages/
│   ├── base/base-ocs.user.js          OCS 旧内核底座（其他平台沿用）
│   ├── retri-lab/retri-lab.js         v2.8 雨课堂全量融合引擎（暖橙工作台 + 上游全部逻辑）
│   ├── zhihuishu/                     智慧树独立内核 v0.6.74：src/test/tools/docs/assets 与自己的 dist，完整归档
│   ├── chaoxing/                      学习通看课 + 考试答题 + 检测文档
│   └── yuketang/                      早期 WebSocket 雨课堂包（历史来源）
├── scripts/
│   ├── build-all.js                   调用统一版构建
│   ├── build-dist.js                  UserScript 头 + 域名门控 + 追加融合引擎
│   ├── theme-v2.js                    暖橙主题令牌 v2
│   ├── enhance-modules.js             旧平台增强能力（独立 IIFE）
│   ├── verify.js                      产物验收 43 项
│   ├── check-wiring.js                旧主窗按钮接线 29 项
│   ├── test-llm-direct.js             旧 API 直答单测 51 项
│   ├── test-yuketang-silent.js        旧雨课堂静默基线 41 项
│   ├── test-yuketang-merge.js         v2.8 融合契约 + 行为单测 67 项
│   ├── test-all.js                    统一版逻辑回归总入口
│   ├── lib/deps.js                    依赖解析：根优先、包内回退，无本机绝对路径
│   └── qa-yuketang-2.8.js             真 Chrome 注入最终产物验收 42 项
├── docs/qa-screenshots-2.8.0/         v2.8 真 Chrome 截图与 report.json
├── docs/qa-screenshots-2.7.0/         历史界面截图
├── LICENSE                            GPL-3.0-or-later 完整正文
├── LICENSE-MIT-RETRI                  原 ReTri MIT 许可副本
├── CHANGELOG.md                       版本记录（2.8.0 在最上方）
├── skills/                            早期平台操作知识（雨课堂行仅历史）
└── README.md
```

### 开发

```bash
npm run build                          # 构建唯一产物 v2.8.0
npm test                               # 231 项逻辑与契约回归
npm run test:browser                   # 42 项真 Chrome 仿真验收
npm run test:legacy                    # 755 项旧内核独立单测
```

协作与两套版本的修改规则见 [CONTRIBUTING.md](CONTRIBUTING.md)。归档包内保留独立研究脚本；雨课堂当前交付只认 `dist/rui-course-assistant.user.js`，不要用旧 `packages/yuketang` 或归档 `packages/zhihuishu/dist` 的单包产物覆盖它。

---

## 使用须知

- **智慧树 / 学习通**：沿用旧内核默认，学习通默认只预览不填涂；这两家不因本次雨课堂升级而改变。
- **雨课堂 v2.8**：按用户提供的完整上游直接融合，作业/考试会自动选择并提交，整卷结束会尝试交卷/提交确认，正式考试页会自动开始、等成绩、退出，讨论会自动发布；这些动作由页面内脚本自动执行，没有逐题人工确认。
- **验证码 / 监考 / 平台拦截**：新引擎没有验证码识别模型；遇到滑块、人脸、真人监考或平台提示需人工处理，OCR 识别和模型答案也可能错。
- **使用范围**：这是本地开发与测试项目，自动化提交、账号访问和平台规则由使用者自行判断；不要把私密 Key、真实账号信息或未脱敏日志提交到仓库。

## 协议

整体 **GPL-3.0-or-later**（并入 GPL-3.0 的 YuketangGoodbye 后组合分发）。完整条款见 [LICENSE](LICENSE)；原 ReTri MIT 副本见 [LICENSE-MIT-RETRI](LICENSE-MIT-RETRI)。`雨课堂全量融合引擎`署名：上游翔子酱，ReTri 集成修改 huanweide。
