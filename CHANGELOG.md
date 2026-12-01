# 更新日志

## 0.5.0 (2026-12-01)

以 OCS（ocsjs/ocsjs 5.0）源码为基准做三平台交叉验证，补上差异，并新增可执行的完成判别标准。

- 新增 `scripts/verify.js`：65 项产物验收（产物完整性 / 功能契约 / 安全基线 / 能力声明），必须项失败即返回非 0，作为每轮迭代的完成判别标准
- 学习通看课：媒体识别从只认 `<video>` 扩展为 `#video,#audio` + 容器下钻，纯音频课程可正常播放
- 学习通切节：跳转前回写 `top._preChapterId`，与 OCS 一致，确保上一节被结算
- 雨课堂看课：`getVideo()` 补 `.digital-human-video-element-selector`，AI 数字人课件可接管
- 智慧树：与 OCS 逐条对照（`#playTopic-dialog` / `.clearfix.video` / `.time_icofinish` / `.speedList` / `.current_play`）确认一致，无改动
- README 下载链接改为 jsDelivr 直链，Releases 作为兜底
- 三平台产物重建：智慧树 v0.6.71 / 学习通 v1.4.0 / 雨课堂 v1.22.1

## 0.4.0 (2026-12-01)

恢复三平台并行，全量同步最新版本。

- 智慧树同步 v0.6.71：面板视觉换成自有品牌（深色头部 + 2px 暖橙渐变线），悬浮球与标签页同步换色
- 雨课堂同步 v1.22.1：工具条图标改 emoji，不再依赖 Font Awesome CDN（国内加载失败会导致按钮不可见）
- 学习通同步 v1.4.0：看课页签 + `PCount.next()` 零点击切节
- 三平台产物均为最新构建

## 0.3.0 (2026-12-01)

三平台看课能力补全，整合为单仓库系统。

- 学习通新增「看课」页签：递归穿透 iframe 找 video，静音 / 倍速 / 防暂停，播完调 `PCount.next()` 切下一节
- 雨课堂新增自动看课：工具条 ▶️ 按钮，任务点轮询，播完切下一个 `leaf-item`
- 雨课堂看课补三处细节（对齐 OCS 实现）：倍速改播放器 Vue 实例、视频切换检测（`isConnected`）、pause 事件续播
- 智慧树新增自检熔断层：监听「检测到异常脚本」→ 熔断所有合成点击
- 智慧树点击策略调整：`el.click()` → 派发 `MouseEvent`，绕开 `instanceof PointerEvent` 判定
- 三平台统一品牌「Rui · 瑞的网课助手」
- 三个平台源码收进 `packages/`，单仓库统一构建

## 0.2.0 (2026-12-01)

统一品牌与前台设计。

- 四种前台形态定型：悬浮球 / 侧栏面板 / 悬浮小窗 / 工具条
- 统一视觉 token：暖橙渐变、圆角 10px、状态色
- `platforms.json` 平台注册表 + `detect.js` 自动识别

## 0.1.0 (2026-12-01)

- 三个平台脚本首次整合
- 构建脚本 `build-all.js`
- 检测研究归档 `docs/RESEARCH.md`
