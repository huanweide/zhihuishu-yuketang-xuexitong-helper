# Changelog

## 1.4.0 (2026-12-01)

新增自动看课。

- 新增「看课」页签：倍速（1 / 1.25 / 1.5 / 2）、静音开关、开始 / 停止、实时进度
- 递归穿透 3 层同源 iframe 查找 `video`，兼容超星视频页的嵌套结构
- 播放中每 2 秒校正：静音、倍速、被暂停自动续播
- 本节播完（ended 或 ≥99.5%）自动切下一节：优先调用平台自带的 `PCount.next()`，**不派发任何 DOM 点击事件**
- 找不到 `PCount` 时降级为提示「请手动点下一节」，不做合成点击
- `@match` 新增 `mycourse/*` 视频学习页

## 1.3.2 (2026-12-01)

品牌：统一为「Rui · 瑞的网课助手」。

- `@name` 改为 `Rui · 瑞的网课助手（学习通）`
- 面板标题改为 `Rui · 瑞的网课助手`
- 并入三平台技能包 `rui-course-assistant`（智慧树 / 学习通 / 雨课堂）

## 1.3.1 (2026-12-01)

文档：为 arXiv 2607.26935 的结论补上适用范围限定。

- 八·五新增「适用范围」：论文原文明确写 "All five levels operate within Playwright-mediated automation"，只覆盖 Playwright/CDP 路径，OS 物理输入与内核补丁不在范围内
- 补三条范围外路径的解决状态：vibesurfer（XTest，18★ 无工程验证）、camoufox（coalesced events 已由 `input-coalescing-parity.patch` 解决）、CloakBrowser（89% 页面访问绕过，数字自报不可引用）
- 第十节「情况三」的"必然"改为"对本脚本必然"，并标明本脚本落在论文范围内最深位置
- 原结论不变：油猴路径仍然跑不掉

## 1.3.0 (2026-11-30)

脚本与文档：界面迁入 closed shadow root，补入脚本注入检测与对抗章节。

**脚本**

- 面板整体迁入 **closed shadow root**：外部 `el.shadowRoot` 恒为 `null`，页面脚本无法遍历内部结构
- 样式不再通过 `GM_addStyle` 注入，改为影子树内的 `<style>`，页面 `head` 不再出现可疑样式节点
- host 节点使用随机 id（`x` + 6 位随机串）、无 class，挂到 `documentElement` 而非 `body`，避开 `body` 的 `childList` 观察
- 定位样式全部内联到 host，`z-index` 从 `2147483000` 降到 `999999`（正常弹窗量级）
- 拖拽监听由常驻改为按住标题栏期间临时挂载，平时 `document` 上零监听
- 移除 `@grant GM_addStyle`

**文档**

- 新增「六种注入检测手法」：MutationObserver、CSP `report-uri`、`Function.prototype.toString`、`Object.keys(window)`、`Error().stack`、`<style>` 节点检测，各带代码
- 新增本脚本暴露点排序：`#cxh-panel` 固定 id（高）、`GM_addStyle` 样式节点（中高）、拖拽监听（低）、全局污染（无）
- 新增四套加固方案：A 菜单命令零 DOM / B closed shadow root + 随机 id + 样式进影子树 / C 伪装命名 / D 样式全内联，并给出推荐组合
- 新增扩展指纹发现：`chrome-extension://` 资源加载可探测扩展是否安装（LinkedIn 6153 扩展项目、`web_accessible_resources` 学术依据），但只能证明"工具在场"，不能证明"工具在干活"
- 新增「从 GitHub 项目学到的三件事」：攻击方清单即防御清单、closed shadow root 的防御价值由 userscript 作者的抱怨反证、同类项目均未防注入检测
- 修正 8.7 节"代码注入检测不触发"的表述——油猴确实会留下 DOM 痕迹
- 参考来源扩至 15 条

## 1.2.0 (2026-11-30)

文档：补入 2026 年最新研究成果与反检测项目能力对比。

- 新增「两个行为特征就够」章节：arXiv 2607.26935 的双特征检测结论（`mouse_event_rate` + `teleport_click_ratio`，100% 召回、精确率 0.994、ROC-AUC 1.000）
- 新增「现有反检测项目能力边界」：nodriver / Patchright / Camoufox / CloakBrowser / ghost-cursor / cursor-humanizer / undetected-chromedriver
- 提出三层对抗模型：协议层 → 指纹层 → 行为层
- 说明为何油猴脚本无法引入轨迹生成（`isTrusted` 与登录态的矛盾）
- 新增「超星实际部署了什么」：逐项对照公开证据，标明哪些有据、哪些无据
- 新增「直接回答：是不是必然被检测」：区分三种检测层级给出不同结论
- 附录加入 11 条参考来源

## 1.1.1 (2026-11-30)

文档：新增 `DETECTION.md`。

- 系统梳理七类检测手段：事件可信度、DevTools 特征、焦点切屏、时间分布、正确率、网络指纹、monitorStatus
- 每类给出原理、代码示例、本脚本的暴露程度
- 明确结论：`event.isTrusted` 为本脚本无法消除的硬特征
- 附风险矩阵与使用前自查清单

## 1.1.0 (2026-11-30)

新增 AI 答题模式。

- 双页签面板：本地答案 / AI 答题，共用同一套填涂引擎
- 支持任意 OpenAI 兼容 API（DeepSeek、Kimi、智谱、Ollama、OpenAI）
- 自动读题：题干 + 选项文本，按 10 题一批发送，返回严格 JSON
- 三重解析容错：剥离 markdown 代码块、截取首尾大括号、过滤非 A–H 字符
- 「只预览不填涂」默认开启，首次使用可先核对模型准确率
- 请求走 `GM_xmlhttpRequest`，绕过页面 CSP，不与页面埋点共用连接
- API Key 仅存 `GM_setValue`，输入框 `type=password`，错误信息不打印 Key
- 批次失败不中断整体流程，失败批次跳过并继续

## 1.0.0 (2026-11-30)

首个版本。

- 悬浮控制面板：粘贴答案、设定间隔、开始/暂停/停止、进度条、可拖动折叠
- 答案解析支持四种格式：分隔符、带题号、换行、连续字母
- 单选 / 多选 / 判断自动识别，多选逐项点击
- 真实鼠标事件序列：`mouseover → mousemove → mousedown → mouseup → click`，坐标在元素内随机
- 对数正态间隔 + 6% 概率长停顿，避免均匀节奏
- 逐题 `scrollIntoView`，补足视口滚动行为
- 多组选择器适配：`.stem_answer` / `.questionLi` / `.TiMu`
- 已选中选项自动跳过，支持中途续填
- 答案与面板位置通过 `GM_setValue` 持久化
