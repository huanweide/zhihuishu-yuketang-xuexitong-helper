---
name: rui-platform-yuketang
description: ReTri v2.8 雨课堂全量融合引擎的开发与排查知识。用于识别暖橙工作台、模型配置、OCR刷题、v2目录连播、批量合集、讨论、课件、直播PPT、pro/lms、作业与考试全流程。
---

# 雨课堂 · ReTri v2.8 全量融合引擎

> 本页描述当前版本。v2.7 及以前的旧 OCS 笔记（`currentTime=1`、仅静默续播、不处理正式考试等）已不适用于雨课堂目标域名；历史见 `CHANGELOG.md`。上游完整源码由翔子酱 YuketangGoodbye v2.5.1 提供并融合，整体 GPL-3.0-or-later。

## 1. 入口与隔离

- 唯一交付：`dist/rui-course-assistant.user.js`，由 `node scripts/build-all.js` 生成；当前 `2.8.0`。
- 引擎源码：`packages/retri-lab/retri-lab.js`。`scripts/build-dist.js` 按 `RETRI_HOST` 门控：`*.yuketang.cn`、`*.gdufemooc.cn`（粤港澳）、`*.xuetangx.com`（学堂在线）只执行融合引擎；后台旧 OCS 不在这些域名启动，其他平台保留旧包。
- 页面桥接：`unsafeWindow`/页面 `window` 暴露 `__RETRI_YKT_ENGINE__ === '2.8.0'`、`$`、`start`、`getAIConf`、`saveAIConf`。
- `html2canvas@1.4.1`、`tesseract.js@v2.1.0` 由 UserScript `@require` 加载；`__reiOcrLib(name)` 先查沙箱全局，再查页面全局，缺库明确写日志 `OCR 依赖未加载`。

## 2. 页面分派（`start` / `addUserOperate`）

| URL 特征 | 流程 | 关键实现 |
|---|---|---|
| `/v2/web/*` | 目录/合集全流程 | `yuketang_v2` → `autoSlide` → `main` |
| `/pro/lms/*` | 连播新旧入口 | `yuketang_pro_lms`、`yuketang_pro_lms_new`、`nextCount` |
| `examination.xuetangx.com` | 正式考试 | `xuetang_exam` → `autoTriggerExamStart` → `solveAssessment` → `waitExamResultPage` → `autoExitExamPage` |
| `/lesson/fullscreen*` | 直播/全屏 PPT 监控 | `yuketang_live_ppt` |

## 3. 学习主链

### v2/web 目录与合集
- 识别 `.logs-list` 的任务标签 `shipin/tuwen/taolun/zuoye/kaoshi/piliang/kejian/ketang`，已完成按完成标记跳过。
- 视频：进入后等播放器，`$.videoDetail` 调 `video.play()`、`volume=0`、`playbackRate=basicConf.rate`（默认 2）；`$.claim` 点静音按钮；`$.observePause` 监听 `.play-btn-tip` 文本为「播放」时恢复；轮询 `.progress-wrap .text` 到 98/99/100% 或已完成，返回目录继续。
- 音频走 `$.audioDetail`；图文/讨论在首条评论复制后填 `.el-textarea__inner`，找 `.el-button.submitComment` 等发布。
- 批量：展开 `.leaf_list__wrap .activity__wrap`，记录合集内进度并逐项处理。
- 课件：读课件的 deadline/end，点 `.check` 入内；`.swiper-wrapper` 子项逐张点，向上游 `pptTime=3000` ms；内嵌 `.video-box` 调视频流程并轮询 `.xt_video_player_current_time_display`。
- 顶层作业/考试调用 `solveAssessment`，成功后返回继续下一项。

### pro/lms
- 旧入口：`localStorage.n_type=true` 与 `pro_lms_classCount`，找 `.leaf-detail` 的 `i.shipin` 逐个处理。
- 新入口：集数计 `pro_lms_classCount`，读 `.header-bar` 状态，轮询完成度 98/99/100% 后点 `.btn-next`；20 秒无 video 时置 `n_type=true` 并 reload 重入上游流程。上游 `$.preventScreenCheck()` 对 `visibilitychange/blur/pagehide` 的事件钩子完整保留，不另加自研反检测实现。

