// src/watch/ykt-watch.js
// 看课引擎 —— 后端逻辑完整移植木金网课助手（OCS 4.16.3 打包版）的雨课堂实现：
//   v2_watch   (原 L19996)：Vue 设倍速/音量 → currentTime=1 → onpause 续播 → onended 回调
//   playMedia  (原 L8197 )：播放失败分类处理（用户未交互 → 提示点击后重试）
//   自动下一节 (原 L19660)：学习页读 Vue chapter_list + leaf_schedules → .leaf-detail
//                          视频页播完 → 跳回学习页 → 找下一个未完成视频/讨论 → 点击
// 状态用 sessionStorage 保存，跨页面导航（含 SPA push）自动续跑——这是木金能
// 「一键挂完整门课」而我们原来不行的根本原因。
//
// 页面分流：
//   A. v2 学习页   /v2/web/studentLog 或 /pro/lms/*/*/studycontent
//   B. v2 视频页   /v2/web/xcloud/video-student
//   C. 直播上课页  /lesson/fullscreen/v3/*
//   D. 课堂回顾    /v2/web/student-lesson-report/*

const SS_KEY = 'rui_ykt_watch_state';

const state = {
  running: false,
  timer: null,
  routeTimer: null,
  rate: 1.5,
  mute: true,
  endedHandled: false,
  blocked: false,
  currentVideo: null,
  optionsApplied: false,
  // 木金同款跨页状态
  auto: false,
  goNext: false,
  currentLeafIndex: -1,
  currentStudyUrl: '',
  watchToken: 0, // 每次启动递增，旧的视频监听过期作废
};

const DETECT_PAT = /检测到异常脚本|请关闭插件|异常脚本|检测到作弊/;

// 本次会话已点过的任务点索引：防止某个任务点打不开时被反复点击形成死循环
const processedLeaf = new Set();

function log(...a) {
  console.log('[Rui助手][看课]', ...a);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** 木金 waitForElement 同款：轮询直到出现或超时（超时返回 null，不抛错） */
function waitForElement(selector, timeoutSeconds = 10, root = document) {
  return new Promise((resolve) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const el =
        typeof selector === 'function' ? selector() : root.querySelector(selector);
      if (el) {
        clearInterval(timer);
        resolve(el);
      } else if (Date.now() - started > timeoutSeconds * 1000) {
        clearInterval(timer);
        resolve(null);
      }
    }, 300);
  });
}

/* ================= 跨页状态（sessionStorage） ================= */

function loadPersisted() {
  try {
    return JSON.parse(sessionStorage.getItem(SS_KEY) || 'null') || {};
  } catch (e) {
    return {};
  }
}

function persist() {
  try {
    sessionStorage.setItem(
      SS_KEY,
      JSON.stringify({
        auto: state.auto,
        goNext: state.goNext,
        currentLeafIndex: state.currentLeafIndex,
        currentStudyUrl: state.currentStudyUrl,
        rate: state.rate,
        mute: state.mute,
      })
    );
  } catch (e) {
    /* 忽略 */
  }
}

/* ================= 页面类型 ================= */

function pageType() {
  const p = location.pathname;
  if (/student-lesson-report/.test(p)) return 'report';
  if (/lesson\/fullscreen\/v3/.test(p)) return 'live';
  if (/xcloud\/video-student/.test(p)) return 'video';
  if (/studentLog/.test(p)) return 'studentLog';
  if (/studycontent/.test(p)) return 'study';
  if (/lms\/.*\/forum/.test(p)) return 'forum';
  return 'other';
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
  } catch (e) {
    /* 忽略 */
  }
  log(msg);
}

/* ================= playMedia（移植 L8197） ================= */

async function playMedia(playFunction) {
  const tryPlay = () =>
    new Promise((resolve, reject) => {
      try {
        const res = playFunction();
        if (res && res.then) res.then(resolve).catch(reject);
        else resolve();
      } catch (err) {
        reject(err);
      }
    });

  try {
    await tryPlay();
    return true;
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    if (msg.includes("user didn't interact with the document first")) {
      // 自动播放被浏览器的用户交互策略拦截：提示用户点一下页面，点击后自动重试
      setStatus('浏览器要求先点击页面一次才能自动播放，点击任意位置后继续');
      const retry = () => {
        document.removeEventListener('click', retry, true);
        tryPlay().catch(() => {});
      };
      document.addEventListener('click', retry, true);
      return false;
    }
    if (msg.includes('no supported sources')) {
      setStatus('当前视频无法播放（没有可用音源）');
    } else {
      setStatus('播放出现问题：' + msg.slice(0, 80));
    }
    return false;
  }
}

