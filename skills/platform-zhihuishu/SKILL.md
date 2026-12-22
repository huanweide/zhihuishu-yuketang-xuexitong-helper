---
name: rui-platform-zhihuishu
description: 智慧树 / 知到 网页操作技能。用于识别页面类型、接管视频播放、处理课中弹题、选择安全的切节路径。当需要在智慧树网页上自动化看课或答题时加载。
---

# 智慧树 / 知到 · 平台操作技能

## 1. 页面识别

| 页面 | URL 特征 | 能否自动化 |
|---|---|---|
| 视频学习 | `studyh5.zhihuishu.com/videoStudy.html` | ✅ 看课、弹题 |
| 在线学堂课程 | `*.zhihuishu.com` 下课程页 | ✅ 看课 |
| 课程中心 | `/courseCenter` 等 | ⚠️ 只读状态 |
| 作业 / 章节测试 | 作业页 | ⚠️ 用户已进入才作答 |
| 正式考试 | 考试页 | ❌ 不做 |

域名白名单：`zhihuishu.com`、`zhihuishu.cn`、`polymas.com`（含子域）。

## 2. 元素地图

| 用途 | 选择器 |
|---|---|
| 视频 | `video`（可能在 iframe 内，需递归同源 iframe） |
| 目录条目（经典） | `.clearfix.video` |
| 当前播放条目 | `.current_play` |
| 已完成标记 | `.time_icofinish` |
| 课中弹题容器 | `#playTopic-dialog` |
| 弹题选项 | `#playTopic-dialog .topic .radio ul > li` |
| 弹题分页 | `#playTopic-dialog .el-pager .number` |
| 弹题关闭 | `#playTopic-dialog .close-btn, #playTopic-dialog .btn` |
| 倍速面板 | `.speedList`，具体档位 `.speedList [rate="1.5"]` |

## 3. 标准流程

### 看课
1. 找到 `duration > 0` 的 `video`
2. 静音：`v.muted = true; v.volume = 0`
3. 倍速：优先点平台倍速面板 `.speedList [rate="1.5"]`，失败再 `v.playbackRate = 1.5`
4. 播放：`v.play()`；监听 `pause`，1.2 秒后若仍暂停则续播
5. 进度 ≥ 99.5% 视为本节完成

### 切下一节（按安全性排序）
1. SPA 内部方法 / URL 深链（无点击）
2. 平台原生「下一节」按钮（真实点击）
3. ❌ 不要自己派发点击目录

### 弹题
1. 监听 `#playTopic-dialog` 出现
2. 分页遍历 `.el-pager .number`
3. 每页取题干与选项 → 题库 / LLM / 离线启发式
4. 点选后关闭弹窗
5. 三道通道都拿不到答案 → 留空交人工，不随机猜

## 4. 红线

- **绝不 seek**：任何拖动进度条都会触发腾讯 Turing 滑块，脚本无法通过
- **绝不合成点击目录 / 下一节**：真机实证 `isTrusted=false` 的点击会被判异常脚本并踢出
- **不做正式考试**：代码级拦截，不提供代考
- 倍速硬上限 1.5×，更高会被判定异常

## 5. 验收

- 面板出现 → 注入成功
- `v.playbackRate === 1.5 && v.muted === true && !v.paused` → 接管成功
- 日志出现 `[智慧树助手]` 且无 `检测到异常脚本` → 链路正常
- 出现异常脚本提示 → 立即停止合成点击，手动完成剩余操作
