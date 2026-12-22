// ==UserScript==
// @name         Rui · 瑞的网课助手（学习通）
// @namespace    https://github.com/huanweide/chaoxing-answer-helper
// @version      1.4.0
// @description  粘贴答案串或接入 OpenAI 兼容 API，按人类节奏自动填涂超星考试选项。单选题完美支持，界面运行在隔离影子树中。
// @author       huanweide
// @match        *://mooc1.chaoxing.com/exam-ans/*
// @match        *://mooc1.chaoxing.com/exam/*
// @match        *://mooc1.chaoxing.com/mooc2/exam/*
// @match        *://mooc1-1.chaoxing.com/exam-ans/*
// @match        *://mooc1-2.chaoxing.com/exam-ans/*
// @match        *://mooc2-ans.chaoxing.com/*
// @match        *://mooc1.chaoxing.com/mycourse/*
// @match        *://mooc1-1.chaoxing.com/mycourse/*
// @match        *://mooc1-2.chaoxing.com/mycourse/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-idle
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  /* ============================ 常量 ============================ */

  const CFG = {
    baseDelay: 5000,
    jitter: 0.35,
    pauseChance: 0.06,
    pauseMin: 8000,
    pauseMax: 28000,
    scrollWait: [300, 800],
    batchSize: 10,
    batchGap: 2500,
    keyAnswers: 'cxh_answers',
    keyAi: 'cxh_ai_cfg',
    keyPos: 'cxh_panel_pos',
  };

  const SEL_QUESTION = ['.stem_answer', '.questionLi', '.TiMu', '.question-item'];
  const SEL_OPTION = ['.answerBg', '.answerBgItem', 'li.ans-item', '.option-item', '.Zy_ulTop li'];
  const SEL_OPTION_TEXT = ['.fl.answer_p', '.answer_p', '.qtContent', '.Zy_TItle'];
  const SEL_STEM_TEXT = ['.Zy_TItle', '.subject_describe', '.qtContent', '.stem_tit'];
  const SEL_CHECKED = ['check_answer', 'current', 'checked', 'active', 'ans-bg'];

  const DEFAULT_AI = {
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    key: '',
    dryRun: true,
  };

  /* ============================ 工具 ============================ */

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  function qsa(list, root = document) {
    for (const s of list) {
      const els = [...root.querySelectorAll(s)];
      if (els.length) return els;
    }
    return [];
  }

  function getText(el) {
    return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function isChecked(el) {
    const has = (node) => {
      const c = (node.className || '').toString();
      return SEL_CHECKED.some((k) => c.includes(k));
    };
    if (has(el)) return true;
    const inner = el.querySelector('[class]');
    if (inner && has(inner)) return true;
    const input = el.querySelector('input[type=radio],input[type=checkbox]');
    return !!(input && input.checked);
  }

  function saveVal(k, v) {
    try {
      if (typeof GM_setValue === 'function') GM_setValue(k, v);
    } catch (e) {
      /* ignore */
    }
  }

  function loadVal(k, d) {
    try {
      if (typeof GM_getValue === 'function') return GM_getValue(k, d);
    } catch (e) {
      /* ignore */
    }
    return d;
  }

  /* ============================ 答案解析 ============================ */

  function parseAnswers(raw) {
    const text = String(raw || '').trim();
    if (!text) return [];

    const numbered = [...text.matchAll(/(\d+)\s*[.、:：)）]?\s*([A-Ha-h]+)/g)];
    if (numbered.length >= 3) {
      const out = [];
      for (const m of numbered) {
        const idx = Number(m[1]) - 1;
        if (idx >= 0 && idx < 1000) out[idx] = m[2].toUpperCase();
      }
      return out;
    }

    const parts = text.split(/[\s,，;；|/、]+/).filter(Boolean);
    if (parts.length >= 2) {
      return parts.map((s) => s.replace(/[^A-Ha-h]/g, '').toUpperCase()).filter(Boolean);
    }

    return text.replace(/[^A-Ha-h]/g, '').toUpperCase().split('');
  }

  /* ============================ 读题 ============================ */

  function collectQuestions() {
    const qs = qsa(SEL_QUESTION);
    return qs.map((q) => {
      const optEls = qsa(SEL_OPTION, q);
      const options = optEls.map((o) => {
        const t = qsa(SEL_OPTION_TEXT, o);
        return t.length ? getText(t[0]) : getText(o);
      });
      let stem = '';
      const st = qsa(SEL_STEM_TEXT, q);
      if (st.length) {
        stem = getText(st[0]);
      } else {
        // 兜底：容器全文去掉所有选项文本
        let full = getText(q);
        for (const o of options) {
          if (o) full = full.replace(o, '');
        }
        stem = full.replace(/\s+/g, ' ').trim();
      }
      return { stem, options };
    });
  }

  /* ============================ AI 请求 ============================ */

  function httpPost(url, headers, body) {
    return new Promise((resolve, reject) => {
      const done = (res) => {
        try {
          resolve(JSON.parse(res.responseText));
        } catch (e) {
          reject(new Error('返回不是 JSON'));
        }
      };

      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'POST',
          url,
          headers,
          data: body,
          timeout: 60000,
          onload: done,
          onerror: () => reject(new Error('网络请求失败')),
          ontimeout: () => reject(new Error('请求超时')),
        });
      } else {
        fetch(url, { method: 'POST', headers, body })
          .then((r) => r.json())
          .then(resolve)
          .catch((e) => reject(new Error('网络请求失败：' + e.message)));
      }
    });
  }

  function buildPrompt(batch) {
    const lines = batch.map((q, i) => {
      const opts = q.options.map((o, j) => `${String.fromCharCode(65 + j)}. ${o}`).join('\n');
      return `【${i + 1}】${q.stem}\n${opts}`;
    });
    return lines.join('\n\n');
  }

  const SYS_PROMPT = [
    '你是答题助手。根据题目选出正确答案。',
    '只输出 JSON，不要任何解释、不要 markdown 代码块。',
    '格式：{"answers":["C","AB","A"]}',
    '规则：',
    '1. answers 的顺序与题目顺序严格一致，数量相同；',
    '2. 单选输出一个字母；多选输出大写字母串（如 ABD）；',
    '3. 判断题用 A 表示正确、B 表示错误；',
    '4. 不确定的题目给出你认为最可能的答案，不要留空。',
  ].join('\n');

  function extractJson(text) {
    let s = String(text || '').trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
    return JSON.parse(s);
  }

  async function askBatch(batch, cfg) {
    const body = JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: SYS_PROMPT },
        { role: 'user', content: buildPrompt(batch) },
      ],
      temperature: 0,
      stream: false,
    });

    const res = await httpPost(
      cfg.baseUrl,
      {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + cfg.key,
      },
      body
    );

    if (!res || !res.choices || !res.choices[0]) {
      const msg = res && res.error && res.error.message ? res.error.message : '响应结构异常';
      throw new Error(msg);
    }

    const content = res.choices[0].message.content;
    const obj = extractJson(content);
    const arr = Array.isArray(obj.answers) ? obj.answers : [];

    return arr.map((x) =>
      String(x || '')
        .toUpperCase()
        .replace(/[^A-H]/g, '')
    );
  }

  /* ============================ 事件模拟 ============================ */

  async function humanClick(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) {
      try {
        el.click();
      } catch (e) {
        /* ignore */
      }
      return;
    }

    const x = r.left + r.width * rand(0.25, 0.75);
    const y = r.top + r.height * rand(0.3, 0.7);
    const opt = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      button: 0,
    };

    el.dispatchEvent(new MouseEvent('mouseover', opt));
    el.dispatchEvent(new MouseEvent('mousemove', opt));
    await sleep(rand(40, 160));
    el.dispatchEvent(new MouseEvent('mousedown', Object.assign({}, opt, { buttons: 1 })));
    await sleep(rand(50, 130));
    el.dispatchEvent(new MouseEvent('mouseup', opt));
    el.dispatchEvent(new MouseEvent('click', opt));

    if (!isChecked(el)) {
      try {
        el.click();
      } catch (e) {
        /* ignore */
      }
    }
  }

  function humanDelay() {
    const u1 = Math.random() || 1e-9;
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    let d = CFG.baseDelay * Math.exp(CFG.jitter * z);
    d = Math.min(Math.max(d, 1500), 45000);
    if (Math.random() < CFG.pauseChance) d += rand(CFG.pauseMin, CFG.pauseMax);
    return d;
  }

  /* ============================ 状态 ============================ */

  const state = {
    running: false,
    paused: false,
    stopped: false,
    total: 0,
    done: 0,
    answers: [],
    mode: 'local',
  };

  // 界面整体挂在 closed shadow root 里，外部拿不到 shadowRoot，
  // 样式也关在影子树内，页面 head 不会多出 <style> 节点。
  let UI = null;
  const $ = (sel) => (UI ? UI.shadow.querySelector(sel) : null);

  /* ============================ 填涂 ============================ */

  function setProgress(done, total, label) {
    const bar = $('#cxh-bar');
    const txt = $('#cxh-ptext');
    if (bar) bar.style.width = `${total ? (done / total) * 100 : 0}%`;
    if (txt) txt.textContent = `${label || ''}${done} / ${total}`;
  }

  async function fillAll() {
    const questions = qsa(SEL_QUESTION);
    if (!questions.length) {
      alert('未识别到题目容器，请确认当前在答题页。');
      return;
    }

    state.total = questions.length;
    state.done = 0;
    state.running = true;
    state.stopped = false;
    state.paused = false;
    setProgress(0, state.total, '');

    for (let i = 0; i < questions.length; i++) {
      if (state.stopped) break;
      while (state.paused && !state.stopped) await sleep(300);
      if (state.stopped) break;

      const ans = state.answers[i];
      if (!ans) continue;

      const q = questions[i];
      const opts = qsa(SEL_OPTION, q);

      try {
        q.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (e) {
        q.scrollIntoView();
      }
      await sleep(rand(CFG.scrollWait[0], CFG.scrollWait[1]));

      for (const ch of ans) {
        const idx = ch.charCodeAt(0) - 65;
        const el = opts[idx];
        if (!el) continue;
        if (!isChecked(el)) {
          await humanClick(el);
          await sleep(rand(150, 320));
        }
      }

      state.done += 1;
      setProgress(state.done, state.total, '');
      await sleep(humanDelay());
    }

    state.running = false;
    state.paused = false;
    syncStartButton();
  }

  /* ============================ 面板 ============================ */

  function syncStartButton() {
    const btn = $('#cxh-start');
    if (!btn) return;
    if (state.running) {
      btn.textContent = state.paused ? '继续' : '暂停';
      btn.dataset.mode = state.paused ? 'resume' : 'pause';
    } else {
      btn.textContent = state.mode === 'ai' ? 'AI 读取并填涂' : '开始填涂';
      btn.dataset.mode = 'start';
    }
  }

  function readAiCfg() {
    return {
      baseUrl: $('#cxh-ai-url').value.trim() || DEFAULT_AI.baseUrl,
      model: $('#cxh-ai-model').value.trim() || DEFAULT_AI.model,
      key: $('#cxh-ai-key').value.trim(),
      dryRun: $('#cxh-ai-dry').checked,
    };
  }

  function saveAiCfg(cfg) {
    saveVal(CFG.keyAi, cfg);
  }

  async function startAi() {
    const cfg = readAiCfg();
    if (!cfg.key) {
      alert('请先填写 API Key');
      return;
    }
    saveAiCfg(cfg);

    const questions = collectQuestions();
    if (!questions.length) {
      alert('未识别到题目，请确认当前在答题页。');
      return;
    }

    state.answers = new Array(questions.length).fill('');
    state.stopped = false;
    state.paused = false;
    state.running = true;
    setProgress(0, questions.length, 'AI 作答中 ');

    for (let s = 0; s < questions.length; s += CFG.batchSize) {
      if (state.stopped) break;
      const batch = questions.slice(s, s + CFG.batchSize);
      try {
        const got = await askBatch(batch, cfg);
        for (let i = 0; i < batch.length; i++) {
          if (got[i]) state.answers[s + i] = got[i];
        }
      } catch (e) {
        console.warn('[答题助手] 批次失败：', e.message);
      }
      setProgress(Math.min(s + batch.length, questions.length), questions.length, 'AI 作答中 ');
      await sleep(CFG.batchGap);
    }

    state.running = false;

    const filled = state.answers.filter(Boolean).length;
    if (cfg.dryRun) {
      state.done = 0;
      state.running = false;
      state.stopped = false;
      state.paused = false;
      syncStartButton();
      alert(
        `AI 已返回 ${filled} / ${questions.length} 题答案（预览模式，未填涂）。\n\n` +
          state.answers.map((a, i) => `${i + 1}.${a || '—'}`).join('  ')
      );
      return;
    }

    await fillAll();
  }

  function buildPanel() {
    if (UI) return;

    const aiCfg = Object.assign({}, DEFAULT_AI, loadVal(CFG.keyAi, {}) || {});
    const savedAnswers = loadVal(CFG.keyAnswers, '') || '';
    const pos = loadVal(CFG.keyPos, null);

    // host 是影子树唯一的外部痕迹：随机 id、无 class、定位样式全内联
    const host = document.createElement('div');
    host.id = 'x' + Math.random().toString(36).slice(2, 8);
    host.style.cssText =
      'position:fixed;top:80px;right:20px;width:272px;z-index:999999;' +
      'border-radius:10px;overflow:hidden;background:#fff;' +
      'border:1px solid #e6e8eb;box-shadow:0 8px 28px rgba(0,0,0,.16);';

    // closed：外部 el.shadowRoot 恒为 null，页面脚本无法遍历内部结构
    const shadow = host.attachShadow({ mode: 'closed' });

    // 样式关在影子树内，页面 head 不会多出 <style> 节点
    const style = document.createElement('style');
    style.textContent = CSS;
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.className = 'wrap';
    panel.innerHTML = `
      <div class="cxh-head" id="cxh-head">
        <span class="cxh-title">Rui · 瑞的网课助手</span>
        <span class="cxh-fold" id="cxh-fold">─</span>
      </div>
      <div class="cxh-body" id="cxh-body">
        <div class="cxh-tabs">
          <button data-tab="local" class="on">本地答案</button>
          <button data-tab="ai">AI 答题</button>
          <button data-tab="watch">看课</button>
        </div>

        <div class="cxh-pane" data-pane="local">
          <div class="cxh-sec">答案串</div>
          <textarea id="cxh-input" placeholder="C,B,B,D,A&#10;或 1.C 2.B 3.AB&#10;或 CBBBD（全单选）"></textarea>
        </div>

        <div class="cxh-pane" data-pane="ai" hidden>
          <div class="cxh-sec">接口</div>
          <input id="cxh-ai-url" placeholder="API 地址" value="${aiCfg.baseUrl}">
          <input id="cxh-ai-key" type="password" placeholder="API Key（只存本机）" value="${aiCfg.key}">
          <input id="cxh-ai-model" placeholder="模型名" value="${aiCfg.model}">
          <div class="cxh-sec">行为</div>
          <div class="cxh-row">
            <label>只预览答案，不填涂</label>
            <label class="cxh-sw"><input id="cxh-ai-dry" type="checkbox" ${aiCfg.dryRun ? 'checked' : ''}><i></i></label>
          </div>
        </div>

        <div class="cxh-pane" data-pane="watch" hidden>
          <div class="cxh-sec">播放</div>
          <div class="cxh-row">
            <label>倍速</label>
            <select id="cxh-rate">
              <option value="1">1×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
              <option value="2">2×</option>
            </select>
            <label class="cxh-sw"><input id="cxh-watch-mute" type="checkbox" checked><i></i></label>
            <span class="cxh-swl">静音</span>
          </div>
          <div class="cxh-sec">操作</div>
          <div class="cxh-row">
            <button id="cxh-watch-start">开始看课</button>
            <button id="cxh-watch-stop" class="cxh-ghost">停止</button>
          </div>
          <div class="cxh-tip" id="cxh-watch-status">未开始</div>
        </div>

        <div class="cxh-row" id="cxh-delay-row">
          <label>间隔(秒)</label>
          <input id="cxh-delay" type="number" min="1" max="120" step="0.5" value="${CFG.baseDelay / 1000}">
        </div>

        <div class="cxh-row" id="cxh-action-row">
          <button id="cxh-start" data-mode="start">开始填涂</button>
          <button id="cxh-stop" class="cxh-ghost">停止</button>
        </div>

        <div class="cxh-progress">
          <div class="cxh-bar"><i id="cxh-bar"></i></div>
          <span id="cxh-ptext">0 / 0</span>
        </div>
        <div class="cxh-tip">只填不交卷。Key 仅保存在本机脚本存储。<br>
          <a href="https://github.com/huanweide/rui-course-assistant" target="_blank" rel="noopener">GitHub</a>
          ·
          <a href="https://github.com/huanweide/rui-course-assistant#使用须知" target="_blank" rel="noopener">使用须知</a>
        </div>
      </div>
    `;

    shadow.appendChild(panel);
    document.documentElement.appendChild(host); // 挂 documentElement，避开 body 的 childList 观察
    UI = { host, shadow, panel };

    if (pos) {
      host.style.left = pos.x + 'px';
      host.style.top = pos.y + 'px';
      host.style.right = 'auto';
    }

    $('#cxh-input').value = savedAnswers;

    // tab 切换
    shadow.querySelectorAll('.cxh-tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        shadow.querySelectorAll('.cxh-tabs button').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        const tab = btn.dataset.tab;
        state.mode = tab;
        shadow.querySelectorAll('.cxh-pane').forEach((p) => {
          p.hidden = p.dataset.pane !== tab;
        });
        // 看课页签下隐藏答题专用控件，避免误操作
        const isWatch = tab === 'watch';
        const dRow = $('#cxh-delay-row');
        const aRow = $('#cxh-action-row');
        if (dRow) dRow.hidden = isWatch;
        if (aRow) aRow.hidden = isWatch;
        syncStartButton();
      });
    });

    // 主按钮
    $('#cxh-start').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const mode = btn.dataset.mode;

      if (mode === 'pause') {
        state.paused = true;
        syncStartButton();
        return;
      }
      if (mode === 'resume') {
        state.paused = false;
        syncStartButton();
        return;
      }

      const sec = parseFloat($('#cxh-delay').value) || 5;
      CFG.baseDelay = Math.min(Math.max(sec, 1), 120) * 1000;

      if (state.mode === 'ai') {
        await startAi();
        return;
      }

      const raw = $('#cxh-input').value;
      state.answers = parseAnswers(raw);
      if (!state.answers.length) {
        alert('答案为空或格式无法识别。');
        return;
      }
      saveVal(CFG.keyAnswers, raw);
      await fillAll();
    });

    // 停止
    $('#cxh-stop').addEventListener('click', () => {
      state.stopped = true;
      state.paused = false;
      state.running = false;
      syncStartButton();
    });

    // 看课
    $('#cxh-watch-start').addEventListener('click', startWatch);
    $('#cxh-watch-stop').addEventListener('click', stopWatch);

    // 折叠
    $('#cxh-fold').addEventListener('click', () => {
      const body = $('#cxh-body');
      const folded = body.style.display === 'none';
      body.style.display = folded ? '' : 'none';
      $('#cxh-fold').textContent = folded ? '─' : '＋';
    });

    // 拖动：监听只在按住标题栏期间存在，平时 document 上零监听
    const head = $('#cxh-head');
    head.addEventListener('mousedown', (e) => {
      const r = host.getBoundingClientRect();
      const off = { x: e.clientX - r.left, y: e.clientY - r.top };
      host.style.right = 'auto';

      const onMove = (ev) => {
        const x = Math.max(0, Math.min(window.innerWidth - host.offsetWidth, ev.clientX - off.x));
        const y = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - off.y));
        host.style.left = x + 'px';
        host.style.top = y + 'px';
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove, true);
        document.removeEventListener('mouseup', onUp, true);
        const rect = host.getBoundingClientRect();
        saveVal(CFG.keyPos, { x: Math.round(rect.left), y: Math.round(rect.top) });
      };
      document.addEventListener('mousemove', onMove, true);
      document.addEventListener('mouseup', onUp, true);
      e.preventDefault();
    });
  }

  /* ============================ 看课 ============================ */

  // 超星视频在 iframe 内，进度上报由播放器自己完成。
  // 本模块只做三件事：播放、静音/倍速、播完后切下一节。
  // 切节优先调平台自带的 PCount.next（页面原生函数，零 DOM 点击）。
  const watch = { running: false, timer: null, endedHandled: false };

  /** 递归收集同源 document */
  function allDocs(root, depth) {
    const out = [root];
    if (depth <= 0) return out;
    let frames = [];
    try { frames = Array.from(root.querySelectorAll('iframe')); } catch (e) { return out; }
    for (const f of frames) {
      try {
        const d = f.contentDocument;
        if (d) out.push(...allDocs(d, depth - 1));
      } catch (e) { /* 跨域跳过 */ }
    }
    return out;
  }

  /**
   * 找当前可播放的媒体元素。
   *
   * 超星任务点不只有 <video>：纯音频课程是 <audio id="audio">，
   * 部分版本是 <div id="video"> 容器包着真正的 <video>。
   * OCS（ocsjs/ocsjs 5.0 cx.ts）的任务点选择器就是 `#video,#audio`，
   * 这里按同样口径先认 id，再落回标签，最后向容器内下钻。
   */
  function findVideo() {
    for (const d of allDocs(document, 3)) {
      let candidates = [];
      try { candidates = Array.from(d.querySelectorAll('#video, #audio, video, audio')); } catch (e) { continue; }
      for (const m of candidates) {
        if (!m) continue;
        if (m.tagName === 'VIDEO' || m.tagName === 'AUDIO') {
          if (Number.isFinite(m.duration) && m.duration > 0) return m;
          continue;
        }
        // id 命中的是容器：向内部找真正的媒体元素
        let inner = null;
        try { inner = m.querySelector('video, audio'); } catch (e) { /* 忽略 */ }
        if (inner && Number.isFinite(inner.duration) && inner.duration > 0) return inner;
      }
    }
    return null;
  }

  function setWatchStatus(msg) {
    const el = $('#cxh-watch-status');
    if (el) el.textContent = msg;
  }

  /** 挂 pause 事件（比 2 秒轮询更及时），只挂一次 */
  function bindPause(v) {
    if (!v || v.__ruiWatchBound) return;
    v.__ruiWatchBound = true;
    v.addEventListener('pause', () => {
      if (!watch.running || v.ended) return;
      setTimeout(() => {
        if (watch.running && v.paused && !v.ended) v.play().catch(() => {});
      }, 1200);
    });
  }

  function ensurePlaying() {
    const v = findVideo();
    if (!v) { setWatchStatus('未找到视频，请确认已进入视频学习页'); return; }
    bindPause(v);
    const rate = parseFloat($('#cxh-rate').value) || 1;
    const mute = $('#cxh-watch-mute').checked;

    try {
      if (mute) { v.muted = true; v.volume = 0; }
      if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate;
      if (v.paused && !v.ended) v.play().catch(() => {});
    } catch (e) { /* 忽略 */ }

    const pct = v.duration ? Math.round((v.currentTime / v.duration) * 100) : 0;
    setWatchStatus(`播放中 ${pct}% · ${rate}×${mute ? ' · 静音' : ''}`);
  }

  function startWatch() {
    if (watch.running) return;
    watch.running = true;
    watch.endedHandled = false;
    setWatchStatus('已启动，正在寻找视频…');
    watch.timer = setInterval(() => {
      if (!watch.running) return;
      const v = findVideo();
      if (!v) { setWatchStatus('未找到视频，请确认已进入视频学习页'); return; }
      if (v.ended || (v.duration && v.currentTime / v.duration >= 0.995)) {
        if (!watch.endedHandled) {
          watch.endedHandled = true;
          setWatchStatus('本节完成，尝试切换下一节…');
          nextChapter();
        }
        return;
      }
      ensurePlaying();
    }, 2000);
  }

  function stopWatch() {
    watch.running = false;
    if (watch.timer) { clearInterval(watch.timer); watch.timer = null; }
    setWatchStatus('已停止');
  }

  /** 切下一节：优先用平台自带的 PCount.next，零 DOM 点击 */
  function nextChapter() {
    try {
      const top = window.top;
      const doc = top.document;
      const ch = doc.querySelector('#curChapterId');
      const co = doc.querySelector('#curCourseId');
      const cl = doc.querySelector('#curClazzId');
      const count = doc.querySelectorAll('#prev_tab .prev_ul li');
      if (ch && co && cl && top.PCount && typeof top.PCount.next === 'function') {
        // OCS 同款：跳转前先把当前章节写回 top，平台据此结算上一节的任务点。
        // 不写的话部分版本会认为当前章未完成，下次还会落回同一节。
        try { top._preChapterId = ch.value; } catch (e) { /* 忽略 */ }
        top.PCount.next(String(count.length), ch.value, co.value, cl.value, '');
        setTimeout(() => { watch.endedHandled = false; }, 5000);
        return true;
      }
    } catch (e) { /* 忽略 */ }
    setWatchStatus('本节已完成。未找到自动切节入口，请手动点下一节');
    return false;
  }

  /* ============================ 样式 ============================ */

  const CSS = `
  /* 设计 token：与智慧树面板同一套品牌语言（暖橙渐变 + 深色头部 + 中性暖灰） */
  :host{display:block;font:13px/1.55 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
    color:#2C2C2A;user-select:none;
    --cxh-brand-a:#FFD56B;--cxh-brand-b:#FF8A3D;--cxh-brand-d:#FF5277;
    --cxh-ink:#2C2C2A;--cxh-muted:#888780;--cxh-line:#EDEBE4;--cxh-soft:#F7F6F2;--cxh-soft2:#F1EFE8}
  .wrap{background:#fff}

  /* 头部：深色底 + 底部 2px 品牌渐变线（学习 OCS 的标题栏分区，颜色用自有品牌） */
  .cxh-head{display:flex;justify-content:space-between;align-items:center;position:relative;
    padding:9px 12px;background:linear-gradient(135deg,#2C2C2A,#444441);
    border-bottom:0;cursor:move}
  .cxh-head::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;
    background:linear-gradient(90deg,var(--cxh-brand-a),var(--cxh-brand-b) 45%,var(--cxh-brand-d))}
  .cxh-title{font-weight:600;font-size:13px;letter-spacing:.4px;color:#fff}
  .cxh-fold{cursor:pointer;color:rgba(255,255,255,.72);padding:0 4px;font-size:12px}
  .cxh-fold:hover{color:#fff}
  .cxh-body{padding:10px 12px 12px;animation:cxh-pop .16s ease-out}
  @keyframes cxh-pop{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}

  /* 分段页签：胶囊容器 + 选中白底品牌字（与智慧树 tags 语义一致） */
  .cxh-tabs{display:flex;gap:4px;background:var(--cxh-soft2);border-radius:8px;padding:3px;margin-bottom:9px}
  .cxh-tabs button{flex:1;border:0;background:transparent;color:var(--cxh-muted);
    font-size:12px;padding:5px 0;border-radius:6px;cursor:pointer;font-weight:500;
    transition:color .12s,background .12s}
  .cxh-tabs button:hover{color:var(--cxh-brand-d)}
  .cxh-tabs button.on{background:#fff;color:var(--cxh-brand-d);font-weight:600;
    box-shadow:0 1px 3px rgba(0,0,0,.08)}

  /* 输入：边框聚焦换成品牌橙，不再用平台蓝 */
  input[type=text],input[type=password],input:not([type]){
    width:100%;box-sizing:border-box;padding:6px 8px;margin-bottom:6px;font-size:12px;
    border:1px solid #dfe2e6;border-radius:6px;outline:none;background:#fff;color:var(--cxh-ink)}
  input:focus{border-color:var(--cxh-brand-b);box-shadow:0 0 0 3px rgba(255,138,61,.16)}
  #cxh-input{width:100%;height:84px;resize:vertical;box-sizing:border-box;
    border:1px solid #dfe2e6;border-radius:6px;padding:7px 8px;font-size:12px;
    font-family:ui-monospace,Consolas,monospace;outline:none}
  #cxh-input:focus{border-color:var(--cxh-brand-b);box-shadow:0 0 0 3px rgba(255,138,61,.16)}
  .cxh-check{display:flex;align-items:center;gap:6px;font-size:12px;color:#5c636a;margin:2px 0 4px}
  .cxh-check input{width:auto;margin:0}
  .cxh-row{display:flex;align-items:center;gap:8px;margin-top:8px}
  .cxh-row > label{flex-shrink:0}

  /* 分组标题：居中 + 两侧虚线，把长表单切成可扫读的段（参考 OCS 的信息分区） */
  .cxh-sec{display:flex;align-items:center;gap:8px;margin:10px 0 7px;
    font-size:11px;font-weight:600;color:var(--cxh-muted);letter-spacing:.3px}
  .cxh-sec::before,.cxh-sec::after{content:"";flex:1;height:1px;
    background:repeating-linear-gradient(90deg,var(--cxh-line) 0 4px,transparent 4px 8px)}
  .cxh-pane > .cxh-sec:first-child{margin-top:0}

  /* 开关：胶囊轨道 + 白色滑块，选中为品牌渐变 */
  .cxh-sw{position:relative;display:inline-flex;flex:0 0 auto;margin-left:auto;
    width:34px;height:20px;cursor:pointer}
  .cxh-sw input{position:absolute;opacity:0;width:0;height:0;margin:0}
  .cxh-sw i{position:absolute;inset:0;border-radius:999px;background:#D3D1C7;
    transition:background .15s}
  .cxh-sw i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;
    border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);
    transition:transform .15s}
  .cxh-sw input:checked + i{background:linear-gradient(135deg,var(--cxh-brand-b),var(--cxh-brand-d))}
  .cxh-sw input:checked + i::after{transform:translateX(14px)}
  .cxh-sw input:focus-visible + i{box-shadow:0 0 0 3px rgba(255,138,61,.28)}
  .cxh-swl{font-size:12px;color:#5c636a;margin-left:-2px}
  .cxh-row label{color:#5c636a;font-size:12px;white-space:nowrap}
  #cxh-delay{width:70px;padding:5px 7px;border:1px solid #dfe2e6;border-radius:5px;outline:none;font-size:12px}
  #cxh-rate{padding:5px 7px;border:1px solid #dfe2e6;border-radius:5px;outline:none;font-size:12px;background:#fff;color:var(--cxh-ink)}

  /* 按钮：主操作走品牌渐变，次操作中性底；统一 30px 高、6px 圆角、可按压反馈 */
  .cxh-row button{flex:1;height:30px;border:0;border-radius:6px;cursor:pointer;
    background:linear-gradient(135deg,var(--cxh-brand-b),var(--cxh-brand-d));
    color:#fff;font-size:13px;font-weight:600;
    box-shadow:0 2px 8px rgba(255,82,119,.24);
    transition:filter .12s,box-shadow .12s,transform .12s}
  .cxh-row button:hover{filter:brightness(1.05);box-shadow:0 3px 12px rgba(255,82,119,.34)}
  .cxh-row button:active{transform:scale(.98)}
  .cxh-row button:disabled{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none;filter:none}
  .cxh-row button.cxh-ghost{background:var(--cxh-soft2);color:#5F5E5A;box-shadow:none}
  .cxh-row button.cxh-ghost:hover{background:var(--cxh-line);filter:none}

  .cxh-progress{display:flex;align-items:center;gap:8px;margin-top:10px}
  .cxh-bar{flex:1;height:6px;background:var(--cxh-line);border-radius:3px;overflow:hidden}
  .cxh-bar i{display:block;height:100%;width:0;border-radius:3px;transition:width .25s;
    background:linear-gradient(90deg,var(--cxh-brand-b),var(--cxh-brand-d))}
  #cxh-ptext{font-size:11px;color:var(--cxh-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
  .cxh-tip{margin-top:8px;font-size:11px;color:var(--cxh-muted);line-height:1.4}
  .cxh-tip a{color:var(--cxh-brand-d);text-decoration:none}
  .cxh-tip a:hover{text-decoration:underline}
  `;

  /* ============================ 启动 ============================ */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildPanel);
  } else {
    buildPanel();
  }
})();
