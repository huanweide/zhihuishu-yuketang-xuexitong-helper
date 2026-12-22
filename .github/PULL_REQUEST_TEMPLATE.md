## 这个 PR 解决什么

<!-- 一句话：改了什么、为什么改。若关联 issue，请附链接。 -->

## 改动范围

- [ ] ReTri 统一版（`scripts/`、`packages/base/`、`packages/retri-lab/`，版本 2.8.0）
- [ ] 归档智慧树内核（`packages/zhihuishu/`，独立版本 0.6.74）
- [ ] 测试 / 构建脚本 / CI
- [ ] 文档（README / CHANGELOG / docs / CONTRIBUTING）

## 门禁自检

两套版本与责任见 [CONTRIBUTING.md](../CONTRIBUTING.md)，不要混用版本号或覆盖根目录的正式产物。

```bash
npm run build
git diff --check
npm test                         # 统一版逻辑/契约 231 项
npm run test:browser             # 统一版真 Chrome 仿真 42 项，可用 CHROME_PATH
node packages/zhihuishu/tools/check-dist-fresh.js
node packages/zhihuishu/tools/check-test-registry.js
npm run test:legacy              # 归档智慧树内核 755 项
node packages/zhihuishu/tools/check-docs-consistency.js --tests 755
```

- [ ] 对应门禁全绿；没有运行的真机项目已注明原因
- [ ] 测试或文档计数有变化时，已同步对应包自己的文档
- [ ] 已确认暂存区没有 API Key、Cookie、浏览器 profile、真实课程或隐私截图
- [ ] 未改历史、未 force push；没有把旧独立产物覆盖统一版

## 备注

<!-- 权衡、残留限制、静态桩与实盘的区别、后续 TODO -->
