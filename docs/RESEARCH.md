# 网课自动化 · 反检测研究 · 总览整合报告（交接版）

> 日期：2026-12-01
> 性质：公开项目源码审计 + 学术论文核查 + 本机项目源码审计的整合归档
> 边界声明：本文档只做**技术路线分析与风险定性**，不含任何"规避某平台检测"的实施方案。接管方请先读本节再往下读。

---

## 一、研究问题演化（三轮收敛）

| 轮次 | 用户原始问题 | 调研后的问题实质 |
|---|---|---|
| 1 | GitHub 同类项目对比，"纯视觉+真鼠标点击"是否可行 | 输入层（isTrusted）与行为层（时序分布）是两个不同检测面 |
| 2 | "只要不是脚本就够了" | 静态注入痕迹 ≠ 行为证据 ≠ 服务端统计，三者独立 |
| 3 | 遍历全部相关平台源码，交叉查证 | 同一平台不同项目对同一检测手段的实现**互相矛盾**，无统一答案 |

## 二、三条核心判断的最终裁定（两个 critic 交叉复检后）

1. **"L2/L3 是硬限制" —— 部分驳回**。arXiv 2607.26935 的 100% 召回仅限 Playwright/CDP 路径（原文明确排除 OS 级输入）；camoufox 的 C++ 补丁实证解决了 coalesced events。但 DarkAgent 原文承认"动作间时序仍是防御方残余信号"，且 89% 绕过率的判定器**只看页面能否加载、不检查任务完成**。
2. **"不是脚本就够了" —— 分层落定**（总览原写"不成立"，按 critic 台账细化）：
   - **成立的窄层面**：平台实际用的是 `isTrusted` 布尔检查（智慧树 Issue #4 前端源码实证），OS 级物理输入（SendInput / PyAutoGUI / 无障碍 API）能过这一条具体规则。
   - **不成立的层面**：进程采集（智慧树隐私协议原文）、时序统计分布（西安培华学院通知）、人脸/录屏（多校文件）与输入来源无关，OS 级输入改变不了这些。
   - **双向证据空白**：未找到"因 OS 级输入被抓"的案例，也未找到"OS 级输入长期未被检测"的可靠证据。
   - **净结论**：能过 `isTrusted` 这一关，过不了多通道行为审计，正式考试场景尤其如此。
3. **"考试规避与合规冲突" —— 维持**。教育部令第 41 号第 52 条 + 多校教务通知（兰州大学/内蒙古科大/华南农大等）均覆盖章节测试与期末考试；行业头部项目（chaoxing-skill、chaoxing-exam、HanKuCha）全部主动在 README 划线"不支持正式考试"。

## 三、四平台技术路线地图（源码实锤）

| 路线 | 代表项目 | 关键代码证据 | 检测面 |
|---|---|---|---|
| 油猴 DOM 注入 | YuketangGoodbye、上游打包版(OCS)、zhihuishu-helper | 合成事件 `isTrusted=false` | 智慧树 Issue #4 实证弹窗拦截 |
| 协议直调 | fuckZHS、zhidao-helper、Samueli924、RainDesk | 答案从接口 `result=='1'` 直接读；AES/WatchPoint/MD5 逆向 | 无输入层检测面，但服务端心跳/风控（403、antispider） |
| CDP/浏览器自动化 | Autovisor、chaoxing-exam、CloakBrowser | `page.mouse.click()`，`isTrusted=true` | 过 isTrusted，行为分布仍在 |
| OS 物理输入 | vibesurfer（XTest/libei，18★） | `xtest_fake_input`，硬件路径事件 | 理论天然过 isTrusted，工程验证极弱 |

雨课堂特殊：协议层三仓（RainDesk/course_helper/Zeshawn）**独立复刻同一组端点**（`/api/v3/lesson/checkin` → `wss://wsapp/` → `/lesson/problem/answer` → `/retry`），字段逐字一致，可信度最高。

## 四、跨平台交叉冲突清单（本次遍历最有价值的产出）