/* ================= v2_watch（移植 L19996） ================= */

async function v2Watch(rate, mute) {
  const token = ++state.watchToken;

  const set = async () => {
    await sleep(1000);
    const isDigitalHuman = !!document.querySelector('.digital-human-video-element-selector');
    if (isDigitalHuman) {
      // 木金：AI 学伴视频需在学习内容中进入，成绩单入口直接报错。
      // 我们不中断流程：提示后交给调用方跳过本节。
      throw new Error('AI学伴视频请在学习内容中进入，本节跳过');
    }
    // 木金主路径：Vue 播放器实例设倍速/音量（直改 media 会被播放器重置）
    try {
      const vue = document.querySelector('.xtplayer') && document.querySelector('.xtplayer').__vue__;
      if (vue && vue.player && vue.player.options) {
        vue.player.options.speed.value = parseFloat(String(rate));
        vue.player.options.volume.value = mute ? 0 : 1;
        if (typeof vue.player.init === 'function') vue.player.init();
      } else {
        const direct = document.querySelector('video');
        if (direct) {
          direct.playbackRate = Number(rate) || 1;
          direct.muted = !!mute;
          direct.volume = mute ? 0 : 1;
        }
      }
    } catch (e) {
      /* Vue 不在就走下面的 media 兜底 */
    }
    const media = await waitForElement('video', 10);
    if (!media) throw new Error('video not found!');
    await sleep(1000);
    state.currentVideo = media;
    // 木金原样：跳到第 1 秒，触发播放器状态刷新与进度上报
    try {
      media.currentTime = 1;
    } catch (e) {
      /* 忽略 */
    }
    return media;
  };

  setStatus('开始播放');
  const video = await set();

  return new Promise((resolve) => {
    playMedia(() => video.play());
    video.onpause = async () => {
      if (token !== state.watchToken) return; // 已换片/已停止
      if (!video.ended) {
        await sleep(1000);
        if (token === state.watchToken && !video.ended) video.play().catch(() => {});
      }
    };
    // 停止或被新会话取代时主动释放，避免 Promise 永远挂着
    const guard = setInterval(() => {
      if (!state.running || token !== state.watchToken) {
        clearInterval(guard);
        resolve();
      }
    }, 1000);
    video.onended = () => {
      clearInterval(guard);
      if (token === state.watchToken) resolve();
    };
  });
}

/* ================= 学习页任务点引擎（移植 L19718-19806） ================= */

