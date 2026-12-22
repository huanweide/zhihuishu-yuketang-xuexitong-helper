# 贡献指南

ReTri 网课助手把三个平台收进一个油猴脚本。默认分支 `master` 同时保留两段真实开发历史：ReTri 统一版（当前 2.8.0）和较早独立开发的智慧树内核（v0.6.74）。请按你改动的对象选择门禁，不要混用两套版本号。

## 环境

- Node.js 22 或更高；真浏览器验收另需本机 Chrome。
- 在仓库根目录执行一次 `npm install`（jsdom、puppeteer-core）。
- 公开分发整体按 `GPL-3.0-or-later`；原 ReTri MIT 与上游署名副本保留，详见 [README](README.md)、[LICENSE](LICENSE)。

## 目录与责任

| 路径 | 用途 |
|---|---|
| `scripts/`、`packages/base/`、`packages/retri-lab/` | ReTri 统一版源码、构建、回归与真 Chrome 验收 |
| `dist/rui-course-assistant.user.js` | 唯一正式产物，由 `scripts/build-all.js` 生成，不手改 |
| `packages/zhihuishu/` | 自带构建、src、test、tools、docs 和独立产物的智慧树内核 v0.6.74；是归档与独立基线，不是统一版构建输入 |
| `packages/chaoxing/`、`packages/yuketang/`、`packages/exam-export/` | 研究/历史来源 |
| `.github/workflows/ci.yml` | 统一版和归档内核两套自动门禁 |

## 改统一版（版本 2.8.0）

```bash
npm run build                    # 重建 dist/rui-course-assistant.user.js
npm test                         # 231 项：verify 43 + wiring 29 + 直答 51 + 静默 41 + 融合 67
npm run test:browser             # 42 项真 Chrome 仿真验收；可用 CHROME_PATH 指定浏览器
```

- 提交前 `git diff -- dist/rui-course-assistant.user.js` 应只包含真实重建产生的差异；产物和源码必须一起提交。
- 新增行为先补对应测试；全量合计 273 项，测试中用本地桩或仿真页面，不填真实账号、Key 或 Cookie。
- 雨课堂当前引擎在 `packages/retri-lab/retri-lab.js`，原上游作者翔子酱署名不可删。旧 OCS 的“静默/不自动动作”断言只描述其他域名仍使用的 legacy 路径，不代表雨课堂新引擎。

## 改归档智慧树内核（版本 0.6.74）

旧内核已整体迁入 `packages/zhihuishu/`；在仓库根执行以下命令即可，脚本会按自己的目录定位，不需要修改根产物。

```bash
node packages/zhihuishu/build.js
node packages/zhihuishu/tools/check-dist-fresh.js
node packages/zhihuishu/tools/check-test-registry.js
npm run test:legacy            # 755 项逻辑单测
node packages/zhihuishu/tools/check-docs-consistency.js --tests 755
```

改归档内核时，版本、CHANGELOG、`packages/zhihuishu/docs/PROJECT_MAP.md` 与测试计数必须同步；旧目录内已有完整说明，构建产物为 `packages/zhihuishu/dist/zhihuishu-helper.user.js`，不会替代根目录的统一版。

## 提交前检查

- [ ] 选对版本号：统一版 2.8.0；归档内核 0.6.74；不要跨包改版本。
- [ ] 跑对应全部门禁，失败为 0。
- [ ] 没有把 API Key、Cookie、浏览器 profile、真实课程或个人截图加入暂存区。
- [ ] Git 提交由人明确要求后执行；不要 force push，不改写两条既有历史。

新功能请附：问题、改动范围、对应用例、实际运行的命令与结果；界面改动附仿真截图，注明不是实盘账号。