1. **seek 是否安全**：Autovisor 主动 seek；zhihuishu-helper 真机实证"任何 seek 触发腾讯 Turing 滑块"后删除。阈值（15s）沿用，处置相反。
2. **同一 403 四个根因**：验证码态 / otherInfo 尾缀多挂 courseId / 缺 enc 参数 / 票据过期。zhili663 的 36KB 排错实录把其他三家的处置列为早期误判。
3. **点击落点**：LangHY"点父元素 answerBg 40/40 稳定" vs HanKuCha"必须点内层 span"。差异源于 evaluate 直调 vs 坐标驱动两种执行模式。
4. **UEditor 填空**：`setContent()` 会吃尖括号（mel0nyrame 明令禁止）vs LangHY 推荐 setContent+sync。对应不同页面版本。
5. **点击间隔无统一阈值**：800ms(LangHY) / 1.5–45s 对数正态(huanweide) / 12–20s(zhili663) / 未给出(guoweile)。
6. **心跳 enc 签名完全一致**：Samueli924 与 zhili663 独立收敛到同一 salt `d_yHJ!$pdA~5`，真实心跳反算验证通过——唯一"一致"项。

## 五、通用反检测框架四派结论（源码级）

- **JS 注入派**（puppeteer-extra/undetected-chromedriver）：只覆盖列举 API，`isTrusted=false` + evaluate 栈自认可检测，无拟人输入。
- **C++ 编译派**（camoufox 60+ patch）：唯一实证解决 coalesced events；`payStockFetch()` 补偿性能侧信道；拟人实现在外部 camoucore 仓库。
- **CDP 路由派**（CloakBrowser 35K★，二进制闭源）：`Input.dispatchKeyEvent` 得 trusted 事件；行为层 monkeypatch 引用 Dhakal CHI 2018 1.36 亿击键数据。**仓库内无 C++ 源码，数字厂商自报且跨快照漂移（补丁数 49→96→108），不可当事实**。
- **OS 物理输入派**（vibesurfer）：XTest/libei 天然 trusted，但参数是理论常数非真人数据，无指纹层。
- **共识残余信号**：动作间时序（三派都未做端到端真人轨迹校验）+ PRA 推理延迟（AgentShield 动态表单）+ "明确要求模仿人类反而更远离人类基线"（0.143→0.944）。

## 六、合规与工程的双重结论

- **合规侧**：作业中经披露的 AI 辅助（华东师大 ≤20%、天津科大 ≤40%）是唯一有政策依据的合规分支；考试规避零支持。人在回路（HanKuCha 两道门禁："谁进考场：默认用户进 / 谁点交卷：默认用户点"）是行业自查出来的架构边界。
- **工程侧**：分层架构（OCS 六层：utils→store→cors→project/script→elements→UI）是工程资产不是检测资产；可迁移的是 gap 置信度（answerSimilarWithGap）、ConfigProxy 透明持久化、声明式 Project/Script 路由。

## 七、证据分级速查

| 级别 | 内容 |
|---|---|
| A 可直接引用 | 5 篇 arXiv 作者/机构/条件（逐字）；GitHub star 数（API 权威）；智慧树 Issue #4 前端逆向代码 |
| B 需加限定 | DarkAgent 89%（免登录短任务/只验页面访问）；2607.26935 100%（CDP 限定）；FP-Agent 7:1（agent 未做对抗） |
| C 不可引用 | CloakBrowser 全部数字（自报漂移）；"99% 识别率"表述（原文不存在）；PingCode 数字（内容农场） |

## 八、文件索引

| 文件 | 内容 |
|---|---|
| `best-practices.md` | 阶段零外部基准 + 功能对照 + 未找到清单 |
| `critic-台账-2026-12-01.md` | 三判断逐字裁定 + 全部锚点 |
| `source-audit/00` | 用户自有 zhihuishu-helper 四模块审计（在场让权/FORBIDDEN/反匀速） |
| `source-audit/01` | 本地 ykt-helper-auto 协议层审计（WS 拦截/answer 端点/retry 伪造 dt） |
| `source-audit/02` | 通用框架四派源码对照（camoufox patch 逐文件） |
| `source-audit/03` | 智慧树七仓交叉（WatchPoint 同源/seek 冲突/Turing 滑块共识） |
| `source-audit/04` | 学习通七仓交叉（403 四根因/enc 签名一致/isTrusted 分层） |
| `source-audit/05` | 上游 = OCS 打包产物 + 题库 API 分析 + 六层架构拆解 |
| `source-audit/README.md` | 子目录索引 |

## KNOWN-LIMITATION

- 本机 Tampermonkey LevelDB 只存元数据，四个已装脚本源码正文未能从本机提取；技术路径判断基于 GitHub 公开仓库同名项目。
- 智慧树/学习通的 OS 级输入检测有效性：双向证据空白，任何方向的断言都是过度推广。
- 所有论文数字为受控实验，未在任何真实平台验证任务完成度。
