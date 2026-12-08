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

/* =====================================================================
 * 第二批：后端能力合并（对应 packages/zhihuishu/src/ 的可用逻辑）
 *   - 11b-heuristic.js  完整离线启发式（替换上面那版简化实现）
 *   - 16-selfguard.js   自检熔断：发现平台反脚本文案即停手
 *   - 05-scheduler.js   停止条件：看满 N 分钟自动暂停
 *   - 06b-course-hub.js 课程中心只读扫描与剩余统计
 *
 * 共同约束：末尾独立 IIFE，不碰 OCS 内核函数体；
 * 不 seek、不写 media.currentTime、不碰正式考试、验证码只提示不绕过。
 * ===================================================================== */
const ENHANCE_MODULES_V2 = String.raw`

/* ================= ReTri 增强模块：离线启发式（完整版，源自 11b-heuristic.js） =================
 * 比上面那版多了：包含关系排雷、否定式题干、多选、长度偏差、分差门槛。
 * 纯函数、零网络、零 Key；置信度不够返回 null，宁可不说也不瞎说。
 */
(function () {
  'use strict';
  if (window.__reiHeuristicFull) return;
  window.__reiHeuristicFull = true;

  function clean(s) { return String(s || '').replace(/[\s\u3000]+/g, ' ').trim(); }

  /* 只留「有信息量」的字符：选项序号、标点在题干里不存在，参与比对只会稀释信号 */
  function contentChars(s) {
    return clean(s)
      .replace(/^\s*[A-Za-z][.、,:：)）]?\s*/, '')
      .replace(/[，。；：？！、,.;:?!()（）「」【】"'“”‘’\-_/\\]/g, '');
  }

  /* 中文二元切分 + 英文整词：不引分词库，相邻字对能覆盖绝大多数实词 */
  function grams(s) {
    var out = [];
    var t = contentChars(s);
    var en = '';
    function push() { if (en.length) { out.push(en.toLowerCase()); en = ''; } }
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (/[a-zA-Z0-9]/.test(c)) { en += c; continue; }
      push();
      var next = t[i + 1];
      if (next && !/[a-zA-Z0-9]/.test(next)) out.push(c + next);
    }
    push();
    return out;
  }

  function tokenSet(s) {
    var set = {};
    var gs = grams(s);
    for (var i = 0; i < gs.length; i++) set[gs[i]] = 1;
    var t = contentChars(s);
    for (var j = 0; j < t.length; j++) {
      if (/[\u4e00-\u9fa5]/.test(t[j])) set[t[j]] = 1;
    }
    return set;
  }

  function setSize(set) { var n = 0; for (var k in set) if (set[k]) n++; return n; }

  function overlapRatio(stemSet, optText) {
    var opt = tokenSet(optText);
    var size = setSize(opt);
    if (!size) return 0;
    var hit = 0;
    for (var k in opt) if (opt[k] && stemSet[k]) hit++;
    return hit / Math.sqrt(size);
  }

  var ABSOLUTE = ['一定', '必定', '必然', '所有', '一切', '全都', '唯一', '只能', '绝不',
    '完全', '绝对', '不可能', '永远不会', '无论', '任何', '普遍适用', '无一例外'];
  var HEDGE = ['通常', '一般', '可能', '往往', '在一定条件下', '原则上', '多数', '常常',
    '有助于', '有利于', '之一', '视情况'];
  var NEG_STEM = ['不正确', '不属于', '不包括', '不符合', '不是', '错误', '除外', '不应',
    '不能', '不必', '不当', '不准', '不得', '没有'];
  var ALL_TRUE = ['以上都对', '以上都正确', '以上均是', '以上全部', '以上都是',
    '上述都对', '全部正确', '均正确', '都对'];
  var TRUE_WORDS = ['正确', '对', '是', '√', 'true', 't'];
  var FALSE_WORDS = ['错误', '错', '否', '×', 'false', 'f'];

  function has(list, t) { for (var i = 0; i < list.length; i++) if (t.indexOf(list[i]) >= 0) return true; return false; }
  function isNegatedStem(stem) { return has(NEG_STEM, stem); }
  function isoLetter(i) { return String.fromCharCode(65 + i); }

  function isJudgePair(opts) {
    var a = clean(opts[0]);
    var b = clean(opts[1]);
    var aTrue = /^(正确|对|是|√)/.test(a);
    var aFalse = /^(错误|错|否|×)/.test(a);
    var bTrue = /^(正确|对|是|√)/.test(b);
    var bFalse = /^(错误|错|否|×)/.test(b);
    return (aTrue && bFalse) || (aFalse && bTrue);
  }

  function solveJudgement(stem, opts) {
    var t = -1, f = -1;
    for (var i = 0; i < opts.length; i++) {
      var c = clean(opts[i]);
      if (t < 0 && /^(正确|对|是|√)/.test(c)) t = i;
      if (f < 0 && /^(错误|错|否|×)/.test(c)) f = i;
    }
    if (t < 0 || f < 0) return null;
    var absolute = has(ABSOLUTE, stem);
    return finish(opts, [absolute ? f : t], absolute ? 0.55 : 0.5,
      absolute ? '判断题：题干含绝对化词 → 判错' : '判断题：教材陈述默认判对');
  }

  function pickMultiple(ranked, neg) {
    var cands = neg ? ranked.slice().reverse() : ranked;
    var positive = [];
    for (var i = 0; i < cands.length; i++) {
      if (neg ? cands[i].score < 0 : cands[i].score > 0) positive.push(cands[i]);
    }
    var pool = positive.length >= 2 ? positive : cands;
    var max = Math.max(2, Math.min(3, Math.round(pool.length / 3)));
    var idxs = [];
    for (var j = 0; j < Math.min(max, pool.length); j++) idxs.push(pool[j].i);
    return idxs;
  }

  function finish(opts, idxs, confidence, reason) {
    idxs.sort(function (a, b) { return a - b; });
    var letters = '';
    for (var i = 0; i < idxs.length; i++) letters += isoLetter(idxs[i]);
    if (!letters) return null;
    return { answer: letters, from: 'heuristic', confidence: confidence, score: confidence, reason: reason };
  }

  function solve(q) {
    var opts = (q && q.options) || [];
    if (!opts.length) return null;
    var stem = clean((q && q.title) || '');
    var type = (q && q.type) || '';

    /* 规则 0：判断题 —— 答案空间只有两个，套路最固定，先单独处理 */
    if (type === 'judgement' || (opts.length === 2 && isJudgePair(opts))) {
      var rj = solveJudgement(stem, opts);
      if (rj) return rj;
    }

    var stemSet = tokenSet(stem);

    /* 规则 1：收尾式正确项（「以上都对」） */
    for (var i = 0; i < opts.length; i++) {
      var t0 = clean(opts[i]);
      for (var w = 0; w < ALL_TRUE.length; w++) {
        if (t0.indexOf(ALL_TRUE[w]) >= 0) {
          return finish(opts, [i], 0.9, '命中收尾正确项「' + t0.slice(0, 10) + '」');
        }
      }
    }

    /* 规则 1.5：题干含绝对化词、选项里恰好只有一个「留余地」的表述 → 高置信选它。
     * 为什么必须排在打分之前：提问用语（「下列说法正确的是」）本身就含「正确」二字，
     * 会把内容为「正确」的选项刷出极高的重合分，反过来盖住真正的信号。 */
    if (has(ABSOLUTE, stem)) {
      var weakIdx = [];
      for (var wi2 = 0; wi2 < opts.length; wi2++) {
        if (has(HEDGE, clean(opts[wi2]))) weakIdx.push(wi2);
      }
      if (weakIdx.length === 1) {
        return finish(opts, weakIdx, 0.6, '题干含绝对化词，唯一留余地的选项更可能是答案');
      }
    }

    /* 规则 2：包含关系排雷 —— 短项汉字 ≥80% 被长项覆盖、且长项明显更长 → 判片面。
     * 门槛刻意设严：判据一松就会误杀正确答案，误杀比漏排贵得多。 */
    var hanOf = function (s) {
      var cs = contentChars(s), out = [];
      for (var k = 0; k < cs.length; k++) if (/[\u4e00-\u9fa5]/.test(cs[k])) out.push(cs[k]);
      return out;
    };
    var contained = {};
    for (var a = 0; a < opts.length; a++) {
      for (var b = 0; b < opts.length; b++) {
        if (a === b) continue;
        var ha = hanOf(opts[a]), hb = hanOf(opts[b]);
        if (!ha.length || !hb.length) continue;
        if (hb.length < ha.length + 3) continue;
        var covered = 0;
        for (var x = 0; x < ha.length; x++) if (hb.join('').indexOf(ha[x]) >= 0) covered++;
        if (covered / ha.length >= 0.8) { contained[a] = 1; break; }
      }
    }

    /* 规则 3：逐项打分 —— 主信号是与题干的词汇重合 */
    var avg = 0;
    for (var m = 0; m < opts.length; m++) avg += contentChars(opts[m]).length;
    avg = avg / opts.length;

    var raw = [];
    for (var n = 0; n < opts.length; n++) {
      var tx = clean(opts[n]);
      var score = overlapRatio(stemSet, tx) * 10;
      if (has(ABSOLUTE, tx)) score -= 4;
      if (has(HEDGE, tx)) score += 1.5;
      if (contained[n]) score -= 6;
      var len = contentChars(tx).length;
      var dev = Math.abs(len - avg) / (avg || 1);
      if (dev > 1.2) score -= 3;
      else if (dev < 0.35) score += 0.5;
      raw.push({ i: n, score: score, t: tx });
    }

    var neg = isNegatedStem(stem);
    var ranked = raw.slice().sort(function (p, q2) { return neg ? p.score - q2.score : q2.score - p.score; });
    var top = ranked[0], second = ranked[1];
    if (!top) return null;

    var isMultiple = type === 'multiple' ||
      (opts.length >= 4 && /哪些|哪些选项|属于|包括|包含/.test(stem) && !neg);
    if (isMultiple) {
      var picks = pickMultiple(ranked, neg);
      if (picks.length) return finish(opts, picks, 0.55, '多选题 heuristic 取前 ' + picks.length + ' 项');
    }

    var stemStrong = setSize(stemSet) >= 4;
    /* 题干没有实质内容（PPT 截图题这类）时，词汇重合不是信号：
     * 套路规则没命中就认输，别拿第一个选项当答案。 */
    if (!stemStrong) return null;

    var gap = second ? Math.abs(top.score - second.score) : 99;
    if (top.score < 3.5) return null;
    if (gap < 1.2) return null;

    var conf = gap >= 4 ? 0.6 : 0.45;
    return finish(opts, [top.i], conf, neg ? '否定式题干：取与题干重合最低项' : '取与题干重合最高项');
  }

  window.__reiHeuristic = {
    solve: solve,
    _grams: grams,
    _tokenSet: tokenSet,
    _overlapRatio: overlapRatio,
    _isNegatedStem: isNegatedStem,
    _isJudgePair: isJudgePair,
    _solveJudgement: solveJudgement
  };

  /* 兼容上面简化版的旧签名 __reiHeuristicSolve(question, options)：
   * options 既可能是字符串数组，也可能是 [{text, key}]。 */
  window.__reiHeuristicSolve = function (question, options) {
    if (question && typeof question === 'object' && !Array.isArray(question)) {
      var r = solve(question);
      return r ? r.answer : null;
    }
    var list = options || [];
    var texts = [];
    for (var i = 0; i < list.length; i++) {
      texts.push(typeof list[i] === 'string' ? list[i] : (list[i] && list[i].text) || '');
    }
    var res = solve({ title: String(question || ''), options: texts, type: '' });
    return res ? res.answer : null;
  };
})();

/* ================= ReTri 增强模块：自检熔断（源自 16-selfguard.js） =================
 * 原则：不硬碰检测，发现即停手 + 前台说清楚。
 * 只做监听与提示，不拦截 OCS 的调用；OCS 那边由脚本自己决定要不要继续点。
 */
(function () {
  'use strict';
  /* 守卫名必须和上面那版「平台异常自检」区分开：
   * 两者都用 __reiSelfGuard 的话，先执行的那个会把后执行的直接挡掉。 */
  if (window.__reiSelfGuardV2) return;
  window.__reiSelfGuardV2 = true;

  var DETECT_PAT = /检测到异常脚本|请关闭插件|异常脚本|检测到脚本|checkoutNotTrustScript/;
  var FULL_SCAN_MS = 8000;
  var blocked = false;
  var blockedAt = 0;
  var lastAlertAt = 0;
  var riskKnown = false;
  var riskChecked = false;
  var counts = {};

  function alertOnce(msg, gapMs) {
    var now = Date.now();
    if (now - lastAlertAt < (gapMs == null ? 15000 : gapMs)) return;
    lastAlertAt = now;
    if (window.__reiToast) window.__reiToast(msg);
    try { console.warn('[ReTri 自检] ' + msg); } catch (e) {}
  }

  function trip(source) {
    if (blocked) return;
    blocked = true;
    blockedAt = Date.now();
    alertOnce('检测到平台反脚本校验，已停止自动操作。剩下的请手动完成。', 0);
    try { console.warn('[ReTri 自检] 熔断：' + source); } catch (e) {}
  }

  function textLooksDetected(t) {
    return !!t && t.length < 4000 && DETECT_PAT.test(t);
  }

  function scanRoot(root) {
    if (blocked || !root) return;
    try {
      var txt = root.innerText || root.textContent || '';
      if (textLooksDetected(txt)) trip('页面文本命中检测文案');
    } catch (e) { /* ignore */ }
  }

  /* 探测页面是否带反脚本特征：只做一次，结果缓存，仅用于提示 */
  function probePage() {
    if (riskChecked) return riskKnown;
    riskChecked = true;
    try {
      var scripts = document.querySelectorAll('script:not([src])');
      for (var i = 0; i < scripts.length; i++) {
        var t = scripts[i].textContent;
        if (t && (t.indexOf('notTrustScript') !== -1 || t.indexOf('checkoutNotTrustScript') !== -1)) {
          riskKnown = true;
          break;
        }
      }
    } catch (e) { /* ignore */ }
    if (riskKnown) alertOnce('当前页面带反脚本校验，合成点击可能被判定。脚本会尽量走无点击路径。', 0);
    return riskKnown;
  }

  /* document-start 注入时 documentElement 可能还没出来，
   * observe(null) 会抛错被吞掉 —— 那样观察者永远挂不上，必须重试。 */
  function startWatch() {
    if (blocked) return;
    var root = document.documentElement;
    if (!root) { setTimeout(startWatch, 200); return; }
    try {
      var ob = new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
          var added = records[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var n = added[j];
            if (n && n.nodeType === 1) {
              scanRoot(n);
              if (blocked) return;
            }
          }
        }
      });
      ob.observe(root, { childList: true, subtree: true });
    } catch (e) {
      setTimeout(startWatch, 500);
    }
  }
  startWatch();

  setInterval(function () { scanRoot(document.body || document.documentElement); }, FULL_SCAN_MS);
  setTimeout(function () { scanRoot(document.body || document.documentElement); }, 1200);
  setTimeout(probePage, 2500);

  window.__reiSelfGuardApi = {
    isBlocked: function () { return blocked; },
    blockedAt: function () { return blockedAt; },
    riskKnown: function () { return riskKnown; },
    trip: trip,
    note: function (action) {
      counts[action] = (counts[action] || 0) + 1;
      if (counts[action] === 3) {
        alertOnce('已连续 3 次「' + action + '」。若页面出现异常脚本提示，请立即停止脚本并手动操作。', 0);
      }
    },
    probePage: probePage,
    reset: function () { blocked = false; blockedAt = 0; counts = {}; },
    snapshot: function () { return { blocked: blocked, riskKnown: riskKnown, counts: counts }; }
  };
})();

/* ================= ReTri 增强模块：停止条件（源自 05-scheduler.js 的轻量版） =================
 * 「看满 N 分钟自动暂停」——只 pause + 提示，不替用户关页面、不跳课。
 * 刻意不做「完成 N 节自动停」：节数只有 OCS 内部状态机知道，外部硬猜会数错。
 */
(function () {
  'use strict';
  if (window.__reiStopRule) return;
  window.__reiStopRule = true;

  var KEY = 'rei_stop_rule_v1';
  var rule = { mode: 'none', minutes: 0 };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.mode) rule.mode = saved.mode;
      if (typeof saved.minutes === 'number') rule.minutes = saved.minutes;
    }
  } catch (e) { /* ignore */ }

  var startedAt = Date.now();
  var fired = false;

  window.__reiStopRuleApi = {
    get: function () { return { mode: rule.mode, minutes: rule.minutes }; },
    set: function (next) {
      if (!next) return window.__reiStopRuleApi.get();
      if (typeof next.mode === 'string') rule.mode = next.mode;
      if (typeof next.minutes === 'number') rule.minutes = next.minutes;
      try { localStorage.setItem(KEY, JSON.stringify(rule)); } catch (e) {}
      startedAt = Date.now();
      fired = false;
      return window.__reiStopRuleApi.get();
    },
    elapsedMinutes: function () { return Math.floor((Date.now() - startedAt) / 60000); }
  };

  setInterval(function () {
    if (fired || rule.mode !== 'minutes') return;
    var limit = Math.max(1, Number(rule.minutes) || 0);
    if (!limit) return;
    if ((Date.now() - startedAt) / 60000 < limit) return;
    fired = true;
    var v = document.querySelector('video');
    if (v && !v.paused) { try { v.pause(); } catch (e) { /* ignore */ } }
    if (window.__reiToast) {
      window.__reiToast('已看满 ' + limit + ' 分钟，自动暂停。要接着看请把停止条件改掉。');
    }
  }, 20000);
})();

/* ================= ReTri 增强模块：课程中心只读扫描（源自 06b-course-hub.js） =================
 * 只读：统计剩余课程、给出下一门建议。**不自动跳转**——
 * 原项目自己也写着「自动选课绝不能打开页面就悄悄发生」，离开页面必须用户点头。
 */
(function () {
  'use strict';
  if (window.__reiCourseHub) return;
  window.__reiCourseHub = true;

  var CARD_SEL = '.course-card, .course-item, [class*="courseCard"], [class*="course-item"], [class*="courseItem"]';

  function isHubPage() {
    if (!/studyspace|course|myCourse|learning|myCourseList/i.test(location.href)) return false;
    return document.querySelectorAll(CARD_SEL).length > 0;
  }

  function scan() {
    var cards = document.querySelectorAll(CARD_SEL);
    var out = [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var text = (c.innerText || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      out.push({
        name: text.slice(0, 60),
        done: /已学完|已完成|100%|已通过/.test(text),
        el: c
      });
    }
    return out;
  }

  window.__reiCourseHubApi = {
    isHubPage: isHubPage,
    scan: function () {
      return scan().map(function (c) { return { name: c.name, done: c.done }; });
    },
    summary: function () {
      var list = scan();
      var done = 0;
      for (var i = 0; i < list.length; i++) if (list[i].done) done++;
      return {
        total: list.length,
        done: done,
        remaining: list.length - done,
        list: list.map(function (c) { return { name: c.name, done: c.done }; })
      };
    },
    /* 手动触发才有动作：进第一门未完成课程。绝不自动调用。 */
    enterNext: function () {
      var list = scan();
      for (var i = 0; i < list.length; i++) {
        if (!list[i].done) {
          try { list[i].el.click(); } catch (e) { return null; }
          return list[i].name;
        }
      }
      return null;
    }
  };
})();
`;

module.exports = { ENHANCE_MODULES: ENHANCE_MODULES + ENHANCE_MODULES_V2 };
