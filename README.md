# Rui · 瑞的网课助手

> 一个系统，三个平台。自动看课、课中弹题、作业与考试答题。
> 只用前端能做的那部分，不碰登录、不碰验证码、不碰正式考试。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-orange)](https://www.tampermonkey.net/)
[![Platforms](https://img.shields.io/badge/platforms-3-blue)](#平台能力)
[![Version](https://img.shields.io/badge/version-0.3.0-blue)](CHANGELOG.md)

---

## 平台能力

| 能力 | 智慧树 | 学习通 | 雨课堂 |
|---|:---:|:---:|:---:|
| 自动看课 | ✅ | ✅ | ✅ |
| 自动跳下一节 | ⚠️ | ✅ | ⚠️ |
| 课中弹题 | ✅ | ⚠️ | ✅ |
| 作业 / 考试答题 | ✅ | ✅ | ✅ |
| AI 解题（OpenAI 兼容） | ✅ | ✅ | ✅ |
| 自检熔断 | ✅ | — | ✅ |

三个平台都能看课。区别在**切下一节的方式**：

- **学习通** 调页面自带的 `PCount.next()`，零 DOM 点击 —— 最干净
- **雨课堂** 按任务点顺序点下一个 `leaf-item`，页面出现异常文案会自动停手
- **智慧树** 只能用无点击路径（SPA 方法 / URL 深链 / 原生按钮），合成点击会被判脚本

---

## 安装

### 1. 装 Tampermonkey

[Chrome](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) · [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) · [Firefox](https://addons.mozilla.org/firefox/addon/tampermonkey/)

### 2. 按平台装对应脚本

| 平台 | 下载 |
|---|---|
| 智慧树 / 知到 | [rui-zhihuishu.user.js](https://raw.githubusercontent.com/huanweide/rui-course-assistant/main/dist/rui-zhihuishu.user.js) |
| 学习通 / 超星 | [rui-chaoxing.user.js](https://raw.githubusercontent.com/huanweide/rui-course-assistant/main/dist/rui-chaoxing.user.js) |
| 雨课堂 | [rui-yuketang.user.js](https://raw.githubusercontent.com/huanweide/rui-course-assistant/main/dist/rui-yuketang.user.js) |

点链接 → Tampermonkey 弹出安装页 → 点「安装」。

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

**自动看课**：面板 →「看课」页签 → 选倍速 → 开始。递归穿透 3 层 iframe 找视频，播完调 `PCount.next()` 切节。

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
├── dist/                      构建产物（下载用）
│   ├── rui-zhihuishu.user.js
│   ├── rui-chaoxing.user.js
│   └── rui-yuketang.user.js
├── packages/                  三平台源码
│   ├── zhihuishu/             22 个模块，看课 + 弹题 + 作业
│   ├── chaoxing/              看课 + 考试答题 + 检测文档
│   └── yuketang/              WebSocket 拦截 + 实时题 + 看课
├── scripts/
│   ├── detect.js              按 URL 识别平台与风险
│   └── build-all.js           一键构建三平台
├── platforms.json             平台注册表
├── SKILL.md                   Agent 技能入口
└── README.md
```

### 开发

```bash
node scripts/detect.js --list          # 看能力矩阵
node scripts/build-all.js              # 构建全部
node scripts/build-all.js zhihuishu    # 只构建一个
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

