---
name: rui-platform-chaoxing
description: 超星学习通网页操作技能。用于识别视频页与考试页、递归查找媒体元素、调用平台原生切节函数、按人类节奏填涂选项。当需要在学习通网页上自动化看课或答题时加载。
---

# 超星学习通 · 平台操作技能

## 1. 页面识别

| 页面 | URL 特征 | 能否自动化 |
|---|---|---|
| 视频学习 | `/mycourse/*` | ✅ 看课、切节 |
| 考试预览 | `/exam-ans/*` | ✅ 填涂，不交卷 |
| 正式考试 | `/exam/*` | ⚠️ 填涂可选，不交卷 |
| 作业 / 章节测验 | `/work/*`、章节页 | ⚠️ 部分兼容 |

域名：`chaoxing.com` 全系（`mooc1` / `mooc1-1` / `mooc1-2` / `mooc2-ans`）。

## 2. 元素地图

| 用途 | 选择器 |
|---|---|
| 媒体元素 | `#video, #audio`（纯音频课程是 `<audio id="audio">`） |
| 媒体兜底 | `video, audio`（容器内下钻一层） |
| 章节上下文 | `#curChapterId` / `#curCourseId` / `#curClazzId`（在 top document） |
| 章节总数 | `#prev_tab .prev_ul li` |
| 题目容器 | `.stem_answer` / `.questionLi` / `.TiMu` / `.question-item` |
| 选项行 | `.answerBg`（**事件绑在这里，不是文字节点**） |
| 选项文字 | `.answer_p` |

## 3. 标准流程

### 看课
1. 递归收集同源 iframe（最多 3 层）
2. 找 `duration > 0` 的媒体元素；`#video` 若是容器，向内部下钻
3. 静音 + 倍速（≤ 2×）+ `play()`
4. 监听 `pause`，1.2 秒后续播
5. `ended` 或进度 ≥ 99.5% → 切节

### 切下一节（零点击）
```js
const top = window.top;
const doc = top.document;
const ch = doc.querySelector('#curChapterId');
const co = doc.querySelector('#curCourseId');
const cl = doc.querySelector('#curClazzId');
const count = doc.querySelectorAll('#prev_tab .prev_ul li');

top._preChapterId = ch.value;                    // 关键：让平台结算上一节
top.PCount.next(
  String(count.length),                          // 章节总数
  ch.value, co.value, cl.value,
  ''                                             // knowledgestr 留空
);
```
`PCount.next` 是页面原生函数，**不产生任何 DOM 点击事件**。

### 答题
1. 题干：题目容器内文本
2. 选项：点 `.answerBg`，不是点文字
3. 节奏：对数正态间隔（中位数 5 秒，尾部可到 20 秒），6% 概率长停顿
4. 逐题 `scrollIntoView`

## 4. 红线

- **不自动交卷**：交卷永远手动
- `event.isTrusted` 恒为 false，无法消除；超星是否启用该检查无公开证据
- 图片选项题跳过，不猜
- 正式监考考试（`monitorStatus=1`）不做

## 5. 验收

- 控制台出现 `[Rui助手]` 或面板出现 → 注入成功
- 视频 `currentTime` 持续增长且 `muted === true` → 接管成功
- 切节后 URL 变化、`#curChapterId` 更新 → 切节成功
- 作答后 `progress` 文本递增 → 填涂成功