## 4. OCR + 多模型刷题

- `recognizeTextFromElement(element)`：`html2canvas(element,{useCORS:true,logging:false,scale:2,backgroundColor:'#ffffff'})` → `Tesseract.recognize(canvas,'chi_sim',{logger})` → 空白归一。
- `fetchAnswerFromAI(ocrText)`：提示词让模型判断题型并输出「正确答案：对/错」或一个/多个 A–F 字母。OpenAI 兼容用 `/chat/completions` Bearer；Gemini 用 `:generateContent` 且 key 在 URL 参数；DeepSeek 地址缺 `/v1` 自动修正。
- `autoSelectAndSubmit`：对/正确 → A 索引 0，错/错误 → B 索引 1，字母映射 A=0…F=5；优先点 `label.el-radio`/`label.el-checkbox`，多选每个间隔约 300ms，等待后优先局部 `.el-button--primary` 含「提交」再全局回退。没有合法答案时不动手并提示人工。
- `solveAssessment`：导航 `.subject-item.J_order` 等，内容 `.item-body` 等；已选/禁用跳过；OCR→模型→点击→提交；整份后找含交卷/提交作业/提交考试/提交测验/完成答题的按钮并点确认。具体分支持续以源码为准。
- `yuketang_live_ppt`：自定义 `check` 检查可见单/多选和提交按钮，识别题目区域 → OCR → AI → 选择；`MutationObserver` 挂 body 并周期检查 URL。

## 5. 模型配置与前窗

- `addUserOperate` 注册六家预设：deepseek、moonshot、dashscope、openai、gemini、custom；`getProviderFromUrl`/`populateModelSelect`/`applyProvider` 负责切换。`/models` GET 动态列表（Gemini query key，其余 Bearer），可手填模型。`saveAIConf` 同时写 `GM_setValue('ykt_ai_conf')` 与 `localStorage['ykt_ai_conf']`。
- `addWindow` 是 ReTri 新界面：`548×438` iframe（`box-sizing:border-box`），暖橙渐变 `#FF994F→#FF7531→#FF5A45`，初始三步卡（模型配置 / 开始学习 / 看运行日志），设置面板暖色、底栏视觉顺序「清除进度」左、「模型配置」「开始学习」右。上游 DOM id 保留：`n_panel/n_header/n_button/n_setting/n_clear/n_settings_panel/ai_provider/ai_url/ai_key/ai_model_select/...`。
- `$.alertMessage` 转为时间戳日志：普通 `rt-log`、成功 `rt-success`、含 ⚠️/❌ `rt-warn`。最小化为 `R RETRI` 64×64。
- `$.userInfo.removeProgress` 清除前重读存储再只删当前课程；`#n_button` 在网址不匹配时复位「开始学习」。日志区会自动滚到最新。

## 6. 验收与排查

```bash
node scripts/build-all.js
node scripts/test-yuketang-merge.js   # 67 项静态契约 + 真实模块行为单测，OCR/AI/网络为本地桩
node scripts/qa-yuketang-2.8.js       # 42 项真 Chrome 注入最终产物，mock 页面/接口，输出 docs/qa-screenshots-2.8.0
node scripts/verify.js               # 43 项产物验收
```

- 页面出现 `__RETRI_YKT_ENGINE__=2.8.0`、只有一个暖橙 iframe、旧 OCS shadow 宿主为 0 → 新引擎已接管。
- 模型失败先看橙/红日志（缺 Key、HTTP、Key 无效/余额不足）；OCR 错字或模型不合格式属真实边界，测试桩通过不等于真实识别准确率。
- 本次没有登录真实账号或实际参加正式考试；平台 DOM 改版、验证码、监考与外部依赖拦截需按日志人工处理。完整说明见仓库 `README.md` 与 `CHANGELOG.md`。
