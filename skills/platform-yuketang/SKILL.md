---
name: rui-platform-yuketang
description: 雨课堂网页操作技能。用于识别课件页与课堂回顾页、接管播放器、按任务点切节、拦截实时题、走协议层答题。当需要在雨课堂网页上自动化看课或答题时加载。
---

# 雨课堂 · 平台操作技能

## 1. 页面识别

| 页面 | URL 特征 | 能否自动化 |
|---|---|---|
| 课程列表 | `/v2/web/index` | ⚠️ 只导航 |
| 课程学习 | `/v2/web/studentLog` | ✅ 找任务点 |
| 视频学习 | `/v2/web/xcloud/video-student` | ✅ 看课 |
| **课堂回顾** | `/v2/web/student-lesson-report/…` | ✅ 看课（木金/OCS 未覆盖） |
| 直播上课 | `/lesson/fullscreen/v3/…` | ✅ 实时题 |
| 讨论区 | `/v2/web/lms/*/forum` | ⚠️ 可发评论 |

域名：`yuketang.cn` 全系（`www` / `pro` / `changjiang`）。

## 2. 元素地图

| 用途 | 选择器 |
|---|---|
| 任务点条目 | `div.leaf-item` |
| 任务点类型 | `.leaf-item-tag`（视频 / 作业 / 讨论 / 图文） |
| 已完成标记 | `[class*=yuanquangou]` |
| 当前任务点 | `.leaf-item.is-active` |
| 课件播放器 | `.detail-container video` |
| 回顾页播放器 | `.xtplayer video` / `.video-container video` |
| AI 数字人 | `.digital-human-video-element-selector` |
| 播放器 Vue 实例 | `.xtplayer` 的 `__vue__` |

## 3. 标准流程

### 看课
1. 找播放器：按上表顺序，最后退回「页面第一个 `duration > 0` 的 video」
2. 倍速与音量**必须走 Vue 实例**，直接改 `media.playbackRate` 会被播放器重置：
```js
const vue = document.querySelector('.xtplayer')?.__vue__;
vue.player.options.speed.value = 1.5;
vue.player.options.volume.value = 0;
vue.player.init();
```
3. 监听 `pause`，1.2 秒后续播
4. `ended` 或进度 ≥ 99.5% → 切下一个任务点

### 切节
1. 取所有 `div.leaf-item`，找到 `.is-active` 的索引
2. 向后找第一个「类型受支持且无 `yuanquangou`」的条目
3. `next.click()`
4. 页面出现「检测到异常脚本」类文案 → 立即停止

### 实时题
1. 拦截 WebSocket：`fetchtimeline` 取时间线、`unlockproblem` 取解锁题目
2. 题目字段：`problemId`、`problemType`、`result`、`startTime` / `endTime`
3. 3 秒后自动请求 `POST /api/v3/lesson/problem/answer`

## 4. 红线

- `dt`（作答耗时）是前端伪造的，服务端可校验；不要把它压到极短
- 切节是合成点击，雨课堂目前无公开证据做 `isTrusted` 检查，但仍需熔断保护
- 不做正式考试；不绕过验证码
- 课堂回顾页没有任务点列表，播完不自动跳转，等用户手动切

## 5. 验收

- 页面左侧出现「瑞」小球 → 脚本注入成功（8 秒内变红说明 UI 挂载失败）
- 左下角出现方按钮工具条 → UI 挂载成功
- `v.playbackRate === 1.5 && v.muted === true` → 接管成功
- 控制台 `[雨课堂助手][ERR]` 无输出 → 无模块异常
