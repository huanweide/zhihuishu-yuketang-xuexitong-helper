/* ================= API 直答面板（构建期字符串注入） =================
 * 目的：把「题库配置」的第一入口改成「填 API 三件套，让模型看完题目直接答题」。
 *
 * 为什么不走运行时补丁：OCS 设置面板在 shadow root 内，外部 IIFE 穿不进去，
 * 只能在构建期把面板代码插进 answererWrappersButton 的 onclick 作用域。
 *
 * 红线：
 *   - API Key 只在用户本机浏览器里输入，写进 GM 存储，不上传、不写进仓库；
 *   - 本模块只负责「生成一个 answererWrapper」，不点击选项、不点提交，
 *     作答动作完全沿用 OCS 原有链路与用户的「答题完成后」设置。
 *
 * 依赖（都在 OCS 原有作用域内，已核实）：
 *   lib.h / lib.$message / CommonProject.scripts.settings.cfg.answererWrappers
 *   env = { type, title, options }（env 由 defaultAnswerWrapperHandler 第二个参数提供）
 *   GM_xmlhttpRequest（@grant 已声明；产物头部另有 @connect *）
 */

/* ---- 两个处理器单独提出来：门禁可以直接把它们编译执行，验证答案能否对回题目 ---- */

/* 组装请求体里的 messages。env 由 data 字段的 handler 调用，能拿到题干与选项。 */
const PROMPT_HANDLER =
  "return (env) => [{role:'system',content:'你是网课答题助手。只输出正确选项字母，多个答案用#分隔，不要解释、不要重复题干、不要输出标点。'},{role:'user',content:'题目：'+(env.title||'')+'；选项：'+(env.options||'')+'；题型：'+(env.type||'')}]";

/* 解析模型回复。依赖构建期补丁把 Function(handler)() 改成 Function(handler)(env)，
 * 否则这里拿不到 env，答案无法对回题干。 */
const PARSE_HANDLER =
  "return (res) => { var t = (res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content) || ''; var a = (String(t).toUpperCase().match(/[A-H]/g) || []).filter(function (v, i, arr) { return arr.indexOf(v) === i; }); return [[env.title, a.join('#')]]; }";

