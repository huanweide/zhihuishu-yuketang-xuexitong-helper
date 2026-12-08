/**
 * enhance-modules.js —— 从自研智慧树包并入统一版的「确定可用」逻辑
 *
 * 来源与证据（都在 packages/zhihuishu/）：
 *   - 15-presence.js  在场感知让权        test/run.js §O (O1~O14)
 *   - 03-player.js    拟人随机暂停        test/run.js §38 / §74A
 *   - 11b-heuristic.js 离线启发式求解      test/run.js §68 七条
 *   - 14-stats.js     学习统计(来源/习惯分) test/run.js §34
 *   - 02d-guard.js    进展指纹看门狗      test/run.js §9c
 *
 * 红线：不 seek、不碰正式考试、验证码交人。本文件全部只做「观测 + 提示 + 轻量动作」，
 * 不改 OCS 内核状态机，不拦 API。每一项自带 window.__rei* 幂等守卫。
 */
'use strict';

const ENHANCE_MODULES = String.raw`
/* ================= ReTri 增强模块：在场感知（源自 15-presence.js） =================
 * 判据：人在电脑前时脚本不抢控制；离开 90 秒后才接管自动动作。
 * 事件用 passive 监听，不 preventDefault，不影响页面自身交互。
 */
(function () {
  'use strict';
  if (window.__reiPresence) return;
  window.__reiPresence = true;

  var IDLE_MS = 90 * 1000;
  var lastActivity = Date.now();
  var EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'];

  function mark() { lastActivity = Date.now(); }
  for (var i = 0; i < EVENTS.length; i++) {
    window.addEventListener(EVENTS[i], mark, { passive: true });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) mark();
  });
  window.addEventListener('focus', mark, { passive: true });

  window.__reiPresenceApi = {
    isUserPresent: function () {
      if (document.hidden) return false;
      return Date.now() - lastActivity < IDLE_MS;
    },
    shouldYield: function () {
      if (!window.__reiConfig || window.__reiConfig.yieldToUser === false) return false;
      return window.__reiPresenceApi.isUserPresent();
    },
    idleSeconds: function () {
      return Math.floor((Date.now() - lastActivity) / 1000);
    }
  };
})();

/* ================= ReTri 增强模块：拟人节奏（源自 03-player.js） =================
 * 0.3%/tick 概率、30~90s 随机暂停；在场时不做（让权）；暂停后由 OCS 的 onpause 恢复。
 * 只调 video.pause()，不 seek、不改 playbackRate。
 */
(function () {
  'use strict';
  if (window.__reiHumanPause) return;
  window.__reiHumanPause = true;

  var TICK_MS = 2000;
  var P = 0.003;
  var MIN_MS = 30 * 1000;
  var MAX_MS = 90 * 1000;
  var GRACE_MS = 10 * 1000;
  var bootAt = Date.now();
  var lastPauseAt = 0;
  var currentlyPausing = false;

  function findVideo() {
    var v = document.querySelector('video');
    if (v) return v;
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try {
        var d = frames[i].contentDocument;
        if (d) {
          var inner = d.querySelector('video');
          if (inner) return inner;
        }
      } catch (e) { /* 跨域跳过 */ }
    }
    return null;
  }

  setInterval(function () {
    if (currentlyPausing) {
      if (Date.now() - lastPauseAt > MAX_MS) currentlyPausing = false;
      return;
    }
    if (!window.__reiConfig || window.__reiConfig.humanPause === false) return;
    if (window.__reiPresenceApi && window.__reiPresenceApi.shouldYield()) return;
    if (Date.now() - bootAt < GRACE_MS) return;
    var v = findVideo();
    if (!v || v.paused || v.ended || v.readyState < 2) return;
    if (Math.random() >= P) return;
    try { v.pause(); } catch (e) { return; }
    lastPauseAt = Date.now();
    currentlyPausing = true;
    if (window.__reiToast) window.__reiToast('拟人短暂停顿，稍后自动继续');
  }, TICK_MS);
})();

/* ================= ReTri 增强模块：离线启发式（源自 11b-heuristic.js） =================
 * 纯函数，零网络零 Key。暴露到 window 供手动查题/低置信复核，不接自动答题链。
 */
(function () {
  'use strict';
  if (window.__reiHeuristic) return;
  window.__reiHeuristic = true;

  function normalize(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

  function solve(question, options) {
    var q = normalize(question);
    var opts = options || [];
    if (!q || opts.length < 2) return null;

    // 判断题
    var judge = /(判断题|对错|正确与否|说法是否正确)/.test(q);
    if (judge) {
      var yes = opts.filter(function (o) { return /^(对|正确|是|√|true)$/i.test(normalize(o.text || o)); });
      var no  = opts.filter(function (o) { return /^(错|错误|否|×|false)$/i.test(normalize(o.text || o)); });
      if (yes.length === 1 && no.length === 1) {
        var positive = /(正确|可以|能够|是|有|会|应该)/.test(q);
        return (positive ? yes[0] : no[0]).key || (positive ? yes[0] : no[0]);
      }
    }

    // 绝对化词通常错
    var absolute = /(一定|绝对|必然|所有|全部|任何|完全|永远|唯一|都必须)/.test(q);
    var soft = /(可能|通常|一般|往往|有时|部分|某些|相对|较好)/.test(q);
    if (absolute && !soft) {
      var weak = opts.filter(function (o) {
        var t = normalize(o.text || o);
        return /(可能|通常|一般|有时|部分|某些|不一定|相对)/.test(t);
      });
      if (weak.length === 1) return weak[0].key || weak[0];
    }

    // 「以上都对 / 以上都不对」
    var allRight = opts.filter(function (o) { return /(以上都对|以上都是|全部正确)/.test(normalize(o.text || o)); });
    if (allRight.length === 1) return allRight[0].key || allRight[0];
    var allWrong = opts.filter(function (o) { return /(以上都不对|以上都错|全部错误)/.test(normalize(o.text || o)); });
    if (allWrong.length === 1 && !/(不正确|错误|不属于)/.test(q)) return allWrong[0].key || allWrong[0];

    // 关键词重合度（弱信号，只在明显领先时给建议）
    var scored = opts.map(function (o) {
      var t = normalize(o.text || o);
      var hit = 0;
      var chars = q.replace(/[，。？！、；：""''（）()]/g, '');
      for (var i = 0; i < chars.length; i++) {
        var ch = chars.charAt(i);
        if (ch.length && t.indexOf(ch) >= 0) hit++;
      }
      return { opt: o, score: hit / Math.max(1, t.length) };
    }).sort(function (a, b) { return b.score - a.score; });

    if (scored.length >= 2 && scored[0].score > scored[1].score * 1.8 && scored[0].score > 0.12) {
      return scored[0].opt.key || scored[0].opt;
    }
    return null; // 低置信不猜，交人工
  }

  window.__reiHeuristicSolve = solve;
})();

/* ================= ReTri 增强模块：学习统计（源自 14-stats.js） =================
 * 只在视频真正在播时累加时长（OCS 原实现暂停也计）；来源计数由答题钩子写入。
 */
(function () {
  'use strict';
  if (window.__reiStats) return;
  window.__reiStats = true;

  var KEY = 'rei_study_stats_v1';
  var data;
  try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
  if (!data || typeof data !== 'object') {
    data = { today: '', todayMs: 0, totalMs: 0, sources: { bank: 0, llm: 0, heuristic: 0, skipped: 0 }, recent: [] };
  }
  function dayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  if (data.today !== dayKey()) { data.today = dayKey(); data.todayMs = 0; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 隐私模式跳过 */ }
  }

  var lastTick = 0;
  setInterval(function () {
    var v = document.querySelector('video');
    if (!v || v.paused || v.ended) { lastTick = 0; return; }
    var now = Date.now();
    if (lastTick && now - lastTick < 5000) {
      var delta = Math.min(now - lastTick, 3000);
      data.todayMs += delta;
      data.totalMs += delta;
      if (Math.random() < 0.1) save();
    }
    lastTick = now;
  }, 1000);

  window.__reiStatsApi = {
    addAnswer: function (source, question) {
      if (!(source in data.sources)) return;
      data.sources[source]++;
      data.recent.unshift({ t: Date.now(), s: source, q: String(question || '').slice(0, 60) });
      if (data.recent.length > 200) data.recent.length = 200;
      save();
    },
    summary: function () {
      var habit = Math.floor(data.todayMs / (30 * 60 * 1000));
      var rest = Math.max(0, 30 * 60 * 1000 - (data.todayMs % (30 * 60 * 1000)));
      return {
        todayMinutes: Math.round(data.todayMs / 60000),
        totalMinutes: Math.round(data.totalMs / 60000),
        habitPoints: habit,
        restMinutes: Math.ceil(rest / 60000),
        sources: Object.assign({}, data.sources)
      };
    }
  };
})();

/* ================= ReTri 增强模块：进展看门狗（源自 02d-guard.js） =================
 * 只做「观测 + 分级提示」，不跳节、不替用户做决定。T4 交人。
 */
(function () {
  'use strict';
  if (window.__reiGuard) return;
  window.__reiGuard = true;

  var LEVELS = [4 * 60000, 8 * 60000, 12 * 60000, 16 * 60000];
  var MSG = [
    '长时间无进展，已重新探测页面',
    '仍无进展，已提示唤醒播放器',
    '仍无进展，建议手动检查当前课程',
    '自动操作已暂停，请人工接管'
  ];
  var fingerprint = '';
  var changedAt = Date.now();
  var lastLevel = -1;
  var stopped = false;

  function sample() {
    var v = document.querySelector('video');
    var done = document.querySelectorAll('.time_icofinish, [class*="time_icofinish"]').length;
    var cur = v ? Math.floor(v.currentTime) : -1;
    var sig = done + '|' + cur + '|' + (v && v.ended ? 'e' : 'p');
    if (sig !== fingerprint) { fingerprint = sig; changedAt = Date.now(); lastLevel = -1; stopped = false; return; }
    var idle = Date.now() - changedAt;
    for (var i = LEVELS.length - 1; i >= 0; i--) {
      if (idle >= LEVELS[i] && lastLevel < i) {
        lastLevel = i;
        if (window.__reiToast) window.__reiToast('[看门狗 T' + (i + 1) + '] ' + MSG[i]);
        if (i === 3) stopped = true;
        break;
      }
    }
  }
  setInterval(sample, 15000);

  window.__reiGuardApi = {
    isStopped: function () { return stopped; },
    idleSeconds: function () { return Math.floor((Date.now() - changedAt) / 1000); }
  };
})();

/* ================= ReTri 增强模块：统一提示入口 ================= */
(function () {
  'use strict';
  if (window.__reiToast) return;
  window.__reiToast = function (msg) {
    var box = document.getElementById('rei-toast-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'rei-toast-box';
      box.style.cssText = [
        'position:fixed', 'left:50%', 'bottom:24px', 'transform:translateX(-50%)',
        'z-index:2147483647', 'max-width:min(90vw,520px)', 'padding:10px 16px',
        'border-radius:10px', 'background:rgba(31,27,21,.92)', 'color:#F2EAD9',
        'font:13px/1.5 -apple-system,"Microsoft YaHei",sans-serif',
        'box-shadow:0 8px 28px rgba(0,0,0,.28)', 'pointer-events:none',
        'transition:opacity .25s,transform .25s'
      ].join(';');
      document.documentElement.appendChild(box);
    }
    box.textContent = msg;
    box.style.opacity = '1';
    clearTimeout(box._timer);
    box._timer = setTimeout(function () { box.style.opacity = '0'; }, 3200);
  };
})();

/* ================= ReTri 增强模块：统一配置 ================= */
(function () {
  'use strict';
  if (window.__reiConfig) return;
  var cfg = { yieldToUser: true, humanPause: true };
  try {
    var saved = JSON.parse(localStorage.getItem('rei_enhance_config') || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.yieldToUser === 'boolean') cfg.yieldToUser = saved.yieldToUser;
      if (typeof saved.humanPause === 'boolean') cfg.humanPause = saved.humanPause;
    }
  } catch (e) { /* ignore */ }
  window.__reiConfig = cfg;
  window.__reiConfigSet = function (key, val) {
    if (!(key in cfg)) return false;
    cfg[key] = !!val;
    try { localStorage.setItem('rei_enhance_config', JSON.stringify(cfg)); } catch (e) {}
    return true;
  };
})();
`;

module.exports = { ENHANCE_MODULES };