function bindStudyPageEngine() {
  return (async () => {
    // 木金：studentLog 页先点开内容 tab
    if (pageType() === 'studentLog') {
      const tab = await waitForElement('#tab-content', 8);
      if (tab) {
        tab.click();
        setStatus('已进入学习页，等待课程内容加载');
        await sleep(1500);
      }
      // 点 tab 后 URL 可能不变，这里不 return，继续往下读课程数据
    }

    // studycontent 页：读 Vue 数据，绑定任务点
    await waitForElement('.chapter-list', 10);
    await sleep(2000);
    const container = document.querySelector('.study-content__container');
    const vueData = container && container.__vue__;
    if (!vueData) {
      setStatus('未读到课程数据（__vue__），请刷新页面重试');
      return;
    }

    // 展开 chapter_list 成扁平 leaf_list（木金原样）
    const chapterList = JSON.parse(JSON.stringify(vueData.chapter_list || []));
    const leafSchedules = vueData.leaf_schedules || {};
    const leafList = [];
    while (chapterList.length > 0) {
      const chapter = chapterList.shift();
      if (!chapter) break;
      while (chapter.section_leaf_list && chapter.section_leaf_list.length > 0) {
        const leaf = chapter.section_leaf_list.shift();
        if (!leaf) break;
        if (leaf.leaf_list) leafList.push(...leaf.leaf_list);
        else leafList.push(leaf);
      }
    }

    const leafs = Array.from(document.querySelectorAll('.leaf-detail'));
    if (!leafs.length) {
      setStatus('页面没有 .leaf-detail 任务点');
      return;
    }

    const getJobName = (el) =>
      (el.querySelector('.leaf-title') && el.querySelector('.leaf-title').textContent) || '未知章节';

    // 用户手动点任务点：记录索引与学习页地址（木金原样）
    // 去重：route 可能多次进入本函数，重复绑定会让监听叠加
    if (!leafs[0].__ruiLeafBound) {
      leafs.forEach((leaf, index) => {
        leaf.addEventListener('click', () => {
          state.goNext = false;
          state.currentLeafIndex = index;
          state.currentStudyUrl = location.href;
          persist();
          setStatus('正在学习：' + getJobName(leaf));
        });
      });
      leafs.forEach((leaf) => {
        leaf.__ruiLeafBound = true;
      });
    }

    const currentLeaf = leafs[state.currentLeafIndex];
    if (currentLeaf) {
      currentLeaf.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const isLeafFinished = (index) => {
      const leafId = leafList[index] && leafList[index].id;
      if (!leafId) return false;
      return leafSchedules[leafId] === 1;
    };

    // 木金 getNext：从当前往后找第一个 视频/讨论 且未完成的任务点
    // 注意：必须用 found 标记，否则循环走完会返回最后一个（已完成的）任务点，
    // 造成「反复点最后一节」的死循环——木金原实现没有这个保护。
    const getNext = () => {
      let index = state.currentLeafIndex;
      let found = false;
      while (index + 1 < leafs.length) {
        index++;
        const el = leafs[index];
        const supported = ['.iconfont.icon--shipin', '.iconfont.icon--taolun1'].some((sel) =>
          el.querySelector(sel)
        );
        if (supported && !isLeafFinished(index) && !processedLeaf.has(index)) {
          found = true;
          break;
        }
      }
      return found ? leafs[index] : null;
    };

    const next = getNext();
    if (!next) {
      setStatus('检测到当前课程全部完成');
      stop();
      return;
    }

    // auto=true 是核心：续跑 / 视频播完返回后都要继续点下一个，
    // 不能只看 goNext，否则关页面再打开就停在原地不动。
    if (state.auto || state.goNext || state.currentLeafIndex === -1) {
      const name = getJobName(next);
      state.goNext = false;
      state.currentLeafIndex = leafs.indexOf(next);
      processedLeaf.add(state.currentLeafIndex);
      persist();
      setStatus('3 秒后自动进入：' + name);
      await sleep(3000);
      if (!state.running) return;
      next.click();
    } else {
      setStatus('已就绪：点击任意任务点开始，之后自动连播');
    }
  })();
}

/* ================= 视频页流程 ================= */

async function runVideoPageFlow() {
  // 先确认这真是可播视频页；拿不到容器就停手，绝不 goNext（否则会在学习页和视频页之间死循环）
  const box = await waitForElement('#video-box, .digital-human-video-element-selector', 10);
  if (!box) {
    setStatus('本页没有可播放的视频容器，已停止自动跳转，请手动处理');
    return;
  }
  await sleep(2000);
  if (!state.running) return;

  let ok = false;
  try {
    await v2Watch(state.rate, state.mute);
    ok = true;
  } catch (e) {
    setStatus(String(e.message || e));
  }

  if (!state.running) return;

  // 失败（AI 学伴、无音源、video 找不到）不推进，避免反复点同一个任务点
  if (!ok) {
    setStatus('本节未能播放完成，已停在当前页，请手动处理或换下一节');
    return;
  }

  // 木金原样：播完 → goNext=true → 3 秒后跳回学习页，由学习页引擎点下一个
  state.goNext = true;
  persist();
  setStatus('视频学习完成，即将自动进入下一节');
  await sleep(3000);
  if (!state.running) return;
  const back = state.currentStudyUrl;
  if (back && back !== location.href) {
    location.href = back;
  } else {
    setStatus('视频已完成。未记录学习页地址，请手动返回课程页');
  }
}

/* ================= 讨论页（移植 L19690） ================= */

async function runForumFlow() {
  const list = await waitForElement('.new_discuss_list', 8);
  const textarea = await waitForElement('textarea.el-textarea__inner', 8);
  if (!list || !textarea) {
    setStatus('讨论区元素加载失败，请刷新重试');
    return;
  }
  const posts = Array.from(list.querySelectorAll('.cont_detail'))
    .map((el) => (el.textContent || '').trim())
    .filter((t) => t);
  if (!posts.length) {
    setStatus('讨论区没有可参考的评论，跳过');
    return;
  }
  // 随机取一条已有评论（木金 random 模式）
  textarea.value = posts[Math.floor(Math.random() * posts.length)];
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(1000);
  const submit = await waitForElement('button.submitComment', 6);
  if (submit) {
    submit.click();
    setStatus('评论已提交，即将进入下一节');
    state.goNext = true;
    persist();
    await sleep(3000);
    if (state.running && state.currentStudyUrl && state.currentStudyUrl !== location.href) {
      location.href = state.currentStudyUrl;
    }
  } else {
    setStatus('未找到评论提交按钮');
  }
}

/* ================= 直播上课页（保留原 .leaf-item 逻辑） ================= */

function getVideo() {
  return (
    document.querySelector(
      '.detail-container video, .xtplayer video, .video-container video, ' +
        '.digital-human-video-element-selector video'
    ) ||
    Array.from(document.querySelectorAll('video')).find(
      (v) => Number.isFinite(v.duration) && v.duration > 0
    ) ||
    null
  );
}

function getJobs() {
  return Array.from(document.querySelectorAll('div.leaf-item'));
}

function getNextJob() {
  const jobs = getJobs();
  const idx = jobs.findIndex((j) => j.classList.contains('is-active'));
  return (
    jobs.find((j, i) => {
      if (i <= idx) return false;
      const tag = (j.querySelector('.leaf-item-tag') &&
        j.querySelector('.leaf-item-tag').textContent) || '';
      const supported = ['视频', '作业', '讨论', '图文'].includes(tag.trim());
      const finished = !!j.querySelector('[class*=yuanquangou]');
      return supported && !finished;
    }) || null
  );
}

function bindPause(v) {
  if (!v || v.__ruiWatchBound) return;
  v.__ruiWatchBound = true;
  v.addEventListener('pause', () => {
    if (!state.running || v.ended) return;
    setTimeout(() => {
      if (state.running && v.paused && !v.ended) {
        const p = v.play();
        if (p && p.catch) p.catch(() => {});
      }
    }, 1000);
  });
}

function tickLive() {
  if (!state.running) return;

  if (pageBlocked()) {
    state.blocked = true;
    stop();
    setStatus('检测到页面异常提示，已自动停止看课');
    return;
  }

  const v = getVideo();
  if (!v) {
    const next = getNextJob();
    if (next) {
      setStatus('当前任务点没有视频，切下一个');
      next.click();
    } else {
      setStatus('没有可播放的视频与任务点');
    }
    return;
  }

  if (state.currentVideo && state.currentVideo !== v && state.currentVideo.isConnected === false) {
    state.endedHandled = false;
    state.optionsApplied = false;
  }
  state.currentVideo = v;
  bindPause(v);

  // 倍速/音量：Vue 优先，直改兜底（live 页与 v2 页结构不同，双保险）
  if (!state.optionsApplied || Math.abs(v.playbackRate - state.rate) > 0.01) {
    try {
      const el = document.querySelector('.xtplayer');
      const vue = el && el.__vue__;
      if (vue && vue.player && vue.player.options) {
        vue.player.options.speed.value = parseFloat(String(state.rate));
        vue.player.options.volume.value = state.mute ? 0 : 1;
        if (typeof vue.player.init === 'function') vue.player.init();
      }
    } catch (e) {
      /* 忽略 */
    }
    try {
      v.muted = !!state.mute;
      v.volume = state.mute ? 0 : 1;
      if (Math.abs(v.playbackRate - state.rate) > 0.01) v.playbackRate = Number(state.rate) || 1;
    } catch (e) {
      /* 忽略 */
    }
    state.optionsApplied = true;
  }

  if (v.ended || (v.duration && v.currentTime / v.duration >= 0.995)) {
    if (!state.endedHandled) {
      state.endedHandled = true;
      setStatus('本节视频已播完，切换下一个任务点');
      const next = getNextJob();
      if (next) {
        state.endedHandled = false;
        next.click();
      } else {
        setStatus('没有未完成的任务点了');
        stop();
      }
    }
    return;
  }

  if (v.paused && !v.ended) {
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }
}

/* ================= 课堂回顾页（只接管播放） ================= */

function tickReport() {
  if (!state.running) return;
  const v = getVideo();
  if (!v) return;
  bindPause(v);
  if (!state.optionsApplied || Math.abs(v.playbackRate - state.rate) > 0.01) {
    try {
      v.muted = !!state.mute;
      v.volume = state.mute ? 0 : 1;
      v.playbackRate = Number(state.rate) || 1;
    } catch (e) {
      /* 忽略 */
    }
    state.optionsApplied = true;
  }
  if (v.paused && !v.ended) {
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }
}

/* ================= 路由调度（SPA push 自动重入） ================= */

function route() {
  if (!state.running) return;
  const type = pageType();

  // 每类页面的轮询定时器只保留一个，避免路由切换后旧 timer 残留
  if (state.timer && type !== 'live' && type !== 'report') {
    clearInterval(state.timer);
    state.timer = null;
  }

  if (type === 'study' || type === 'studentLog') {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    bindStudyPageEngine();
  } else if (type === 'video') {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    runVideoPageFlow();
  } else if (type === 'forum') {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    runForumFlow();
  } else if (type === 'live') {
    if (!state.timer) {
      state.timer = setInterval(tickLive, 2000);
      tickLive();
    }
  } else if (type === 'report') {
    if (!state.timer) {
      state.timer = setInterval(tickReport, 2000);
      tickReport();
    }
  }
}

function startRouteWatcher() {
  if (state.routeTimer) return;
  let last = location.pathname;
  state.routeTimer = setInterval(() => {
    if (!state.running) return;
    if (location.pathname !== last) {
      last = location.pathname;
      log('路由变化 →', last);
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
      state.endedHandled = false;
      state.optionsApplied = false;
      route();
    }
  }, 500);
}

/* ================= 对外 API ================= */

export function start(rate = 1.5, mute = true) {
  state.running = true;
  state.rate = Number(rate) || 1.5;
  state.mute = !!mute;
  state.endedHandled = false;
  state.blocked = false;
  state.currentVideo = null;
  state.optionsApplied = false;
  state.auto = true;
  state.watchToken++;
  processedLeaf.clear();

  // 首次启动且没有来源页：记录当前页（学习页场景）
  if (!state.currentStudyUrl && /studycontent|studentLog/.test(location.pathname)) {
    state.currentStudyUrl = location.href;
  }
  persist();

  setStatus('自动看课已启动（' + state.rate + '× ' + (state.mute ? '静音' : '有声') + '）');
  route();
  startRouteWatcher();
}

export function stop() {
  state.running = false;
  state.auto = false;
  state.goNext = false;
  state.watchToken++;
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  if (state.routeTimer) {
    clearInterval(state.routeTimer);
    state.routeTimer = null;
  }
  persist();
  setStatus('自动看课已停止');
}

export function toggle(rate, mute) {
  if (state.running) {
    stop();
  } else {
    start(rate, mute);
  }
  return state.running;
}

export function isRunning() {
  return state.running;
}

export function setRate(rate) {
  state.rate = Number(rate) || 1.5;
  state.optionsApplied = false;
  persist();
}

export function setMute(m) {
  state.mute = !!m;
  persist();
}

/**
 * 页面加载时自动续跑：
 * sessionStorage 里有 auto=true 就接着上次的进度继续——
 * 这就是木金「点一次，挂完整门课」的机制。
 */
export function resumeIfNeeded() {
  const saved = loadPersisted();
  if (saved && saved.auto) {
    state.running = true;
    state.auto = true;
    state.goNext = !!saved.goNext;
    state.currentLeafIndex = Number.isFinite(saved.currentLeafIndex)
      ? saved.currentLeafIndex
      : -1;
    state.currentStudyUrl = saved.currentStudyUrl || '';
    state.rate = Number(saved.rate) || 1.5;
    state.mute = saved.mute !== false;
    state.endedHandled = false;
    state.optionsApplied = false;
    log('检测到上次会话，自动续跑');
    setStatus('自动看课已恢复（' + state.rate + '× ' + (state.mute ? '静音' : '有声') + '）');
    route();
    startRouteWatcher();
    return true;
  }
  return false;
}

export const yktWatch = { start, stop, toggle, isRunning, setRate, setMute, resumeIfNeeded };
