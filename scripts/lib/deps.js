/**
 * 可选依赖解析：优先仓库根依赖，其次 packages/zhihuishu 已有依赖。
 * 不写死任何机器的绝对路径；CI 在根目录 npm install 后即可运行。
 */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
function resolveDep(name) {
  const bases = [ROOT, path.join(ROOT, 'packages/zhihuishu'), process.cwd()];
  for (const base of bases) {
    try { return require.resolve(name, { paths: [base] }); }
    catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; }
  }
  throw new Error('缺少测试依赖 ' + name + '，请先在仓库根目录执行 npm install');
}
function loadDep(name) { return require(resolveDep(name)); }
module.exports = { loadDep, resolveDep };
