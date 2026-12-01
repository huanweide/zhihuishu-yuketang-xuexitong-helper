// src/watch/ykt-watch.js
// 自动看课：播放 / 静音 / 倍速 / 播完切下一个任务点
//
// 只做四件事，不改平台网络层：
//   1. 找 .detail-container video 并播放
//   2. 静音 + 设定倍速
//   3. 被暂停时自动续播（平台弹题、切 tab 都会 pause）
//   4. 播完找下一个未完成的 leaf-item 并点进去
//
// 切节用的是合成点击（next.click()），雨课堂目前没有公开证据表明做 isTrusted 检查。
// 如果页面上出现「检测到异常」类文案，本模块会自动停手并提示。

const state = {
  running: false,
  timer: null,
  rate: 1,
  mute: true,
  endedHandled: false,
  blocked: false,
  currentVideo: null,
  optionsApplied: false,
};

const DETECT_PAT = /检测到异常脚本|请关闭插件|异常脚本|检测到作弊/;

function log(...a) {
  console.log('[Rui助手][看课]', ...a);
}

function getVideo() {
  // 雨课堂的播放器容器随页面类型变化：
  //   普通课件       .detail-container video
  //   课堂回顾       .xtplayer / .video-container（路径 /v2/web/student-lesson-report/…）
  //   AI 数字人      .digital-human-video-element-selector
  // 精确选择器都落空时，退回「页面里第一个有有效时长的 video」，
  // 避免改版或新页面类型直接判成「没有视频」。
  const direct = document.querySelector(
    '.detail-container video, .xtplayer video, .video-container video, ' +
      '.digital-human-video-element-selector video, video.digital-human-video-element-selector'
  );
  if (direct) return direct;

  const all = Array.from(document.querySelectorAll('video'));
  return all.find((v) => Number.isFinite(v.duration) && v.duration > 0) || null;
}

function getJobs() {
  return Array.from(document.querySelectorAll('div.leaf-item'));
}

function getNextJob() {
  const jobs = getJobs();
  const idx = jobs.findIndex((j) => j.classList.contains('is-active'));
  return jobs.find((j, i) => {
    if (i <= idx) return false;
    const tag = (j.querySelector('.leaf-item-tag')?.textContent || '').trim();
    const supported = ['视频', '作业', '讨论', '图文'].includes(tag);
    const finished = !!j.querySelector('[class*=yuanquangou]');
    return supported && !finished;
  });
}

function pageBlocked() {
  try {
    const t = document.body ? document.body.innerText : '';
    return t.length < 200000 && DETECT_PAT.test(t);
  } catch (e) {
    return false;
  }
}

function setStatus(msg) {
  try {
    window.dispatchEvent(new CustomEvent('rui-watch-status', { detail: msg }));
  } catch (e) { /* 忽略 */ }
  log(msg);
}

/**
 * 设置倍速与音量。
 *
 * 关键：雨课堂播放器会重置直接写上去的 media.playbackRate，
 * 必须改它自己的 Vue 实例（.xtplayer.__vue__.player.options），再 init() 生效。
 * 拿不到实例时退回直接改 media 属性。
 */
function applyPlayerOptions(v) {
  const rate = state.rate;
  const vol = state.mute ? 0 : 1;
  try {
    const vue = document.querySelector('.xtplayer')?.__vue__;
    if (vue && vue.player && vue.player.options) {
      vue.player.options.speed.value = Number(rate);
      vue.player.options.volume.value = vol;
      if (typeof vue.player.init === 'function') vue.player.init();
      return true;
    }
  } catch (e) { /* 忽略，走兜底 */ }
  try {
    if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate;
    if (state.mute) { v.muted = true; v.volume = 0; }
  } catch (e) { /* 忽略 */ }
  return false;
}

/** 挂 pause 事件（比 2 秒轮询更及时），只挂一次 */
function bindPause(v) {
  if (!v || v.__ruiWatchBound) return;
  v.__ruiWatchBound = true;
  v.addEventListener('pause', () => {
    if (!state.running || v.ended) return;
    setTimeout(() => {
      if (state.running && v.paused && !v.ended) {
        const p = v.play();
        if (p && p.catch) p.catch(() => { /* 自动播放被拦截 */ });
      }
    }, 1200);
  });
}

function ensurePlaying(v) {
  try {
    if (state.mute) {
      v.muted = true;
      v.volume = 0;
    }
    // 首次或倍速偏离时才动播放器选项，避免每轮都 init()
    if (!state.optionsApplied || Math.abs(v.playbackRate - state.rate) > 0.01) {
      applyPlayerOptions(v);
      state.optionsApplied = true;
    }
    if (v.paused && !v.ended) {
      const p = v.play();
      if (p && p.catch) p.catch(() => { /* 自动播放被拦截，等用户交互 */ });
    }
  } catch (e) { /* 忽略 */ }
}

function tick() {
  if (!state.running) return;

  if (pageBlocked()) {
    state.blocked = true;
    stop();
    setStatus('检测到页面异常提示，已自动停止看课');
    return;
  }

  const v = getVideo();
  if (!v) {
    setStatus('当前任务点没有视频，尝试切下一个…');
    goNext();
    return;
  }

  // 播放器换片：旧元素脱离文档 → 重置本轮状态
  if (state.currentVideo && state.currentVideo !== v && state.currentVideo.isConnected === false) {
    setStatus('检测到视频切换，重新接管');
    state.endedHandled = false;
    state.optionsApplied = false;
  }
  state.currentVideo = v;
  bindPause(v);

  if (v.ended || (v.duration && v.currentTime / v.duration >= 0.995)) {
    if (!state.endedHandled) {
      state.endedHandled = true;
      setStatus('本节视频已播完，切换下一个任务点');
      goNext();
    }
    return;
  }

  ensurePlaying(v);
  const pct = v.duration ? Math.round((v.currentTime / v.duration) * 100) : 0;
  setStatus(`播放中 ${pct}% · ${state.rate}×`);
}

function goNext() {
  const next = getNextJob();
  if (!next) {
    // 课堂回顾页没有 leaf-item 任务点列表，这里不能停：
    // 用户手动切到下一段视频后，tick 里的「视频换片」检测会重新接管。
    setStatus('没有未完成的任务点（可手动切下一节，脚本会继续接管）');
    state.endedHandled = true;
    return;
  }
  try {
    next.click();
    state.endedHandled = false;
    setTimeout(() => {
      if (state.running) setStatus('已切换，等待视频加载…');
    }, 2500);
  } catch (e) {
    setStatus('切换任务点失败：' + e.message);
  }
}

export function start(rate = 1, mute = true) {
  if (state.running) return;
  state.running = true;
  state.rate = Number(rate) || 1;
  state.mute = !!mute;
  state.endedHandled = false;
  state.blocked = false;
  state.currentVideo = null;
  state.optionsApplied = false;
  setStatus('自动看课已启动');
  state.timer = setInterval(tick, 2000);
  tick();
}

export function stop() {
  state.running = false;
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

export function toggle(rate, mute) {
  if (state.running) {
    stop();
    setStatus('自动看课已停止');
  } else {
    start(rate, mute);
  }
  return state.running;
}

export function isRunning() {
  return state.running;
}

export function setRate(rate) {
  state.rate = Number(rate) || 1;
  state.optionsApplied = false;   // 下一轮重新下发播放器选项
}

export function setMute(m) {
  state.mute = !!m;
}

export const yktWatch = { start, stop, toggle, isRunning, setRate, setMute };