const LLM_DIRECT_PANEL = `
                const apiPanel = (function () {
                  var S = CommonProject.scripts.settings;
                  var wrappers = S.cfg.answererWrappers || [];

                  /* 已配过的 Key 自动回填：用户换过一次模型就不用重粘 */
                  var savedKey = '';
                  var savedUrl = '';
                  var savedModel = '';
                  for (var wi = 0; wi < wrappers.length; wi++) {
                    var w = wrappers[wi];
                    if (w && w.headers && w.headers.Authorization) {
                      savedKey = String(w.headers.Authorization).replace(/^Bearer\\s+/i, '');
                      savedUrl = w.url || savedUrl;
                      if (w.data && w.data.model) savedModel = w.data.model;
                    }
                  }

                  var isSf = savedUrl.indexOf('siliconflow') >= 0;
                  var DEEPSEEK = {
                    url: 'https://api.deepseek.com/v1/chat/completions',
                    model: 'deepseek-chat',
                    home: 'https://platform.deepseek.com'
                  };
                  var SILICON = {
                    url: 'https://api.siliconflow.cn/v1/chat/completions',
                    model: 'deepseek-ai/DeepSeek-V3',
                    home: 'https://cloud.siliconflow.cn/i/axOmWfWi'
                  };

                  var inUrl = lib.h('input', {
                    className: 'modal-input',
                    type: 'text',
                    value: savedUrl || (isSf ? SILICON.url : DEEPSEEK.url),
                    placeholder: 'API 地址（要带 /chat/completions）'
                  });
                  var inModel = lib.h('input', {
                    className: 'modal-input',
                    type: 'text',
                    value: savedModel || (isSf ? SILICON.model : DEEPSEEK.model),
                    placeholder: '模型名，例如 deepseek-chat'
                  });
                  var inKey = lib.h('input', {
                    className: 'modal-input',
                    type: 'password',
                    value: savedKey,
                    placeholder: 'API Key（只存本机，不上传）'
                  });
                  var status = lib.h('div', {
                    className: 'secondary',
                    style: { fontSize: '12px', marginTop: '6px', minHeight: '16px' }
                  }, savedKey ? '已读取本机保存的 Key，可直接测试或保存。' : '');

                  function row(label, node) {
                    return lib.h('div', {
                      style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }
                    }, [
                      lib.h('div', {
                        style: { width: '76px', flex: '0 0 auto', fontSize: '12px', color: '#6b5b4e' }
                      }, label),
                      lib.h('div', { style: { flex: '1', minWidth: '0' } }, node)
                    ]);
                  }

                  var btnDeepseek = lib.h('button', '填入 DeepSeek', function (btn) {
                    btn.className = 'base-style-button';
                    btn.onclick = function () {
                      inUrl.value = DEEPSEEK.url;
                      inModel.value = DEEPSEEK.model;
                      status.textContent = '已填入 DeepSeek 默认值，补上 API Key 即可。';
                    };
                  });
                  var btnSilicon = lib.h('button', '用硅基流动', function (btn) {
                    btn.className = 'base-style-button';
                    btn.onclick = function () {
                      inUrl.value = SILICON.url;
                      inModel.value = SILICON.model;
                      status.textContent = '已切到硅基流动，注册后把它的 Key 粘进来。';
                    };
                  });

                  var btnTest = lib.h('button', '测试连通', function (btn) {
                    btn.className = 'base-style-button';
                    btn.onclick = function () {
                      var url = String(inUrl.value || '').trim();
                      var key = String(inKey.value || '').trim();
                      var model = String(inModel.value || '').trim();
                      if (!/^https?:\\/\\//.test(url)) { status.textContent = 'API 地址要以 http(s):// 开头。'; return; }
                      if (!key) { status.textContent = '先填 API Key 才能测试。'; return; }
                      status.textContent = '测试中…';
                      var payload = JSON.stringify({
                        model: model,
                        messages: [{ role: 'user', content: '只回复 OK' }],
                        max_tokens: 8
                      });
                      var done = function (ok, msg) {
                        status.textContent = msg;
                        if (ok) { try { lib.$message.success({ content: '接口连通正常', duration: 2 }); } catch (e) {} }
                      };
                      try {
                        GM_xmlhttpRequest({
                          method: 'POST',
                          url: url,
                          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
                          data: payload,
                          timeout: 20000,
                          onload: function (r) {
                            if (r.status >= 200 && r.status < 300) done(true, '连通正常（HTTP ' + r.status + '）');
                            else done(false, '失败 HTTP ' + r.status + '：' + String(r.responseText || '').slice(0, 120));
                          },
                          onerror: function () { done(false, '请求失败：检查网络、地址或 Key。'); },
                          ontimeout: function () { done(false, '请求超时：接口 20 秒没响应。'); }
                        });
                      } catch (e) {
                        done(false, '当前环境不支持跨域请求，请直接保存后到答题页验证。');
                      }
                    };
                  });

                  var btnSave = lib.h('button', '保存并启用 API 直答', function (btn) {
                    btn.className = 'modal-confirm-button';
                    btn.onclick = function () {
                      var url = String(inUrl.value || '').trim();
                      var model = String(inModel.value || '').trim();
                      var key = String(inKey.value || '').trim();
                      if (!/^https?:\\/\\//.test(url)) { status.textContent = 'API 地址要以 http(s):// 开头。'; return; }
                      if (!model) { status.textContent = '请填模型名。'; return; }
                      if (!key) { status.textContent = '请填 API Key（只存本机）。'; return; }

                      var wrapper = {
                        name: 'API 直答 · ' + model,
                        url: url,
                        homepage: url.indexOf('siliconflow') >= 0 ? SILICON.home : DEEPSEEK.home,
                        method: 'post',
                        type: 'GM_xmlhttpRequest',
                        contentType: 'json',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: 'Bearer ' + key
                        },
                        data: {
                          model: model,
                          temperature: 0.1,
                          messages: { handler: ${JSON.stringify(PROMPT_HANDLER)} }
                        },
                        /* 响应处理器拿 env 才能把答案对回题目：
                         * 依赖构建期补丁把 Function(handler)() 改成 Function(handler)(env)。 */
                        handler: ${JSON.stringify(PARSE_HANDLER)}
                      };

                      var next = [];
                      for (var i = 0; i < wrappers.length; i++) {
                        var ow = wrappers[i];
                        if (ow && String(ow.name || '').indexOf('API 直答') === 0) continue;
                        next.push(ow);
                      }
                      next.push(wrapper);
                      S.cfg.answererWrappers = next;

                      status.textContent = '已保存：' + model + '。刷新页面后进入答题页生效。';
                      try {
                        lib.$message.success({ content: 'API 直答已启用（' + model + '）', duration: 3 });
                      } catch (e) {}
                    };
                  });

                  return lib.h('div', {
                    style: {
                      border: '1px solid #ffd9c2',
                      background: '#fff8f2',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      marginBottom: '4px'
                    }
                  }, [
                    lib.h('div', { style: { fontWeight: '700', marginBottom: '4px' } }, '⚡ API 直答（推荐）'),
                    lib.h('div', {
                      className: 'secondary',
                      style: { fontSize: '12px', lineHeight: '1.6' }
                    }, '填 API 地址 / 模型 / Key，模型看完题目直接给答案。Key 只存在你本机浏览器，不上传、不进仓库。'),
                    lib.h('div', {
                      style: { display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }
                    }, [
                      btnDeepseek,
                      btnSilicon,
                      lib.h('a', {
                        href: 'https://cloud.siliconflow.cn/i/axOmWfWi',
                        target: '_blank',
                        rel: 'noopener',
                        style: { fontSize: '12px', color: '#E85D1F' }
                      }, '硅基流动注册（邀请码 axOmWfWi）')
                    ]),
                    row('API 地址', inUrl),
                    row('模型', inModel),
                    row('API Key', inKey),
                    lib.h('div', {
                      style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }
                    }, [
                      btnSave,
                      btnTest
                    ]),
                    status
                  ]);
                })();
`;

