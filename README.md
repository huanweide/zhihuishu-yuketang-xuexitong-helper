<div align="center">

<img src="assets/screenshots/preview-main.png" width="100%" alt="rei 网课助手 · 课程页上的悬浮窗">

<h1>rei · 网课助手</h1>

<p><b>智慧树 / 知到 · 超星学习通 · 雨课堂</b><br>
一个悬浮窗，把课看完。</p>

<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-2.7.1-brightgreen" alt="version"></a>
<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/kernel-0.6.74-blue" alt="kernel"></a>
<a href="https://www.tampermonkey.net/"><img src="https://img.shields.io/badge/Tampermonkey-userscript-orange" alt="Tampermonkey"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT"></a>

<p><a href="#安装">安装</a> · <a href="#界面">界面</a> · <a href="#三家平台">三家平台</a> · <a href="#它能做什么">它能做什么</a> · <a href="#边界">边界</a></p>

</div>

---

## 安装

1. 浏览器装 [Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox 都行）
2. 点下面的链接 → Tampermonkey 弹出安装页 → 点「安装」

**https://cdn.jsdelivr.net/gh/huanweide/zhihuishu-yuketang-xuexitong-helper@master/dist/rui-course-assistant.user.js**

> 这是 v2.7.1 新包（脚本名 `ReTri · 网课助手`）。装之前先把旧版（木金网课助手、旧的 Rui / rei 2.2.1 助手、智慧树助手）在 Tampermonkey 里全部删掉。
> 两个脚本同时存在会抢页面 DOM，表现就是「点了没反应」。
> v2.7.1 起：雨课堂 AI 学伴页只做「暂停了就续播」，不再把进度拉回 1 秒、不再弹前端提示、不再主动随机暂停。

打不开直链就去 [Releases](https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper/releases) 下载同名文件，直接拖进浏览器。

---

## 界面

<table>
<tr>
<td width="40%" align="center"><img src="assets/screenshots/preview-panel.png" alt="主悬浮窗"></td>
<td width="60%" align="center"><img src="assets/screenshots/preview-settings.png" alt="设置层"></td>
</tr>
<tr>
<td><sub>主窗：获取课程 → 勾选 → 加入队列 → 开始学习</sub></td>
<td><sub>设置层：点「设置」才展开，点「收起」还原成一个悬浮窗</sub></td>
</tr>
</table>

---

## 三家平台

| 平台 | 自动看课 | 自动跳节 | 课中弹题 |
|---|:---:|:---:|:---:|
| 智慧树 / 知到 | ✅ | ✅ | ✅ |
| 超星学习通 | ✅ | ✅ | ✅ |
| 雨课堂（v2 / 直播 / 回放） | ✅ | ✅ | ✅ |

按域名自动识别：打开谁家的课，就只跑谁家的逻辑。

其他站点沿用内核能力，我们不单独做适配与承诺。

---

## 它能做什么

- **自动连播**：一节结束自动下一节，直到队列学完
- **自动跳节**：已完成的任务点跳过，不重复看
- **被暂停自动恢复**：平台暂停后自动续播
- **课中弹题**：弹出题目自动作答，答完继续播放
- **倍速与静音**：默认 1.5×、静音，可自行调整
- **任务队列**：一次勾选多门课，按顺序跑完
- **打印 / 存 PDF**：右下角按钮，浏览器原生打印，图片不丢
- **异常提示**：页面出现「检测到异常脚本」类风控文案时主动提醒，避免不知情继续操作

---

## 关于 / 支持

<img src="assets/screenshots/preview-panel-about.png" width="340" align="right" alt="关于 / 支持">

悬浮窗底部「关于 / 支持」里有：

- ⭐ **给本仓库点 Star** —— 更新和排障都靠这里
- 📖 **使用须知** —— 装完先读一遍
- 🔑 **硅基流动邀请码** —— 一键复制；注册双方都有额度，用于接 DeepSeek 等模型做智能答题

不配置任何 API Key 也能用，内置题库协议保持开源、可自建。

<br clear="both">

---

## 我们做的改造

| 项 | 说明 |
|---|---|
| 品牌 | 名称、主页、更新源全部指向本仓库 |
| 单悬浮窗 | 主窗出现后自动隐藏设置层，只在点「设置」时展开，页面不再两个面板叠着 |
| 减负 | 删掉字体大小 / 连点次数 / 窗口说明 / 配置同步；顶部入口从 6 个图标改为 5 个文字 |
| 视觉 | 暖橙主色 `#FF8A3D`、12px 圆角、中文字体优先；设置层头部同步换肤 |
| 折叠 | 考试列表与考试队列默认折叠，课程与任务队列优先 |
| 清理 | 移除原项目的商业域名、付费题库推广、交流群与桌面端入口 |
| 增量 | 打印 / 存 PDF、平台异常提示、关于区（Star + 邀请码） |
| 题库 | 保留开源 TikuAdapter 协议，可接自建服务，不依赖付费通道 |

---

## 边界（必须说清楚）

- **不做正式监考考试**，不代考
- **不破解验证码 / 滑块**，遇到即停手
- 只填不交卷：作业与测验的提交永远手动
- 自行承担使用风险，并遵守所在学校规定

不存在「完全不被检测」的前端脚本。`event.isTrusted` 与行为统计分布是浏览器运行时事实，任何用户脚本都消除不了。

---

## 致谢与许可

内核源自 **木金网课助手 4.16.3**（MIT），本仓库做了品牌替换、商业入口清理、前端重构与打印入口。

原项目地址：`https://wk.bobo91.com`（已从代码中移除，仅作署名）。

本项目以 [MIT](LICENSE) 协议开源。

---

## 反馈

- Bug / 功能建议：[GitHub Issues](https://github.com/huanweide/zhihuishu-yuketang-xuexitong-helper/issues)
- 更新记录：[CHANGELOG.md](CHANGELOG.md)
