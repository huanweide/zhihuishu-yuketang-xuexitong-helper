/**
 * 进展看门狗：已停用（2026-12-17）
 *
 * 真实播放时，进度上报、长时间缓冲、平台异步入账都可能让「已完成节数 /
 * 视频秒数」长时间不变。用进展指纹判定卡死会把正在正常播放的课强行跳走或停机。
 *
 * 现在只保留同名空壳兼容旧调用点：不轮询、不计时、不跳节、不停机。
 * 自动流程只在平台明确报错时停止（见 16-selfguard.js）。
 */
(function () {
  'use strict';
  const ZHS = window.ZHS;
  if (!ZHS) return;
  if (ZHS.__mod02d_guard) return;
  ZHS.__mod02d_guard = true;

  ZHS.Guard = {
    disabled: true,
    start() {},
    stop() {},
  };
})();
