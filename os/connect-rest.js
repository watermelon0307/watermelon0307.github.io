// 萬物互聯「HTTP 工具」的畫面：表單、服務卡片。網址規則在 os/rest-tools.mjs，權限與執行沿用 os/mcp.js。
'use strict';
window.WarmthRestTools = function ({ M, S, esc, svg, IC, paint, toast, go, openSheet, closeSheet, openTool, needName, sensitive, storageError, when }) {
  const METHOD_TEXT = { GET: '查資料', POST: '新增或送出', PUT: '整份取代', PATCH: '改一部分', DELETE: '刪除' };
  const AUTH_TEXT = { none: '不用驗證', bearer: 'Bearer Token', apikey: 'X-API-Key 標頭', header: '自訂標頭', query: '放在網址參數' };
  const TYPES = { string: '文字', integer: '整數', number: '數字', boolean: '是／否' };
  let R = null, d = null;       // d：正在編輯的草稿
  const box = () => document.getElementById('cnrf');
  const is = (s) => M.rest.is(s);

  const blank = () => ({ name: '', title: '', desc: '', method: 'GET', template: '', params: [], headers: [], pick: [] });
  async function open(sid, tool) {
    try { R = R || await import('./rest-tools.mjs'); }
    catch { toast('HTTP 工具還沒下載完，連上網路再試一次'); return; }
    const s = sid ? M.server(sid) : null;
    if (sid && !is(s)) return;
    if (s && s.locked) { toast('請使用原帳號及裝置解鎖。也可以另外新增服務。'); return; }
    if (!s && M.servers().length >= 40) { toast('最多可儲存 40 台服務。請先整理已有的連線。'); return; }
    const old = s && (s.rest || []).find((x) => x.name === tool);
    if (s && !old && (s.rest || []).length >= R.LIMIT.tools) { toast('一個服務最多 ' + R.LIMIT.tools + ' 個 HTTP 工具'); return; }
    const def = { ...blank(), ...structuredClone(old || {}) };
    d = { sid: s?.id || '', was: old?.name || '', def, url: s ? s.url.replace(/\/$/, '') + def.template : '', host: s ? new URL(s.url).host : '',
      sname: s?.name || '', authType: s?.authType || 'none', authName: s?.authName || '', auth: s?.auth || '', ms: s?.ms || 30, named: !!old, more: !!(def.headers.length || def.pick.length) };
    S.editing = { transport: 'rest' }; S.tested = null;
    if (S.page !== 'mcp') go('mcp'); else paint();
  }

  function paramRow(p, i, inUrl) {
    const where = inUrl ? '網址裡' : d.def.method === 'GET' || d.def.method === 'DELETE' ? '接在網址後面' : '放進內容（JSON）';
    return '<li class="cn-rp" data-i="' + i + '"><div class="cn-rph"><b class="mono">' + (inUrl ? '{' + esc(p.name) + '}' : '參數 ' + (i + 1)) + '</b><small>' + where + '</small>' +
      (inUrl ? '' : '<button type="button" class="cn-ic sm" data-a="rest-pdel" aria-label="刪除這個參數">' + svg(IC.x) + '</button>') + '</div>' +
      '<div class="' + (inUrl ? '' : 'cn-row2') + '">' + (inUrl ? '' : '<label>名稱<input data-p="name" value="' + esc(p.name) + '" maxlength="64" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="例如 city"></label>') +
      '<label>類型<select data-p="type">' + Object.keys(TYPES).map((k) => '<option value="' + k + '"' + (p.type === k ? ' selected' : '') + '>' + TYPES[k] + '</option>').join('') + '</select></label></div>' +
      '<label>這是什麼<input data-p="desc" value="' + esc(p.desc || '') + '" maxlength="160" placeholder="例如：城市名稱，用英文"></label>' +
      '<label data-only="string">只能選這些（選填，用逗號隔開）<input data-p="options" value="' + esc((p.options || []).join(', ')) + '" placeholder="例如：today, tomorrow"></label>' +
      '<label class="cn-ck"><input type="checkbox" data-p="required"' + (p.required ? ' checked' : '') + '><span><b>一定要填</b></span></label></li>';
  }
  const headRow = (h, i) => '<li class="cn-rh" data-i="' + i + '"><input data-h="0" aria-label="標頭名稱" value="' + esc(h[0]) + '" maxlength="64" placeholder="名稱" autocapitalize="off" spellcheck="false"><input data-h="1" aria-label="標頭內容" value="' + esc(h[1]) + '" maxlength="500" placeholder="內容" autocapitalize="off" spellcheck="false"><button type="button" class="cn-ic sm" data-a="rest-hdel" aria-label="刪除這個標頭">' + svg(IC.x) + '</button></li>';

  function form() {
    const f = d.def, opt = (o, v) => Object.keys(o).map((k) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + o[k] + '</option>').join('');
    return '<form class="cn-form cn-card cn-rest" id="cnrf" autocomplete="off" onsubmit="return false">' +
      '<h3>' + (d.was ? '編輯「' + esc(f.title || f.name) + '」' : d.sid ? '在「' + esc(d.sname) + '」再加一個工具' : '新增 HTTP 工具') + '</h3>' +
      '<p class="cn-note">把一個公開的 HTTPS 網址變成 TA 能用的工具。請求從你的瀏覽器直接送到對方，對方不允許網頁直接連的話就用不了。</p>' +
      (d.sid ? '' : '<button type="button" class="cn-mini" data-a="rest-demo">' + svg(IC.star) + '用查天氣當例子填進去</button>') +
      '<label>工具名稱<input name="title" maxlength="40" value="' + esc(f.title) + '" placeholder="例如：查現在天氣"></label>' +
      '<label>什麼時候用（給 TA 看）<textarea name="desc" rows="2" maxlength="400" class="cn-plain" placeholder="例如：想知道某個地方現在幾度的時候">' + esc(f.desc) + '</textarea></label>' +
      '<fieldset class="cn-seg"><legend>方法</legend><div>' + R.METHODS.map((m) => '<label><input type="radio" name="method" value="' + m + '"' + (f.method === m ? ' checked' : '') + '><span><b>' + m + '</b><small>' + METHOD_TEXT[m] + '</small></span></label>').join('') + '</div></fieldset>' +
      '<label>網址<textarea name="url" rows="6" maxlength="1000" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://api.example.com/v1/items/{id}">' + esc(d.url) + '</textarea></label>' +
      '<p class="cn-note">要讓 TA 填的地方寫成 {名稱}，只能放在路徑和 ? 後面。' + (d.sid ? '主機固定是 ' + esc(d.host) + '。' : '主機要寫死，不能是 IP 或內網位址。') + '</p>' +
      '<div class="cn-rsec"><b>參數</b><button type="button" class="cn-mini" data-a="rest-padd">' + svg(IC.plus) + '加一個</button></div><ul class="cn-rps" id="cnrps"></ul>' +
      '<div class="cn-rsec"><b>驗證方式</b><small>' + (d.sid ? '這個服務的工具共用' : '') + '</small></div>' +
      '<label>對方怎麼認你<select name="authType">' + opt(AUTH_TEXT, d.authType) + '</select></label>' +
      '<label data-auth="header query">名稱<input name="authName" maxlength="64" value="' + esc(d.authName) + '" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="照對方文件寫，例如 apikey"></label>' +
      '<label class="cn-tok" data-auth="bearer apikey header query">金鑰<span><input name="auth" type="password" autocomplete="new-password" spellcheck="false" value="' + esc(d.auth) + '" placeholder="貼上 Token 或 API Key"><button type="button" class="cn-ic sm" data-a="tok-eye" aria-label="顯示／隱藏">' + svg(IC.eye) + '</button></span></label>' +
      '<p class="cn-note" data-auth="bearer apikey header query">金鑰加密存在這台裝置，只送給 <span data-host></span>，不會給 TA 看，也不會跟著雲端存檔走。<span data-auth="query">放在網址參數的金鑰可能會留在對方的連線紀錄裡，對方有別的方式就別選這個。</span></p>' +
      '<details class="cn-more"' + (d.more ? ' open' : '') + '><summary>進階：標頭、要取的欄位、代號</summary>' +
      '<div class="cn-rsec"><b>標頭</b><button type="button" class="cn-mini" data-a="rest-hadd">' + svg(IC.plus) + '加一個</button></div><ul class="cn-rhs" id="cnrhs"></ul>' +
      '<label>只取回應裡的這些欄位（一行一個，空白就是全部）<textarea name="pick" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="data.items.*.name">' + esc(f.pick.join('\n')) + '</textarea></label>' +
      '<p class="cn-note">用點號往下一層，* 代表清單裡的每一筆。取得少，TA 看得快也省 token。</p>' +
      '<div class="cn-row2"><label>工具代號<input name="name" maxlength="48" value="' + esc(f.name) + '" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="自動產生"></label>' +
      '<label>最多等幾秒<input name="ms" type="number" min="5" max="120" value="' + (d.ms | 0) + '"></label></div>' +
      (d.sid ? '' : '<label>服務名稱<input name="sname" maxlength="40" value="' + esc(d.sname) + '" placeholder="空白就用主機名稱"></label>') + '</details>' +
      '<div class="cn-rview" id="cnrview" aria-live="polite"></div>' +
      '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="rest-cancel">取消</button><button type="button" class="cn-btn" data-a="rest-save">儲存</button></div></form>';
  }

  // 表單 → 草稿。網址裡的 {名稱} 自動變成參數，已填過的說明不會因為改網址而不見。
  function read() {
    const f = box(); if (!f) return;
    const v = (n) => f.elements[n] ? String(f.elements[n].value).trim() : '';
    const rows = [...f.querySelectorAll('.cn-rp')].map((li) => {
      const p = { ...d.def.params[+li.dataset.i] };
      li.querySelectorAll('[data-p]').forEach((el) => {
        const k = el.dataset.p;
        p[k] = k === 'required' ? el.checked : k === 'options' ? el.value.split(/[,，、]/).map((x) => x.trim()).filter(Boolean) : el.value.trim();
      });
      return p;
    });
    const heads = [...f.querySelectorAll('.cn-rh')].map((li) => [...li.querySelectorAll('[data-h]')].map((el) => el.value.trim()));
    const method = f.querySelector('[name=method]:checked')?.value || 'GET';
    d.url = v('url'); d.authType = v('authType'); d.authName = v('authName'); d.auth = v('auth');
    d.ms = Math.max(5, Math.min(120, +v('ms') || 30));
    if (!d.sid) d.sname = v('sname');
    d.more = f.querySelector('details').open;
    d.named = d.named || (document.activeElement === f.elements.name && !!v('name'));
    d.def = { ...d.def, name: v('name'), title: v('title'), desc: v('desc'), method, params: rows, headers: heads, pick: v('pick').split('\n').map((x) => x.trim()).filter(Boolean) };
    const tail = d.url.replace(/^https?:\/\/[^/?#]*/i, '');
    const names = R.holes(tail).filter((n) => /^[a-z_][a-z0-9_.[\]-]{0,63}$/i.test(n));
    d.kept = { ...d.kept };
    d.def.params.forEach((p) => { if (p.fromUrl) d.kept[p.name] = p; });
    const own = d.def.params.filter((p) => !names.includes(p.name) && !p.fromUrl);
    d.def.params = names.map((n) => ({ type: 'string', required: true, desc: '', ...(d.def.params.find((p) => p.name === n) || d.kept[n]), name: n, fromUrl: true })).concat(own);
  }
  function rows() {
    const list = document.getElementById('cnrps'), heads = document.getElementById('cnrhs');
    if (!list) return;
    list.innerHTML = d.def.params.map((p, i) => paramRow(p, i, p.fromUrl)).join('') || '<li class="cn-note">沒有參數，每次都打同一個網址。</li>';
    heads.innerHTML = d.def.headers.map(headRow).join('') || '<li class="cn-note">不用特別設定。金鑰請放「驗證方式」，不要放這裡。</li>';
    types();
  }
  function types() {
    box().querySelectorAll('.cn-rp').forEach((li) => { li.querySelector('[data-only]').hidden = li.querySelector('[data-p=type]').value !== 'string'; });
  }
  function autoName() {
    const path = d.url.replace(/^https?:\/\/[^/?#]*/i, '').split('?')[0].split('/').filter((x) => x && !/[{}]/.test(x)).slice(-2).join('_');
    const ascii = /^[\x20-\x7e]+$/.test(d.def.title) ? d.def.title : path;
    let name = (d.def.method === 'GET' ? 'get_' : d.def.method.toLowerCase() + '_') + (ascii || 'data').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    name = name.slice(0, 40).replace(/_+$/, '');
    const used = new Set((M.server(d.sid)?.rest || []).map((x) => x.name).filter((x) => x !== d.was));
    let out = name, n = 2;
    while (used.has(out)) out = name + '_' + n++;
    return out;
  }
  function build() {
    const { origin, template } = R.split(d.url);
    const old = d.sid && M.server(d.sid);
    if (old && origin !== old.url.replace(/\/$/, '')) throw Error('這個服務的主機固定是 ' + d.host + '。要連別台，請另外新增 HTTP 工具');
    if (!d.def.title) throw Error('先給這個工具一個名稱');
    const def = R.clean({ ...d.def, template, name: d.def.name || autoName() });
    const others = (old?.rest || []).filter((x) => x.name !== d.was);
    if (others.some((x) => x.name === def.name)) throw Error('工具代號「' + def.name + '」已經有了，換一個');
    const at = (old?.rest || []).findIndex((x) => x.name === d.was);
    const rest = others.slice(); rest.splice(at < 0 ? rest.length : at, 0, def);
    const s = { ...(old || {}), name: d.sname || new URL(origin).host, transport: 'rest', via: 'direct', protocol: 'legacy', url: origin + '/', ms: d.ms,
      authType: d.authType, authName: /^(header|query)$/.test(d.authType) ? d.authName : '', auth: d.authType === 'none' ? '' : d.auth, rest, dom: old?.dom || 'auto', on: old ? old.on : true, err: '', session: '' };
    if (s.authName && d.authType === 'header') R.headerName(s.authName);
    const bad = M.credentialError(s);
    if (bad) throw Error(bad);
    delete s.locked; delete s.builtin;
    s.tools = M.rest.tools(s);
    return { s, def, tool: s.tools.find((t) => t.name === def.name) };
  }
  function sync(redraw) {
    const f = box(); if (!f || !d) return;
    const before = d.def.params.map((p) => (p.fromUrl ? '{' : '') + (p.fromUrl ? p.name : '')).join() + d.def.method;
    read();
    const after = d.def.params.map((p) => (p.fromUrl ? '{' : '') + (p.fromUrl ? p.name : '')).join() + d.def.method;
    if (redraw || before !== after) rows(); else types();
    f.querySelectorAll('[data-auth]').forEach((el) => { el.hidden = !el.dataset.auth.split(' ').includes(d.authType); });
    let host = d.host;
    try { host = new URL(d.url.replace(/[{}]/g, '')).host || host; } catch { /* 還沒打完 */ }
    f.querySelector('[data-host]').textContent = host || '你填的那台主機';
    const view = document.getElementById('cnrview');
    if (!d.url) { view.innerHTML = ''; return; }
    try {
      const { def, tool } = build();
      const ask = sensitive(tool);
      view.innerHTML = '<small>TA 會看到的工具</small><b>' + esc(def.title) + ' <code>' + esc(def.name) + '</code></b>' +
        '<p class="mono">' + esc(def.method + ' ' + host + def.template) + '</p>' +
        '<p><i class="cn-tag ' + (ask ? 'wait' : 'ok') + '">' + esc(needName(tool)) + (ask ? '・每次確認' : '') + '</i>' + esc(ask ? M.rest.personal(tool) && def.method === 'GET' ? '參數裡有地點、地址或電話，所以每次都會先問你，不能設成自動。' : def.method === 'GET' ? '名稱或說明提到付款、下單、發文或刪除，所以每次都會先問你。' : '會改到對方資料的方法，每次都會先問你，不能設成自動。' : '只有查資料。預設也會先問你，想讓 TA 自己查，到「角色權限」設 L4。') + '</p>';
      view.className = 'cn-rview ok';
    } catch (e) {
      view.className = 'cn-rview'; view.innerHTML = '<p>' + esc(e.message) + '</p>';
    }
  }
  async function save(btn) {
    read();
    let out;
    try { out = build(); } catch (e) { toast(e.message); sync(); return; }
    btn.disabled = true;
    try {
      const { s, def } = out, fresh = !d.sid;
      delete s.info; delete s.okAt;
      await M.saveSecure(s);
      M.log({ kind: 'server', sid: s.id, ok: true, note: (d.was ? '改了' : '新增了') + ' HTTP 工具「' + def.title + '」' });
      S.editing = null; d = null; paint(true);
      const allowed = M.gate(s.tools.find((t) => t.name === def.name).need).ok;
      toast(allowed ? '存好了。按「試一次」看看對方有沒有回' : '存好了。要用它，先到「工具權限」打開「' + needName(s.tools.find((t) => t.name === def.name)) + '」');
      if (fresh) document.querySelector('[data-rest="' + CSS.escape(s.id) + '"]')?.scrollIntoView({ block: 'center' });
    } catch (e) { btn.disabled = false; toast(e.message || '儲存失敗'); }
  }

  function toolRows(s) {
    const perms = M.perms();
    return '<ul class="cn-rlist">' + (s.tools || []).map((t) => {
      const on = perms[t.need], q = ' data-sid="' + esc(s.id) + '" data-tool="' + esc(t.name) + '"';
      return '<li><div><b>' + esc(t.title || t.name) + '</b><small class="mono">' + esc(t.http.method + ' ' + t.http.template) + '</small>' +
        '<i class="cn-tag ' + (on ? sensitive(t) ? 'wait' : 'ok' : 'no') + '">' + esc(needName(t)) + (on ? sensitive(t) ? '・每次確認' : '' : '・未開放') + '</i></div>' +
        (s.on && !s.err ? on ? '<button type="button" class="cn-mini go" data-a="tool"' + q + '>試一次</button>' : '<button type="button" class="cn-mini" data-a="go" data-p="perm">去開放</button>' : '') +
        '<button type="button" class="cn-ic sm" data-a="rest-edit"' + q + ' aria-label="編輯「' + esc(t.title || t.name) + '」">' + svg(IC.edit) + '</button>' +
        '<button type="button" class="cn-ic sm" data-a="rest-del"' + q + ' aria-label="刪除「' + esc(t.title || t.name) + '」">' + svg(IC.trash) + '</button></li>';
    }).join('') + '</ul>';
  }
  function card(s) {
    const n = (s.tools || []).length;
    return '<article class="cn-mcp' + (s.on ? ' on' : '') + '" data-rest="' + esc(s.id) + '"><div class="hd"><i class="cn-dot ' + (s.on ? s.err ? 'no' : 'ok' : 'off') + '" aria-hidden="true"></i><b>' + esc(s.name) + '</b>' +
      '<button type="button" class="cn-sw" role="switch" data-a="srv-tog" data-sid="' + esc(s.id) + '" aria-checked="' + !!s.on + '" aria-label="啟用「' + esc(s.name) + '」"></button></div>' +
      '<small class="url">' + esc(s.url.replace(/\/$/, '')) + '</small><small class="meta">HTTP 工具 · 瀏覽器直連 · ' + esc(s.on ? n + ' 個工具' : '已停用') + ' · ' + esc(AUTH_TEXT[s.authType] || '') + '</small>' +
      (s.err && s.on ? '<p class="bad">' + svg(IC.x) + esc(s.err) + '</p>' : '') + toolRows(s) +
      '<div class="row">' + (s.err && (s.rest || []).length ? '<button type="button" class="cn-mini go" data-a="rest-edit" data-sid="' + esc(s.id) + '" data-tool="' + esc(s.rest[0].name) + '">' + svg(IC.key) + '補填金鑰</button>' : '') +
      '<button type="button" class="cn-mini" data-a="rest-add" data-sid="' + esc(s.id) + '">' + svg(IC.plus) + '再加一個工具</button>' +
      '<button type="button" class="cn-mini dim" data-a="srv-del" data-sid="' + esc(s.id) + '" aria-label="刪除「' + esc(s.name) + '」整個服務">' + svg(IC.trash) + '整個服務</button></div>' +
      (s.at ? '<small class="ago">加入於 ' + when(s.at) + '</small>' : '') + '</article>';
  }
  function drop(sid, name) {
    const s = M.server(sid), t = s?.tools?.find((x) => x.name === name);
    if (!t) return;
    openSheet('<h3 class="cn-sh3">刪除「' + esc(t.title || t.name) + '」？</h3><p class="cn-p">' + ((s.rest || []).length < 2 ? '這是「' + esc(s.name) + '」最後一個工具，存在這台裝置的金鑰也會一起刪掉。' : '同一個服務的其他工具會留著。') + '</p><div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="sheet-x">取消</button><button type="button" class="cn-btn danger" data-a="yes">刪除</button></div>', '刪除 HTTP 工具', (a) => {
      if (a !== 'yes') return false;
      closeSheet();
      (async () => {
        const cur = M.server(sid); if (!cur) return;
        const rest = cur.rest.filter((x) => x.name !== name);
        if (!rest.length) { if (!M.delServer(sid)) return storageError(); }
        else { cur.rest = rest; cur.tools = M.rest.tools(cur); await M.saveSecure(cur); }
        M.log({ kind: 'server', sid, ok: true, note: '刪除了 HTTP 工具「' + (t.title || t.name) + '」' });
        paint(true); toast('已刪除');
      })().catch((e) => toast(e.message || '沒有刪掉'));
      return true;
    });
  }
  function act(a, el) {
    if (!/^rest-/.test(a)) return false;
    const sid = el.dataset.sid, tool = el.dataset.tool;
    if (a === 'rest-new') open();
    else if (a === 'rest-add') { closeSheet(); open(sid); }
    else if (a === 'rest-edit') { closeSheet(); open(sid, tool); }
    else if (a === 'rest-del') drop(sid, tool);
    else if (a === 'rest-cancel') { S.editing = null; d = null; paint(true); }
    else if (a === 'rest-save') save(el);
    else if (!d) return true;
    else if (a === 'rest-demo') {
      read();
      d.url = 'https://api.open-meteo.com/v1/forecast?latitude={latitude}&longitude={longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto';
      d.kept = {}; d.sname = 'Open-Meteo 天氣'; d.authType = 'none'; d.more = true;
      d.def = { ...blank(), title: '查現在天氣', name: 'get_weather_now', desc: '想知道某個地方現在幾度、濕度和風速的時候',
        params: [{ name: 'latitude', type: 'number', required: true, desc: '緯度，例如 31.23', fromUrl: true }, { name: 'longitude', type: 'number', required: true, desc: '經度，例如 121.47', fromUrl: true }],
        pick: ['current', 'current_units', 'timezone'] };
      paint(true);
    } else {
      read();
      const i = +el.closest('li')?.dataset.i;
      if (a === 'rest-padd') { if (d.def.params.length >= R.LIMIT.params) { toast('參數最多 ' + R.LIMIT.params + ' 個'); return true; } d.def.params.push({ name: '', type: 'string', required: false, desc: '' }); }
      if (a === 'rest-pdel') d.def.params.splice(i, 1);
      if (a === 'rest-hadd') { if (d.def.headers.length >= R.LIMIT.headers) { toast('標頭最多 ' + R.LIMIT.headers + ' 個'); return true; } d.def.headers.push(['', '']); }
      if (a === 'rest-hdel') d.def.headers.splice(i, 1);
      rows(); sync();
      if (a === 'rest-padd') [...document.querySelectorAll('#cnrps [data-p=name]')].at(-1)?.focus();
      if (a === 'rest-hadd') [...document.querySelectorAll('#cnrhs [data-h="0"]')].at(-1)?.focus();
    }
    return true;
  }
  // 編輯舊工具時，把網址裡的參數標出來
  function mounted() {
    if (!d || !box()) return;
    const names = R.holes(d.def.template || d.url);
    d.def.params.forEach((p) => { if (names.includes(p.name)) p.fromUrl = true; });
    rows(); sync(true);
  }
  return { is, open, form, sync, act, card, toolRows, mounted, editing: () => !!d && S.editing?.transport === 'rest' };
};
