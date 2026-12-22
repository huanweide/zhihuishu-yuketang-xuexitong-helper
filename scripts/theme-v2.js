/**
 * theme-v2.js —— ReTri 统一版前端主题 v2（重建版）
 *
 * 设计原则（和 v1 的区别）：
 *   v1 = 零散 !important 覆盖，改一处漏一处；
 *   v2 = 先定义设计令牌（色/距/字/圆角/阴影），所有规则只引用令牌，
 *        并按「外壳 → 头部 → 菜单 → 正文 → 控件」分层，信息层级一眼可读。
 *
 * 约束：只改观感，不改任何 class 名 / DOM 结构 / 事件绑定 —— 按钮接线保持不变。
 */
'use strict';

const THEME_V2 = String.raw`
/* ================= ReTri 主题 v2 · 设计令牌 ================= */
:host, :root {
  --rei-bg: #FFFFFF;
  --rei-bg-soft: #FFF9F5;
  --rei-bg-tint: #FFF1E8;
  --rei-ink: #1F1B15;
  --rei-ink-2: #6B6258;
  --rei-ink-3: #9C9187;
  --rei-line: #EFE6DC;
  --rei-brand: #FF8A3D;
  --rei-brand-deep: #E85D1F;
  --rei-brand-ink: #B4470F;
  --rei-accent: #FF5F6D;
  --rei-ok: #1D9E75;
  --rei-warn: #854F0B;
  --rei-danger: #A32D2D;
  --rei-r-lg: 14px;
  --rei-r-md: 10px;
  --rei-r-sm: 7px;
  --rei-s-1: 4px;
  --rei-s-2: 8px;
  --rei-s-3: 12px;
  --rei-s-4: 16px;
  --rei-shadow: 0 18px 48px -18px rgba(31,27,21,.42);
  --rei-shadow-sm: 0 4px 14px rgba(31,27,21,.10);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}

/* ---- 1. 外壳 ---- */
container-element {
  border-radius: var(--rei-r-lg) !important;
  border: 1px solid var(--rei-line) !important;
  box-shadow: var(--rei-shadow) !important;
  overflow: hidden;
  background: var(--rei-bg) !important;
}

/* ---- 2. 头部：品牌区 ---- */
header-element {
  background: linear-gradient(135deg, var(--rei-brand) 0%, var(--rei-accent) 100%) !important;
  color: #fff !important;
  padding: var(--rei-s-2) var(--rei-s-2) 0 !important;
  border-radius: var(--rei-r-lg) var(--rei-r-lg) 0 0 !important;
}
header-element .profile {
  color: #fff !important;
  font-weight: 700 !important;
  font-size: 14px !important;
  letter-spacing: .4px !important;
  max-width: 170px !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
header-element .dropdown-trigger-element {
  color: #fff !important;
  background: rgba(255,255,255,.16) !important;
  border: 1px solid rgba(255,255,255,.30) !important;
  border-radius: 999px !important;
  padding: 3px 12px !important;
  text-decoration: none !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 20px !important;
  transition: background .16s ease, transform .12s ease !important;
}
header-element .dropdown-trigger-element:hover {
  background: rgba(255,255,255,.30) !important;
  transform: translateY(-1px) !important;
}
header-element .dropdown-trigger-element:active { transform: scale(.95) !important; }
header-element .dropdown.active .dropdown-trigger-element {
  background: #fff !important;
  color: var(--rei-brand-deep) !important;
  border-color: #fff !important;
}
header-element .switch { color: #fff !important; border-radius: var(--rei-r-sm) !important; }
header-element .switch:hover { background: rgba(255,255,255,.2) !important; }

/* ---- 2b. 下拉浮层：显式深字，防白底白字 ---- */
header-element .dropdown-content {
  background: #fff !important;
  color: var(--rei-ink) !important;
  border-radius: var(--rei-r-md) !important;
  box-shadow: 0 12px 32px rgba(31,27,21,.20) !important;
  padding: var(--rei-s-2) !important;
  border: 1px solid var(--rei-line) !important;
}
header-element .dropdown-content .dropdown-option {
  color: var(--rei-ink) !important;
  border-radius: var(--rei-r-sm) !important;
  padding: 7px 10px !important;
  font-size: 13px !important;
  line-height: 20px !important;
  transition: background .12s ease, color .12s ease !important;
}
header-element .dropdown-content .dropdown-option:hover {
  background: var(--rei-bg-tint) !important;
  color: var(--rei-brand-deep) !important;
}
header-element .dropdown-content .dropdown-option.active {
  background: rgba(255,138,61,.14) !important;
  color: var(--rei-brand-deep) !important;
  font-weight: 600 !important;
}

/* ---- 3. 顶部菜单栏：五个入口 ---- */
header-element .extra-menu-bar {
  border-top: 1px solid rgba(255,255,255,.24) !important;
  padding-top: 6px !important;
  gap: 6px !important;
}
header-element .extra-menu-bar .script-panel-link {
  border-radius: 999px !important;
  border: 1px solid rgba(255,255,255,.42) !important;
  background: rgba(255,255,255,.10) !important;
  color: #fff !important;
  padding: 3px 12px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  transition: background .16s ease, transform .12s ease !important;
}
header-element .extra-menu-bar .script-panel-link:hover {
  background: rgba(255,255,255,.28) !important;
  transform: translateY(-1px) !important;
}
header-element .extra-menu-bar .script-panel-link:active { transform: scale(.93) !important; }
header-element .extra-menu-bar .script-panel-link.active {
  background: #fff !important;
  border-color: #fff !important;
  color: var(--rei-brand-deep) !important;
  box-shadow: 0 2px 8px rgba(0,0,0,.12) !important;
}

/* ---- 4. 正文区 ---- */
script-panel-element {
  border-radius: 0 0 var(--rei-r-lg) var(--rei-r-lg) !important;
  padding: 0 var(--rei-s-3) var(--rei-s-3) !important;
  background: var(--rei-bg) !important;
}
script-panel-element .script-panel-body { padding: var(--rei-s-1) var(--rei-s-2) !important; }
.notes {
  border-radius: var(--rei-r-md) !important;
  background: var(--rei-bg-soft) !important;
  border-left: 3px solid var(--rei-brand) !important;
  color: var(--rei-ink-2) !important;
}
.card {
  border-radius: var(--rei-r-md) !important;
  border: 1px solid var(--rei-line) !important;
  box-shadow: var(--rei-shadow-sm) !important;
}

/* ---- 4b. 首页「兼容平台 / 快捷访问」信息分层 ---- */
.user-guide > div { margin-bottom: var(--rei-s-3) !important; }
.user-guide .base-style-button-secondary {
  background: var(--rei-bg-soft) !important;
  border: 1px solid var(--rei-line) !important;
  color: var(--rei-ink) !important;
  font-weight: 600 !important;
  padding: 6px 10px !important;
}
.user-guide .base-style-button-secondary:hover {
  background: var(--rei-bg-tint) !important;
  border-color: var(--rei-brand) !important;
  color: var(--rei-brand-deep) !important;
}

/* ---- 5. 控件三态统一 ---- */
button,
[class*="base-style-button"],
[class*="base-style-active-form-control"] {
  border-radius: var(--rei-r-sm) !important;
  transition: background .14s ease, border-color .14s ease, color .14s ease, transform .12s ease, box-shadow .14s ease !important;
}
button:hover,
[class*="base-style-button"]:hover {
  transform: translateY(-1px) !important;
  box-shadow: var(--rei-shadow-sm) !important;
}
button:active,
[class*="base-style-button"]:active { transform: scale(.97) !important; }
button:focus-visible,
[class*="base-style-button"]:focus-visible {
  outline: 2px solid var(--rei-brand) !important;
  outline-offset: 2px !important;
}
.base-style-switch:checked { background: var(--rei-brand) !important; }

/* 下拉点击脉冲 */
@keyframes rei-tap-pulse {
  0% { transform: scale(1); }
  45% { transform: scale(.9); }
  100% { transform: scale(1); }
}
header-element .dropdown-trigger-element.tap-pulse { animation: rei-tap-pulse .28s ease; }

/* ---- 6. 主窗（智慧树队列）视觉对齐令牌 ---- */
.mjn3-panel {
  border: 1px solid var(--rei-line) !important;
  box-shadow: var(--rei-shadow) !important;
  border-radius: var(--rei-r-lg) !important;
}
.mjn3-section-header { background: var(--rei-bg-soft) !important; color: var(--rei-ink-2) !important; }
.mjn3-home-btn:active,
.mjn3-btn:active { transform: scale(.94) !important; }

/* ---- 7. 滚动条 ---- */
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: rgba(31,27,21,.18); border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: rgba(31,27,21,.30); }

/* ---- 8. 减弱动画偏好（无障碍） ---- */
@media (prefers-reduced-motion: reduce) {
  button, [class*="base-style-button"],
  header-element .dropdown-trigger-element,
  header-element .extra-menu-bar .script-panel-link { transition: none !important; animation: none !important; }
}
`;

module.exports = { THEME_V2 };