/* ================= 独立弹窗版：主窗「API 直答」直达 =================
 * 为什么不复用 OCS 设置页：那个入口要先展开 OCS 窗口再切「设置」tab，
 * 而且设置脚本在部分页面不渲染。主窗直达一步到位，也方便自动化验证。
 * 保存仍然写同一个 cfg.answererWrappers，与设置页那条路径完全等价。
 */
const LLM_DIRECT_STANDALONE = String.raw`
(function () {
  'use strict';
  if (window.__reiApiDialog) return;

  var DEEPSEEK = {
    url: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    home: 'https://platform.deepseek.com'
  };
  var SILICON = {
    url: 'https://api.siliconflow.cn/v1/chat/completions',
    model: 'deepseek-ai/DeepSeek-V3',
    home: 'https://cloud.siliconflow.cn/i/axOmWfWi'
  };
  var STYLE_ID = 'rei-api-dialog-style';

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '.rei-api-mask{position:fixed;inset:0;z-index:2147483001;background:rgba(24,20,16,.42);',
      'display:flex;align-items:center;justify-content:center;padding:20px;',
      'font:13px/1.6 -apple-system,"Microsoft YaHei",sans-serif}',
      '.rei-api-card{width:min(520px,94vw);max-height:88vh;overflow:auto;background:#fff;',
      'border-radius:14px;box-shadow:0 18px 56px rgba(0,0,0,.24);padding:0 0 14px}',
      '.rei-api-head{display:flex;align-items:center;justify-content:space-between;',
      'padding:14px 18px;background:linear-gradient(135deg,#FF8A3D,#FF5F6D);color:#fff;',
      'font-weight:800;font-size:15px;border-radius:14px 14px 0 0}',
      '.rei-api-x{cursor:pointer;font-size:20px;line-height:1;padding:0 4px;opacity:.9}',
      '.rei-api-x:hover{opacity:1}',
      '.rei-api-tip{padding:12px 18px 4px;color:#7a6a5c;font-size:12px}',
      '.rei-api-presets{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 18px 0}',
      '.rei-api-presets button{border:1px solid #ffd0b0;background:#fff4ec;color:#E85D1F;',
      'border-radius:8px;padding:5px 11px;font-size:12px;cursor:pointer}',
      '.rei-api-presets button:hover{background:#ffe7d8}',
      '.rei-api-presets a{font-size:12px;color:#E85D1F}',
      '.rei-api-row{display:flex;align-items:center;gap:10px;padding:10px 18px 0}',
      '.rei-api-row span{width:68px;flex:0 0 auto;color:#6b5b4e;font-size:12px}',
      '.rei-api-row input{flex:1;min-width:0;border:1px solid #e6ddd4;border-radius:8px;',
      'padding:7px 10px;font-size:13px;outline:none;background:#fdfbf9}',
      '.rei-api-row input:focus{border-color:#FF8A3D;background:#fff}',
      '.rei-api-foot{display:flex;gap:10px;padding:14px 18px 0}',
      '.rei-api-save{border:0;border-radius:9px;padding:9px 16px;cursor:pointer;',
      'background:linear-gradient(135deg,#FF8A3D,#FF5F6D);color:#fff;font-weight:700;font-size:13px}',
      '.rei-api-test{border:1px solid #ffd0b0;border-radius:9px;padding:9px 14px;cursor:pointer;',
      'background:#fff;color:#E85D1F;font-size:13px}',
      '.rei-api-status{padding:8px 18px 0;color:#8a7b6d;font-size:12px;min-height:18px}'
    ].join('');
    (document.head || document.documentElement).appendChild(s);
  }

  function getWrappers() {
    try {
      var s = window.OCS.CommonProject.scripts.settings;
      return (s && s.cfg && s.cfg.answererWrappers) || [];
    } catch (e) { return []; }
  }

  function readSavedKey(list) {
    var key = '', url = '', model = '';
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (w && w.headers && w.headers.Authorization) {
        key = String(w.headers.Authorization).replace(/^Bearer\s+/i, '');
        url = w.url || url;
        if (w.data && w.data.model) model = w.data.model;
      }
    }
    return { key: key, url: url, model: model };
  }

  function toast(msg) {
    if (window.__reiToast) { window.__reiToast(msg); return; }
    try { console.log('[ReTi API] ' + msg); } catch (e) {}
  }

  function open() {
    injectStyle();
    if (document.querySelector('.rei-api-mask')) return;

    var saved = readSavedKey(getWrappers());
    var isSf = saved.url.indexOf('siliconflow') >= 0;
    var preset = isSf ? SILICON : DEEPSEEK;

    var mask = document.createElement('div');
    mask.className = 'rei-api-mask';
    mask.innerHTML = [
      '<div class="rei-api-card">',
      '  <div class="rei-api-head"><span>⚡ API 直答</span><span class="rei-api-x" data-act="close">×</span></div>',
      '  <div class="rei-api-tip">填 API 地址 / 模型 / Key，模型看完题目直接给答案。Key 只存在你本机浏览器，不上传、不进仓库。</div>',
      '  <div class="rei-api-presets">',
      '    <button data-act="deepseek">填入 DeepSeek</button>',
      '    <button data-act="siliconflow">用硅基流动</button>',
      '    <a href="https://cloud.siliconflow.cn/i/axOmWfWi" target="_blank" rel="noopener">硅基流动注册（邀请码 axOmWfWi）</a>',
      '  </div>',
      '  <div class="rei-api-row"><span>API 地址</span><input class="rei-api-url" type="text"></div>',
      '  <div class="rei-api-row"><span>模型</span><input class="rei-api-model" type="text"></div>',
      '  <div class="rei-api-row"><span>API Key</span><input class="rei-api-key" type="password" placeholder="只存本机，不上传"></div>',
      '  <div class="rei-api-foot">',
      '    <button class="rei-api-save" data-act="save">保存并启用</button>',
      '    <button class="rei-api-test" data-act="test">测试连通</button>',
      '  </div>',
      '  <div class="rei-api-status"></div>',
      '</div>'
    ].join('');

    var inUrl = mask.querySelector('.rei-api-url');
    var inModel = mask.querySelector('.rei-api-model');
    var inKey = mask.querySelector('.rei-api-key');
    var status = mask.querySelector('.rei-api-status');

    inUrl.value = saved.url || preset.url;
    inModel.value = saved.model || preset.model;
    inKey.value = saved.key || '';
    if (saved.key) status.textContent = '已读取本机保存的 Key，可直接测试或保存。';

    function close() { if (mask.parentNode) mask.parentNode.removeChild(mask); }

    mask.addEventListener('click', function (e) {
      var act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
      if (e.target === mask) { close(); return; }
      if (act === 'close') { close(); return; }

      if (act === 'deepseek') {
        inUrl.value = DEEPSEEK.url;
        inModel.value = DEEPSEEK.model;
        status.textContent = '已填入 DeepSeek 默认值，补上 API Key 即可。';
        return;
      }
      if (act === 'siliconflow') {
        inUrl.value = SILICON.url;
        inModel.value = SILICON.model;
        status.textContent = '已切到硅基流动，注册后把它的 Key 粘进来。';
        return;
      }
      if (act === 'test') {
        var tUrl = String(inUrl.value || '').trim();
        var tKey = String(inKey.value || '').trim();
        var tModel = String(inModel.value || '').trim();
        if (!/^https?:\/\//.test(tUrl)) { status.textContent = 'API 地址要以 http(s):// 开头。'; return; }
        if (!tKey) { status.textContent = '先填 API Key 才能测试。'; return; }
        status.textContent = '测试中…';
        var payload = JSON.stringify({ model: tModel, messages: [{ role: 'user', content: '只回复 OK' }], max_tokens: 8 });
        var done = function (ok, msg) {
          status.textContent = msg;
          if (ok) toast('接口连通正常');
        };
        try {
          if (typeof GM_xmlhttpRequest === 'function') {
            GM_xmlhttpRequest({
              method: 'POST', url: tUrl,
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tKey },
              data: payload, timeout: 20000,
              onload: function (r) {
                if (r.status >= 200 && r.status < 300) done(true, '连通正常（HTTP ' + r.status + '）');
                else done(false, '失败 HTTP ' + r.status + '：' + String(r.responseText || '').slice(0, 120));
              },
              onerror: function () { done(false, '请求失败：检查网络、地址或 Key。'); },
              ontimeout: function () { done(false, '请求超时：接口 20 秒没响应。'); }
            });
          } else {
            done(false, '当前环境不支持跨域请求，请保存后到答题页验证。');
          }
        } catch (e) {
          done(false, '请求异常：' + e.message);
        }
        return;
      }
      if (act === 'save') {
        var url = String(inUrl.value || '').trim();
        var model = String(inModel.value || '').trim();
        var key = String(inKey.value || '').trim();
        if (!/^https?:\/\//.test(url)) { status.textContent = 'API 地址要以 http(s):// 开头。'; return; }
        if (!model) { status.textContent = '请填模型名。'; return; }
        if (!key) { status.textContent = '请填 API Key（只存本机）。'; return; }

        var wrapper = {
          name: 'API 直答 · ' + model,
          url: url,
          homepage: url.indexOf('siliconflow') >= 0 ? SILICON.home : DEEPSEEK.home,
          method: 'post',
          type: 'GM_xmlhttpRequest',
          contentType: 'json',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          data: {
            model: model,
            temperature: 0.1,
            messages: { handler: __REI_PROMPT_HANDLER__ }
          },
          handler: __REI_PARSE_HANDLER__
        };

        var next = [];
        var old = getWrappers();
        for (var i = 0; i < old.length; i++) {
          if (String(old[i] && old[i].name || '').indexOf('API 直答') === 0) continue;
          next.push(old[i]);
        }
        next.push(wrapper);

        try {
          window.OCS.CommonProject.scripts.settings.cfg.answererWrappers = next;
          var upload = '';
          try { upload = window.OCS.CommonProject.scripts.settings.cfg.upload; } catch (e2) {}
          var autoSubmit = typeof upload === 'number' || upload === '100' || upload === 'force';
          status.textContent = autoSubmit
            ? '已保存：' + model + '。当前「答题完成后」会自动提交，模型答完就交。'
            : '已保存：' + model + '。当前「答题完成后」不自动提交，请到设置里改成「搜到 80% 自动提交」。';
          toast(autoSubmit ? 'API 直答已启用（' + model + '），答完自动提交' : 'API 直答已启用（' + model + '），记得开自动提交');
        } catch (e) {
          status.textContent = '保存失败：' + e.message;
        }
      }
    });

    document.documentElement.appendChild(mask);
    try { inUrl.focus(); } catch (e) {}
  }

  window.__reiApiDialog = open;
})();
`;

/* 占位符换成真正的 handler 字符串（JSON.stringify 保证引号与转义合法） */
const LLM_DIRECT_STANDALONE_READY = LLM_DIRECT_STANDALONE
  .split('__REI_PROMPT_HANDLER__').join(JSON.stringify(PROMPT_HANDLER))
  .split('__REI_PARSE_HANDLER__').join(JSON.stringify(PARSE_HANDLER));

module.exports = {
  LLM_DIRECT_PANEL,
  LLM_DIRECT_STANDALONE: LLM_DIRECT_STANDALONE_READY,
  PROMPT_HANDLER,
  PARSE_HANDLER
};
