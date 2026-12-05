---
name: rui-platform-yuketang
description: 雨课堂网页操作技能。用于识别课件页与课堂回顾页、接管播放器、按任务点切节、拦截实时题、走协议层答题。当需要在雨课堂网页上自动化看课或答题时加载。
---

# 雨课堂 · 平台操作技能

## 1. 页面识别

| 页面 | URL 特征 | 能否自动化 |
|---|---|---|
| 课程学习 | `/v2/web/studentLog`、`/pro/lms/*/*/studycontent` | ✅ 任务点导航 |
| 视频学习 | `/v2/web/xcloud/video-student` | ✅ 看课（容器 `#video-box`） |
| **课堂回顾** | `/v2/web/student-lesson-report/…` | ✅ 看课（木金/OCS 未覆盖） |
| 直播上课 | `/lesson/fullscreen/v3/…` | ✅ 实时题 |
| 讨论区 | `/v2/web/lms/*/forum` | ✅ 可自动评论 |

## 2. 元素地图

| 用途 | 选择器 |
|---|---|
| 视频页容器 | `#video-box`（v2 视频页，木金 waitForElement 同款） |
| 学习页任务点 | `.leaf-detail`（v2 网页版）+ `.leaf-title` 名称 |
| 任务点类型图标 | `.iconfont.icon--shipin`（视频）/ `.icon--taolun1`（讨论） |
| 任务点完成度 | `.study-content__container.__vue__` 的 `leaf_schedules[leaf.id] === 1` |
| 直播任务点条目 | `div.leaf-item`（fullscreen 页） |
| 任务点类型 | `.leaf-item-tag`（视频 / 作业 / 讨论 / 图文） |
| 已完成标记 | `[class*=yuanquangou]` |
| 课件播放器 | `.detail-container video` |
| 回顾页播放器 | `.xtplayer video` / `.video-container video` |
| 播放器 Vue 实例 | `.xtplayer` 的 `__vue__` |

## 3. 标准流程（移植木金引擎）

### v2 自动连播（跨页状态机）
1. 学习页：等 `.chapter-list` → 读 Vue `chapter_list` / `leaf_schedules` → 绑定 `.leaf-detail` 点击
2. 点任务点 → 进入 `/v2/web/xcloud/video-student` → 等 `#video-box` → 2 秒
3. `v2_watch`：`.xtplayer.__vue__.player.options.speed/volume` → `player.init()` → 等 `video` → **`currentTime = 1`** → `play()`
4. `onpause` 1 秒后自动续播；`onended` → `goNext=true` → 3 秒后 `location.href = 学习页`
5. 学习页引擎 `getNext()`：从当前索引向后找第一个 `.icon--shipin`/`.icon--taolun1` 且 `leaf_schedules !== 1` 的任务点 → 点击
6. 状态存 sessionStorage，导航后 `resumeIfNeeded()` 自动续跑——点一次挂完整门课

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
