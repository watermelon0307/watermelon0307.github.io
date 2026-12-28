/* 餘溫・試唱實驗（唱歌第三階段 Phase 0）
   用她自己的 ElevenLabs 金鑰、她的角色、她的歌聲，回答這台機器答不了的問題：換聲會不會唱、分離回什麼、Music 會不會照段落換人唱、
   [sings] 對唱能不能聽、429／401 長什麼樣、取消的換聲能不能從紀錄撿回來。依據：sing3/plan/SING3-PLAN.md §3（含評審加的 E3b、E3c、E5b；拿掉 E6）。

   規矩
   ・一次只送一個請求（整頁一條車道 LANE）；ElevenLabs 太忙（429 沒提到額度）就等 5→10→20→40→60 秒再試，有總時限；額度用完就停。
   ・每個要錢的實驗，跑之前先讀剩餘額度（GET /v1/user/subscription，讀不到再看 /v1/user）：不夠就不跑；開了超額付費要她再按一次同意；
     讀不到就照實說、讓她決定。跑完再讀一次，顯示前後差額（讀不到就不編數字）。
   ・可以按「停」：會把請求一路取消到 ElevenLabs，但已經送出的那一步可能照樣扣錢——畫面上照實說。
   ・結果一律用一般的 <audio> 播（靜音鍵不會把它消音）；可以 A/B 對聽（切換時接著同一個秒數）。她給每個結果打 1–5 分、選一句感覺、寫一句感想。
   ・要她清唱的 E3b：照專案的 iPhone 錄音做法——先停 App 配樂（WarmthOST.duck('rec')）、讓出音訊模式（YWSTT.prepare）、
     設 play-and-record、再開麥克風；AudioWorklet 在同一個 AudioContext 收 PCM（載不起來才退回 ScriptProcessor）；提醒戴有線耳機。
   ・結果摘要是一段純文字（裝置、iOS 版本、每個請求的狀態碼／延遲／錯誤主體、額度差、她的評分），按一下就複製，不含金鑰。
   ・紀錄存在 localStorage「warmth.sing.lab」；音檔存在 IndexedDB「warmth-singlab」（只在這台裝置，重新整理也還在）。
   金鑰在頁內後端（yw-singlab-api.js），這一頁拿不到也不會碰到。 */
(function () {
  'use strict';
  const W = window.WOS || {};
  const HOST = W.host || null;
  const TOP = (() => { try { void window.top.document; return window.top; } catch (e) { return window; } })();
  const root = document.getElementById('lroot');
  const $ = (s, r) => (r || root).querySelector(s);
  const $$ = (s, r) => Array.from((r || root).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NF = (() => { try { return new Intl.NumberFormat('zh-TW'); } catch (e) { return { format: (n) => String(n) }; } })();
  const fmtN = (n) => (n == null || !isFinite(n)) ? '—' : NF.format(Math.round(n));
  const fmtB = (b) => !b ? '0 KB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const fmtG = (b) => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : fmtB(b);
  const fmtMs = (ms) => ms == null ? '—' : ms < 10000 ? (ms / 1000).toFixed(1) + ' 秒' : Math.round(ms / 1000) + ' 秒';
  const mmss = (s) => (!isFinite(s) || s < 0) ? '--:--' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const mask = (s) => String(s == null ? '' : s).replace(/sk_[A-Za-z0-9]{6,}/g, 'sk_［已遮］');
  // 自動測試用：把等待（429 退避、E3d 的 30 秒）縮短；平常沒有這個值
  const TS = (() => { try { const v = +localStorage.getItem('warmth.sing.lab.testscale'); return v > 0 && v <= 1 ? v : 1; } catch (e) { return 1; } })();
  const TL = (() => { try { const v = +localStorage.getItem('warmth.sing.lab.testlimit'); return v >= 1000 && v < 60000 ? v : 0; } catch (e) { return 0; } })();

  // ---------- 紀錄（localStorage）與音檔（IndexedDB） ----------
  const LS = 'warmth.sing.lab';
  const blank = () => ({ v: 1, cast: { ta: '', tb: '', g: '' }, dev: null, runs: {}, log: [], usage: null, first: null, vc: '', rate: {}, startedAt: Date.now() });
  const S = (() => { try { const o = JSON.parse(localStorage.getItem(LS) || 'null'); if (o && o.v === 1 && o.runs) return Object.assign(blank(), o); } catch (e) { /* 壞掉就重來 */ } return blank(); })();
  function save() { try { if (S.log.length > 240) S.log = S.log.slice(-240); localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* 空間不夠就只留在記憶體 */ } }

  const BL = new Map();          // 這次打開以來讀過的音檔
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('warmth-singlab', 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore('blobs'); } catch (e) { /* 已經有了 */ } };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error || new Error('indexedDB'));
      } catch (e) { rej(e); }
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction('blobs', mode), st = t.objectStore('blobs');
      let out;
      try { out = fn(st); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error || new Error('tx'));
      t.onabort = () => rej(t.error || new Error('abort'));
    }));
  }
  async function keep(key, blob) {
    BL.set(key, blob);
    dropPlayer(key);
    try { await tx('readwrite', (st) => st.put(blob, key)); }
    catch (e) { toast(e && e.name === 'QuotaExceededError' ? '這台裝置的空間不夠，這個結果只留到關掉這一頁' : '這個結果沒存進這台裝置，只留到關掉這一頁'); }
  }
  async function blobOf(key) {
    if (BL.has(key)) return BL.get(key);
    try { const b = await tx('readonly', (st) => st.get(key)); if (b instanceof Blob) { BL.set(key, b); return b; } } catch (e) { /* 讀不到 */ }
    return null;
  }
  const has = (key) => !!((S.files || {})[key]);
  function mark(key, meta) { S.files = S.files || {}; S.files[key] = Object.assign({ at: Date.now() }, meta || {}); }

  // ---------- 跟頁內後端說話（一條車道：一次只送一個） ----------
  let LANE = Promise.resolve();
  function call(op, o) {
    const p = LANE.then(() => call0(op, o || {}));
    LANE = p.catch(() => {});
    return p;
  }
  let INF = 0, PEAK = 0;          // 這一頁同時在等的請求（測試用來確認一次只有一個）
  async function call0(op, o) {
    INF++; PEAK = Math.max(PEAK, INF);
    try { return await call1(op, o); } finally { INF--; }
  }
  async function call1(op, o) {
    const out = { op, ok: false, status: 0, up: o.upBytes || 0, at: Date.now() };
    if (!HOST || !HOST.fetch) { out.lab = 'nohost'; return out; }
    const sig = o.signal;
    if (sig && sig.aborted) { out.lab = 'cancelled'; return out; }
    const qs = new URLSearchParams();
    if (o.cid) qs.set('cid', o.cid);
    Object.keys(o.q || {}).forEach((k) => { if (o.q[k] != null && o.q[k] !== '') qs.set(k, String(o.q[k])); });
    const init = { method: (o.json || o.form) ? 'POST' : 'GET', signal: sig, cache: 'no-store' };
    if (o.json) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(o.json); }
    else if (o.form) init.body = o.form;
    // 按了停就馬上放手（不等後端把取消傳到 ElevenLabs）
    let offAbort = null;
    const aborted = new Promise((res) => { if (!sig) return; const f = () => res('__abort'); sig.addEventListener('abort', f); offAbort = () => sig.removeEventListener('abort', f); });
    const t0 = performance.now();
    try {
      const res = await Promise.race([HOST.fetch('/api/singlab/el/' + op + (qs.toString() ? '?' + qs : ''), init), aborted]);
      if (res === '__abort') { out.lab = 'cancelled'; return out; }
      out.status = res.status; out.ok = res.ok; out.head = performance.now() - t0;
      const h = res.headers;
      out.ct = h.get('content-type') || '';
      out.path = h.get('x-lab-path') || '';
      out.upMs = +(h.get('x-lab-ms') || 0);
      out.reqId = h.get('x-up-request-id') || h.get('x-up-x-request-id') || '';
      out.histId = h.get('x-up-history-item-id') || '';
      out.retryAfter = h.get('x-up-retry-after') || '';
      out.cost = h.get('x-up-character-cost') || h.get('x-up-x-character-count') || '';
      const bodyP = (!res.ok || /json/i.test(out.ct)) ? res.text().then((t) => { out.text = t; try { out.json = JSON.parse(t); } catch (e) { /* 不是 JSON */ } }) : res.blob().then((b) => { out.blob = b; });
      const done = await Promise.race([bodyP.then(() => 'ok', (e) => e), aborted]);
      if (done === '__abort') { out.ok = false; out.lab = 'cancelled'; return out; }
      if (done !== 'ok') { out.ok = false; out.lab = 'network'; out.detail = '讀回應時中斷：' + String((done && done.message) || done).slice(0, 160); }
      if (out.json && out.json.lab) out.lab = out.json.lab;
    } catch (e) {
      out.lab = (sig && sig.aborted) ? 'cancelled' : 'network';
      out.detail = String((e && e.message) || e).slice(0, 200);
    } finally {
      if (offAbort) offAbort();
      out.total = performance.now() - t0;
      out.down = out.blob ? out.blob.size : (out.text ? out.text.length : 0);
    }
    return out;
  }

  // ---------- 錯誤分類（照計畫 §2.2、§2.5） ----------
  const QUOTA = /quota|insufficient|character[_ ]limit|exceeds your|credits? (?:remaining|required|left)|not enough credits/i;
  const PERM_RE = /permission|scope|not allowed to|missing_permissions|unauthori[sz]ed[_ ]scope|api key does not have/i;
  const PERMS = ['speech_to_speech', 'music_generation', 'text_to_speech', 'user_read', 'speech_history_read', 'speech_history_write', 'voices_read'];
  const PERM_ZH = { speech_to_speech: 'Speech to Speech（換聲）', music_generation: 'Music（作曲）', text_to_speech: 'Text to Speech（說話）', user_read: 'User（讀取帳號）', speech_history_read: 'History（讀取紀錄）', speech_history_write: 'History（寫入紀錄）', voices_read: 'Voices（讀取聲音）' };
  const PERM_OF = { music: 'music_generation', detailed: 'music_generation', stems: 'music_generation', vc: 'speech_to_speech', vclegacy: 'speech_to_speech', dialogue: 'text_to_speech', history: 'speech_history_read', histaudio: 'speech_history_read', sub: 'user_read', user: 'user_read', voice: 'voices_read' };
  function detailOf(r) {
    const j = r.json || {}, d = j.detail;
    if (!d) return { status: '', message: String(j.msg || j.message || ''), data: null };
    if (typeof d === 'string') return { status: '', message: d, data: null };
    if (Array.isArray(d)) return { status: 'validation', message: d.map((x) => ((x.loc || []).join('.') + '：' + (x.msg || ''))).join('；'), data: null };
    return { status: String(d.status || d.code || d.type || ''), message: String(d.message || d.msg || ''), data: d.data || null };
  }
  function classify(r) {
    const d = detailOf(r), s = r.status, both = d.status + ' ' + d.message;
    if (r.lab && ['cancelled', 'nokey', 'novoice', 'nohost', 'timeout', 'badop'].indexOf(r.lab) >= 0) return { code: r.lab === 'badop' ? 'other' : r.lab, reason: r.lab };
    if (r.lab === 'network' || !s) return { code: 'network', reason: r.detail || '' };
    if (s === 429) return (QUOTA.test(both) || /quota/i.test(d.status)) ? { code: 'quota', reason: d.status } : { code: 'busy', reason: d.status || '429' };
    if (s === 401 || s === 403) {
      if (QUOTA.test(both)) return { code: 'quota', reason: d.status };
      if (/invalid[_ ]api[_ ]key|api key is invalid|invalid key/i.test(both)) return { code: 'auth', reason: d.status || 'invalid_api_key' };
      if (PERM_RE.test(both)) { const p = PERMS.find((x) => (r.text || '').indexOf(x) >= 0); return { code: 'perm', perm: p || PERM_OF[r.op] || '', reason: d.status }; }
      if (s === 403 && /plan|tier|subscription|upgrade|paid/i.test(both)) return { code: 'plan', reason: d.status };
      return { code: 'auth?', reason: d.status };
    }
    if (s === 402) return { code: 'plan', reason: d.status };
    if (s === 404 || s === 405) return { code: 'path', reason: d.status || String(s) };
    if (s === 413) return { code: 'toobig', reason: d.status };
    if (s === 400 && /bad_prompt|bad_composition_plan/i.test(d.status)) return { code: 'rejected', reason: d.status, hint: d.data ? String(d.data.prompt_suggestion || (d.data.composition_plan_suggestion ? JSON.stringify(d.data.composition_plan_suggestion).slice(0, 200) : '')) : '' };
    if (s === 400 || s === 415 || s === 422) return { code: 'invalid', reason: d.status || 'validation', msg: d.message };
    if (s >= 500) return { code: 'server', reason: d.status || String(s) };
    return { code: 'other', reason: d.status || String(s) };
  }
  const WHY = {
    busy: ['ElevenLabs 一直很忙', '同時太多請求（聊天的語音也會佔名額）。已經自動等了再試還是不行，等一下再按一次。'],
    quota: ['額度不夠了', '已經做好的結果都留著。補了額度再跑這一項。'],
    perm: ['這把金鑰沒有開這個功能的權限', '到 ElevenLabs → API Keys，把這把金鑰的「%s」打開，再跑一次。'],
    auth: ['金鑰被拒絕了', '可能填錯了或已經刪掉。到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」重新連接 ElevenLabs。'],
    plan: ['你的方案不能用這個功能', '已經記在結果摘要裡：按「結果摘要」複製，貼回給 Claude 就好。'],
    path: ['這個功能的網址不對', 'ElevenLabs 可能改了路徑。已經記在結果摘要裡，貼回給 Claude 就好。'],
    toobig: ['檔案太大', 'ElevenLabs 不收這麼大的檔案。照實記下來。'],
    invalid: ['ElevenLabs 不接受這個請求', '它回的原因已經記在結果摘要裡，貼回給 Claude 就好。'],
    rejected: ['ElevenLabs 擋下了這次作曲', '這裡用的都是原創歌詞；它回的原因照實記下來。'],
    server: ['ElevenLabs 那邊出錯了', '這一步可能已經扣了 credits。要不要再跑一次由你決定（可能再扣一次）。'],
    network: ['連不上 ElevenLabs', '檢查網路；如果一直這樣，可能是瀏覽器擋了這個請求。'],
    'auth?': ['ElevenLabs 拒絕了這個請求', '可能是金鑰被拒絕，也可能是這把金鑰沒開這個功能的權限；剛剛想分辨的時候也沒連上。等一下再跑一次，它會再分辨一次。'],
    timeout: ['等太久了', '超過時限還沒回來，先停在這裡。這一步可能已經扣了 credits。'],
    cancelled: ['已經停了', '已經送出的那一步，ElevenLabs 那邊可能照樣做完、照樣扣 credits。'],
    nokey: ['這台裝置還沒存 ElevenLabs 金鑰', '到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接 ElevenLabs 再回來。'],
    novoice: ['這個角色沒有 ElevenLabs 的聲音', '到「語音」幫角色選 ElevenLabs、填好 Voice ID。'],
    nohost: ['要在餘溫裡打開', '從餘溫的「我的 → 通知與聲音 → 聲音與通話 → 唱歌」裡的「試唱實驗」打開這一頁。'],
    notaudio: ['回來的不是音訊', '大小或格式不對（只有幾 KB 的通常是錯誤訊息），照實記下來。'],
    notzip: ['回來的不是分好的音軌', '它回的格式照實記下來。'],
    unzip: ['分好的音軌打不開', '這台裝置解不開這個 ZIP（或檔案壞了），照實記下來。'],
    nodecode: ['這個音檔解不開', '照實記下來。'],
    lowcredit: ['額度不夠，沒有跑', '這一項約 %s credits，你只剩 %s。補了額度再跑。'],
    mic: ['沒拿到麥克風', '到 iPhone 的「設定」允許這個瀏覽器使用麥克風，再錄一次。'],
    other: ['出了沒預料到的錯', '已經記在結果摘要裡：按「結果摘要」複製，貼回給 Claude 就好。'],
  };

  // ---------- 額度（免費） ----------
  async function credits(signal) {
    let late = false;
    const ac = new AbortController(), tm = setTimeout(() => { late = true; ac.abort(); }, TL ? Math.min(TL, 20000) : 20000);
    const sig = ac.signal;
    if (signal) signal.addEventListener('abort', () => ac.abort());
    try {
      const c = await credits0(sig);
      if (!c.ok && c.code === 'cancelled' && late) { c.code = 'timeout'; c.reason = '超過 20 秒'; }
      return c;
    } finally { clearTimeout(tm); }
  }
  async function credits0(sig) {
    let r = await call('sub', { signal: sig }), sub = null, src = '/v1/user/subscription';
    logReq('額度', r, '讀額度（/v1/user/subscription）');
    if (r.ok && r.json) sub = r.json;
    else if (r.lab !== 'cancelled') {
      const u = await call('user', { signal: sig });
      logReq('額度', u, '讀額度（/v1/user）');
      if (u.ok && u.json && u.json.subscription) { sub = u.json.subscription; src = '/v1/user'; }
      else if (u.status === 401 && r.status !== 401) r = u;
    }
    if (!sub) {
      // 兩個都讀不到：401 認不出原因時不亂猜是金鑰錯還是沒權限（兩個端點都要 User 權限），照實說兩種可能
      const k = classify(r);
      return { ok: false, code: k.code, status: r.status, reason: k.reason || '', perm: 'user_read', at: Date.now() };
    }
    const used = +sub.character_count, limit = +sub.character_limit, ext = sub.max_credit_limit_extension;
    if (!isFinite(used) || !isFinite(limit)) return { ok: false, code: 'other', status: r.status, reason: '欄位不對', at: Date.now() };
    const enabled = ext === 'unlimited' || (+ext > 0) || (ext == null && sub.allowed_to_extend_character_limit === true);
    let cur = sub.current_overage;
    if (cur && typeof cur === 'object') cur = cur.amount != null ? cur.amount + (cur.currency ? ' ' + cur.currency : '') : JSON.stringify(cur).slice(0, 60);
    return { ok: true, used, limit, remaining: Math.max(0, limit - used), over: { enabled, cap: ext == null ? null : ext, current: cur == null ? null : cur }, reset: +sub.next_character_count_reset_unix || 0, tier: String(sub.tier || ''), src, at: Date.now() };
  }

  // ---------- 一個請求：逾時、429 退避、401 分辨 ----------
  function stop(code, extra) { const e = new Error(code); e.code = code; return Object.assign(e, extra || {}); }
  async function req(x, label, op, o, limit) {
    let wait = 5000, attempt = 0;
    const t0 = Date.now();
    limit = TL || limit || 180000;
    for (;;) {
      attempt++;
      if (x.ac.signal.aborted) throw stop('cancelled');
      const rc = new AbortController(), onAbort = () => rc.abort();
      x.ac.signal.addEventListener('abort', onAbort);
      let timedOut = false;
      const tm = setTimeout(() => { timedOut = true; rc.abort(); }, Math.max(2000, limit - (Date.now() - t0)));
      x.sending(label, attempt, o.upBytes || 0);
      const r = await call(op, Object.assign({}, o, { signal: rc.signal }));
      clearTimeout(tm);
      x.ac.signal.removeEventListener('abort', onAbort);
      x.sending(null);
      if (timedOut) { r.ok = false; r.lab = 'timeout'; }
      logReq(x.id, r, label, attempt);
      if (r.ok) return r;
      if (timedOut) throw stop('timeout', { r, min: Math.round(limit / 60000) });
      let k = classify(r);
      if (k.code === 'busy') {
        let ms = (/^\d+(\.\d+)?$/.test(r.retryAfter) ? Math.min(60, +r.retryAfter) * 1000 : wait * (0.8 + Math.random() * 0.4)) * TS;
        wait = Math.min(60000, wait * 2);
        if (Date.now() - t0 + ms > limit) throw stop('busy', { r, k });
        await x.countdown(ms, attempt + 1);
        continue;
      }
      if (k.code === 'auth?') {
        const u = await call('user', { signal: x.ac.signal });
        logReq(x.id, u, '分辨金鑰（/v1/user，免費）');
        // /v1/user 讀得到：金鑰是好的，是這個功能沒權限。/v1/user 自己也 401：金鑰被拒。
        // 斷線、逾時、5xx：分辨不出來，維持「兩種可能」，不叫她去換一把可能是好的金鑰
        const uk = u.ok ? null : classify(u);
        k = u.ok ? { code: 'perm', perm: PERM_OF[op] || '', reason: k.reason, guess: true }
          : (u.status === 401 || u.status === 403) && uk.code !== 'quota' ? (uk.code === 'perm' ? { code: 'perm', perm: PERM_OF[op] || '', reason: k.reason, guess: true } : { code: 'auth', reason: k.reason })
          : { code: 'auth?', reason: k.reason, check: u.lab || String(u.status || '') };
      }
      throw stop(k.code, { r, k });
    }
  }
  function logReq(exp, r, label, attempt) {
    const d = detailOf(r);
    const e = { exp, label, op: r.op, path: r.path || '', st: r.status, ok: !!r.ok, lab: r.lab || '', ms: Math.round(r.total || 0), head: Math.round(r.head || 0), upMs: r.upMs || 0,
      up: r.up || 0, down: r.down || 0, ct: (r.ct || '').slice(0, 60), req: r.reqId || '', hist: r.histId || '', cost: r.cost || '', att: attempt || 1, at: r.at || Date.now() };
    if (!r.ok) { e.reason = d.status || r.lab || ''; e.body = mask((r.text || r.detail || '').slice(0, 320)); }
    S.log.push(e);
    const R = S.runs[exp];
    if (R) { R.steps = R.steps || []; R.steps.push(e); }
    save();
  }

  // ---------- 音訊小工具 ----------
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const AC = window.AudioContext || window.webkitAudioContext;
  async function decode(blob, rate) {
    const ab = await blob.arrayBuffer();
    const oc = new OAC(1, 1, rate || 44100);
    return await new Promise((res, rej) => { const p = oc.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
  }
  async function durOf(blob) { try { return (await decode(blob, 16000)).duration; } catch (e) { return null; } }
  function wav(chans, rate) {
    const n = chans[0].length, ch = chans.length, buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
    return new Blob([buf], { type: 'audio/wav' });
  }
  async function firstSec(blob, sec) {            // 我們自己做的 WAV：讀表頭、截前 N 秒
    const u8 = new Uint8Array(await blob.arrayBuffer()), v = new DataView(u8.buffer);
    const rate = v.getUint32(24, true), ch = v.getUint16(22, true), bytes = Math.min(u8.length - 44, Math.floor(sec * rate) * ch * 2);
    const out = new Uint8Array(44 + bytes); out.set(u8.subarray(0, 44 + bytes));
    const ov = new DataView(out.buffer); ov.setUint32(4, 36 + bytes, true); ov.setUint32(40, bytes, true);
    return new Blob([out], { type: 'audio/wav' });
  }
  async function pcm16k(blob, sec) {             // 16 kHz、單聲道、16-bit little-endian，沒有表頭（file_format=pcm_s16le_16）
    const buf = await decode(blob, 16000), d = buf.getChannelData(0), n = Math.min(d.length, Math.floor(sec * 16000));
    const out = new DataView(new ArrayBuffer(n * 2));
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, d[i])); out.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
    return { blob: new Blob([out.buffer], { type: 'application/octet-stream' }), sec: n / 16000 };
  }
  function b64blob(b64, type) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type });
  }
  const hex = (u8) => Array.from(u8).map((b) => b.toString(16).padStart(2, '0')).join(' ');
  function asAudio(r, min) {
    const b = r.blob;
    if (!b || b.size < (min || 8000) || !/audio|mpeg|octet/i.test(b.type || r.ct || '')) throw stop('notaudio', { r, got: { ct: r.ct, size: b ? b.size : 0 } });
    return b.type && /audio/.test(b.type) ? b : new Blob([b], { type: 'audio/mpeg' });
  }

  // ZIP（讀中央目錄；store 或 deflate，deflate 用 DecompressionStream('deflate-raw')）
  async function inflateRaw(u8) {
    if (typeof DecompressionStream !== 'function') throw new Error('這台沒有 DecompressionStream');
    const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function unzip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('找不到 ZIP 的目錄');
    const n = v.getUint16(e + 10, true), td = new TextDecoder();
    let p = v.getUint32(e + 16, true);
    const out = [];
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP 目錄壞了');
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lho = v.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (/\/$/.test(name) || /^__MACOSX\//.test(name)) continue;
      if (v.getUint32(lho, true) !== 0x04034b50) throw new Error('ZIP 檔頭壞了');
      const start = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true);
      const raw = u8.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8) data = await inflateRaw(raw);
      else throw new Error('ZIP 壓縮方式 ' + method + ' 不支援');
      out.push({ name, method, size: usize, data });
    }
    return out;
  }
  const mimeOf = (name) => /\.wav$/i.test(name) ? 'audio/wav' : /\.(m4a|mp4|aac)$/i.test(name) ? 'audio/mp4' : /\.flac$/i.test(name) ? 'audio/flac' : /\.(ogg|opus)$/i.test(name) ? 'audio/ogg' : 'audio/mpeg';
  function pickStems(files) {
    const au = files.filter((f) => /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(f.name) || f.data.length > 4000);
    const NOT = /no[ _-]?vocal|non[ _-]?vocal|without|minus|instrument|accomp|backing|karaoke|music_only|伴奏/i;
    const voc = au.filter((f) => /vocal|voice|vox|人聲/i.test(f.name) && !NOT.test(f.name));
    const inst = au.filter((f) => voc.indexOf(f) < 0);
    if (voc.length === 1 && inst.length >= 1) return { voc: voc[0], inst: inst[0], sure: true, all: au };
    return { voc: null, inst: null, sure: false, all: au };
  }

  // multipart（/v1/music/detailed：一段 JSON＋一段音訊）
  function idxOf(u8, pat, from) {
    outer: for (let i = from || 0; i <= u8.length - pat.length; i++) {
      if (u8[i] !== pat[0]) continue;
      for (let j = 1; j < pat.length; j++) if (u8[i + j] !== pat[j]) continue outer;
      return i;
    }
    return -1;
  }
  function multipart(u8, ct) {
    const te = new TextEncoder(), td = new TextDecoder();
    let bd = ((ct || '').match(/boundary="?([^";\s]+)"?/i) || [])[1];
    if (!bd) { let i = 0; while (i < u8.length && u8[i] !== 10) i++; const line = td.decode(u8.subarray(0, i)).trim(); if (line.indexOf('--') === 0) bd = line.slice(2); }
    if (!bd) throw new Error('沒有 boundary');
    const dl = te.encode('--' + bd), parts = [];
    let p = idxOf(u8, dl, 0);
    while (p >= 0) {
      let s = p + dl.length;
      if (u8[s] === 45 && u8[s + 1] === 45) break;
      if (u8[s] === 13) s++; if (u8[s] === 10) s++;
      const nx = idxOf(u8, dl, s);
      if (nx < 0) break;
      let he = idxOf(u8, te.encode('\r\n\r\n'), s), hl = 4;
      if (he < 0 || he > nx) { he = idxOf(u8, te.encode('\n\n'), s); hl = 2; }
      if (he < 0 || he > nx) { p = nx; continue; }
      const head = {};
      td.decode(u8.subarray(s, he)).split(/\r?\n/).forEach((ln) => { const m = ln.match(/^([^:]+):\s*(.*)$/); if (m) head[m[1].toLowerCase()] = m[2]; });
      let end = nx;
      if (u8[end - 1] === 10) end--; if (u8[end - 1] === 13) end--;
      parts.push({ head, body: u8.subarray(he + hl, end) });
      p = nx;
    }
    return parts;
  }

  // MP3 接長（E2L）：拿掉 ID3 與 Xing/Info 檔頭，同一首接 N 次
  function stripId3(u8) {
    let s = 0, e = u8.length;
    if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) s = 10 + (((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f)) + ((u8[5] & 0x10) ? 10 : 0);
    if (e - s > 128 && u8[e - 128] === 0x54 && u8[e - 127] === 0x41 && u8[e - 126] === 0x47) e -= 128;
    return u8.subarray(s, e);
  }
  function frameLen(u8, i) {
    if (u8[i] !== 0xFF || (u8[i + 1] & 0xE0) !== 0xE0) return 0;
    const ver = (u8[i + 1] >> 3) & 3, layer = (u8[i + 1] >> 1) & 3, bri = u8[i + 2] >> 4, sri = (u8[i + 2] >> 2) & 3, pad = (u8[i + 2] >> 1) & 1;
    if (layer !== 1 || bri === 0 || bri === 15 || sri === 3 || ver === 1) return 0;
    const V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
    const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
    return Math.floor((ver === 3 ? 144 : 72) * (ver === 3 ? V1 : V2)[bri] * 1000 / SR[ver][sri]) + pad;
  }
  function loopMp3(u8, times) {
    let body = stripId3(u8);
    const n = frameLen(body, 0);
    if (n) { const t = String.fromCharCode.apply(null, Array.from(body.subarray(0, Math.min(n, 220)))); if (/Xing|Info|VBRI/.test(t)) body = body.subarray(n); }
    const parts = [];
    for (let i = 0; i < times; i++) parts.push(body);
    return new Blob(parts, { type: 'audio/mpeg' });
  }

  // AAC（iOS 26 起才有 AudioEncoder）：原始 AAC 幀前面自己加 7 位元組的 ADTS 檔頭
  const SFI = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  function adtsHeader(len, sfi, ch) {
    const L = len + 7;
    return new Uint8Array([0xFF, 0xF1, (1 << 6) | (sfi << 2) | (ch >> 2), ((ch & 3) << 6) | ((L >> 11) & 3), (L >> 3) & 0xFF, ((L & 7) << 5) | 0x1F, 0xFC]);
  }
  async function aacSupport() {
    if (typeof AudioEncoder !== 'function') return { sup: false, why: '沒有 AudioEncoder' };
    try { const s = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2, bitrate: 160000 }); return { sup: !!(s && s.supported), why: s && s.supported ? '' : '不支援 mp4a.40.2' }; }
    catch (e) { return { sup: false, why: String(e && e.name || e) }; }
  }
  async function encodeAAC(buf) {
    const sr = buf.sampleRate, ch = Math.min(2, buf.numberOfChannels), frames = [];
    let err = null;
    const enc = new AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); frames.push(b); }, error: (e) => { err = e; } });
    enc.configure({ codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: ch, bitrate: 160000 });
    const N = 4096;
    for (let i = 0; i < buf.length; i += N) {
      const n = Math.min(N, buf.length - i), data = new Float32Array(n * ch);
      for (let c = 0; c < ch; c++) data.set(buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)).subarray(i, i + n), c * n);
      enc.encode(new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i / sr * 1e6), data }));
    }
    await enc.flush(); enc.close();
    if (err) throw err;
    const sfi = SFI.indexOf(sr);
    if (sfi < 0) throw new Error('取樣率 ' + sr + ' 不能寫 ADTS');
    const parts = [];
    frames.forEach((f) => { if (f[0] === 0xFF && (f[1] & 0xF0) === 0xF0) parts.push(f); else parts.push(adtsHeader(f.length, sfi, ch), f); });
    return new Blob(parts, { type: 'audio/aac' });
  }
  function tone(sec, rate, hz) {
    const n = Math.floor(sec * rate), d = new Float32Array(n);
    for (let i = 0; i < n; i++) { const env = Math.min(1, i / (rate * 0.03), (n - i) / (rate * 0.06)); d[i] = Math.sin(2 * Math.PI * hz * i / rate) * 0.3 * env; }
    return d;
  }
  function canPlay(blob) {
    return new Promise((res) => {
      const a = new Audio(), u = URL.createObjectURL(blob);
      let done = false;
      const fin = (ok, why) => { if (done) return; done = true; try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } res({ ok, dur: ok ? +(+a.duration).toFixed(2) : null, why: why || '' }); };
      a.preload = 'metadata';
      a.onloadedmetadata = () => fin(isFinite(a.duration) && a.duration > 0, isFinite(a.duration) ? '' : '長度讀不出來');
      a.onerror = () => fin(false, '播放器說不行（錯誤碼 ' + (a.error ? a.error.code : '?') + '）');
      setTimeout(() => fin(false, '等了 5 秒沒反應'), 5000);
      a.src = u;
    });
  }

  // 音高（粗估）：16 kHz 解碼 → 降成 8 kHz → 每 20 ms 用 YIN 找基頻 → 兩條曲線（音分）在 ±200 ms 內找最像的位移，算相關係數
  async function f0(blob) {
    const buf = await decode(blob, 16000), d16 = buf.getChannelData(0), n = Math.floor(d16.length / 2), x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = (d16[2 * i] + d16[2 * i + 1]) * 0.5;
    const SR = 8000, WIN = 256, HOP = 160, TMIN = 8, TMAX = 100, out = [], rms = [];
    const dif = new Float32Array(TMAX + 1);
    for (let s = 0, k = 0; s + WIN + TMAX < n; s += HOP, k++) {
      let e = 0;
      for (let i = 0; i < WIN; i++) e += x[s + i] * x[s + i];
      rms.push(Math.sqrt(e / WIN));
      let run = 0, best = -1;
      dif[0] = 1;
      for (let t = 1; t <= TMAX; t++) {
        let sum = 0;
        for (let i = 0; i < WIN; i++) { const q = x[s + i] - x[s + i + t]; sum += q * q; }
        run += sum; dif[t] = run ? sum * t / run : 1;
        if (t >= TMIN && best < 0 && dif[t] < 0.18) { while (t + 1 <= TMAX) { let s2 = 0; for (let i = 0; i < WIN; i++) { const q = x[s + i] - x[s + i + t + 1]; s2 += q * q; } const nd = (run + s2) ? s2 * (t + 1) / (run + s2) : 1; if (nd < dif[t]) { run += s2; t++; dif[t] = nd; } else break; } best = t; break; }
      }
      out.push(best > 0 ? 1200 * Math.log2(SR / best / 55) : NaN);
      if (k % 120 === 119) await sleep(0);
    }
    const mx = rms.reduce((a, b) => Math.max(a, b), 0);
    return out.map((c, i) => (rms[i] > mx * 0.08 ? c : NaN));
  }
  function corrAt(a, b, lag) {
    const xs = [], ys = [];
    for (let i = 0; i < a.length; i++) { const j = i + lag; if (j < 0 || j >= b.length) continue; if (isFinite(a[i]) && isFinite(b[j])) { xs.push(a[i]); ys.push(b[j]); } }
    if (xs.length < 30) return { r: null, n: xs.length };
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < xs.length; i++) { const p = xs[i] - mx, q = ys[i] - my; sxy += p * q; sxx += p * p; syy += q * q; }
    return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : null, n: xs.length };
  }
  async function pitchMatch(aBlob, bBlob) {
    try {
      const a = await f0(aBlob), b = await f0(bBlob);
      let best = { r: null, n: 0, lag: 0 };
      for (let lag = -10; lag <= 10; lag++) { const c = corrAt(a, b, lag); if (c.r != null && (best.r == null || c.r > best.r)) best = { r: c.r, n: c.n, lag }; }
      const va = a.filter(isFinite).length, vb = b.filter(isFinite).length;
      return { r: best.r == null ? null : +best.r.toFixed(2), lagMs: best.lag * 20, n: best.n, va, vb };
    } catch (e) { return { r: null, err: String(e && e.message || e).slice(0, 80) }; }
  }

  // ---------- 裝置：音訊模式、螢幕常亮 ----------
  const sessions = () => { const s = []; try { if (navigator.audioSession) s.push(navigator.audioSession); } catch (e) { /* 略過 */ } try { if (TOP !== window && TOP.navigator.audioSession) s.push(TOP.navigator.audioSession); } catch (e) { /* 略過 */ } return s; };
  function setSess(type) { sessions().forEach((s) => { try { s.type = type; } catch (e) { /* 不支援 */ } }); }
  const OST = () => { try { return TOP.WarmthOST || null; } catch (e) { return null; } };
  function duck(on) { try { const o = OST(); if (o && o.duck) o.duck('rec', !!on, 0); } catch (e) { /* 略過 */ } }
  function duckPlay(on) { try { const o = OST(); if (o && o.duck) o.duck('lab', !!on, 0); } catch (e) { /* 略過 */ } }
  const wake = {
    s: null, want: false,
    async hold() {
      this.want = true;
      if (this.s) return true;
      for (const n of [navigator, TOP.navigator]) {
        try { if (n && n.wakeLock) { this.s = await n.wakeLock.request('screen'); this.s.addEventListener('release', () => { this.s = null; }); return true; } } catch (e) { this.err = e && e.name; }
      }
      return false;
    },
    release() { this.want = false; try { if (this.s) this.s.release(); } catch (e) { /* 略過 */ } this.s = null; },
  };
  function uaInfo() {
    const ua = navigator.userAgent || '';
    let ios = '';
    const m = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))? like Mac OS X/);
    if (m) ios = m.slice(1).filter(Boolean).join('.');
    const desk = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
    if (!ios && desk) { const v = ua.match(/Version\/(\d+(?:\.\d+)*)/); if (v) ios = v[1] + '（由 Safari 版本推得）'; }
    const dev = /iPad/.test(ua) || desk ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : '電腦';
    const br = /CriOS/.test(ua) ? 'Chrome（iOS）' : /EdgiOS/.test(ua) ? 'Edge（iOS）' : /FxiOS/.test(ua) ? 'Firefox（iOS）' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Version\/[\d.]+.*Safari/.test(ua) ? 'Safari' : '其他';
    let standalone = false;
    try { standalone = TOP.navigator.standalone === true || TOP.matchMedia('(display-mode: standalone)').matches; } catch (e) { /* 略過 */ }
    return { ios: ios || '（讀不出來）', dev, br, standalone, ua: ua.slice(0, 240) };
  }

  // ---------- 歌詞（原創，示範用） ----------
  const LYR = { v: ['月光停在窗邊', '把今天輕輕收好'], c: ['你閉上眼睛的時候', '我還在這裡'] };

  // ---------- 實驗 ----------
  const ORDER = ['E0', 'E1', 'E2', 'E2c', 'E2L', 'E3', 'E3b', 'E3c', 'E3d', 'E4', 'E5'];
  const MUST = ['E0', 'E1', 'E2', 'E3', 'E3b', 'E3c', 'E3d', 'E4', 'E5'];
  const run = (id) => S.runs[id] || {};
  const dat = (id) => run(id).data || {};
  const secOf = (key, d) => { const f = (S.files || {})[key]; return f && f.sec ? f.sec : d; };
  const vcCost = (sec) => Math.round(sec * 1000 / 60);
  // E3 的第一版（降噪關）已經付過錢、做好了，而且用的是同一份 E2 人聲：重跑只補缺的那一版
  const srcAt = (key) => ((S.files || {})[key] || {}).at || 0;
  const e3Half = () => { const R = run('E3'), d = R.data || {}; return R.st !== 'done' && R.st !== 'run' && !!d.off && !d.on && has('E3.off') && !!d.src && d.src === srcAt('E2.vocals'); };
  const EX = {
    E0: { t: '裝置檢查', note: '免費',
      what: '看這台 iPhone／iPad 的版本與聲音能力：音訊模式、延遲、AudioWorklet、能不能存成 AAC、螢幕常亮、儲存空間。最後請你把側邊的靜音鍵切到靜音，聽聽看還有沒有聲音。',
      logs: '每一項的結果，iOS 版本會自動記下來。', est: () => 0, needs: () => '' },
    E1: { t: '作曲 20 秒',
      what: '用 ElevenLabs Music 做一首 20 秒的原創歌，人聲的男女跟 TA 一樣（music_v2_5、prompt 模式）。後面的分離和換聲都用這首。',
      logs: '狀態碼、延遲、檔案大小、秒數、前後額度差。', est: () => 300,
      needs: () => !S.cast.g ? '先在上面選 TA 的人聲是男聲還是女聲' : '' },
    E2: { t: '分離人聲',
      what: '把 E1 這首送去分離（stem-separation，two_stems_v1），拿回人聲和伴奏兩軌。',
      logs: '回來的格式、ZIP 裡的檔名、每軌秒數、上傳大小、延遲、額度差。', est: () => Math.round(secOf('E1.song', 20) * 7.5),
      needs: () => !has('E1.song') ? '先做 E1' : '' },
    E2c: { t: 'AAC 也能分離嗎', opt: 1,
      what: '選做：E1 在這台先轉成 AAC（ADTS）再送去分離，看 ElevenLabs 收不收。之後大檔要轉小，靠的就是它。',
      logs: '收不收、回的格式與錯誤。', est: () => Math.round(secOf('E1.song', 20) * 7.5),
      needs: () => !has('E1.song') ? '先做 E1' : !S.dev ? '先做 E0（要先知道這台能不能編 AAC）' : !(S.dev.aac && S.dev.aac.sup) ? '這台不能編 AAC，不用做' : '' },
    E2L: { t: '3 分鐘長檔', opt: 1,
      what: '選做：把 E1 接成約 3 分鐘送去分離，看長檔要等多久、會不會逾時、手機會不會斷線。比較貴，要你同意才做。',
      logs: '上傳大小、延遲、有沒有逾時或斷線、額度差。', est: () => 1350, needs: () => !has('E1.song') ? '先做 E1' : '' },
    E3: { t: 'TA 換聲（AI 歌手）',
      what: '把 E2 的人聲直接送去換聲（Voice Changer），用 TA 的聲音唱。做兩版：去背景雜音關、開。這一項最關鍵：聽聽 TA 是在唱，還是在念。',
      logs: '用的是新路徑還是舊路徑、延遲、音高相關（粗估）、你的評分。', est: () => vcCost(secOf('E2.vocals', 20)) * (e3Half() ? 1 : 2),
      needs: () => !S.cast.ta ? '先在上面選 TA' : !has('E2.vocals') ? '先做 E2' : '' },
    E3b: { t: '你清唱給 TA 學',
      what: '用這台清唱 10–15 秒（唱什麼都可以，最好是你熟的旋律），送去換成 TA 的聲音。這是「你唱一句、TA 照著唱」的品質依據。你的錄音會傳到 ElevenLabs，換聲結果會留在你帳號的紀錄裡。',
      logs: '錄音方式、秒數、延遲、音高相關、你的評分。', est: () => vcCost(secOf('E3b.me', 15)),
      needs: () => !S.cast.ta ? '先在上面選 TA' : !has('E3b.me') ? '先錄一段' : '' },
    E3c: { t: '16 kHz 小檔換聲',
      what: '同一段錄音的前 10 秒，改用 16 kHz 單聲道 PCM（pcm_s16le_16）送去換聲。看延遲少多少、音質有沒有掉。',
      logs: '上傳大小、延遲（跟 E3b 比）、你覺得音質有沒有掉。', est: () => vcCost(Math.min(10, secOf('E3b.me', 10))),
      needs: () => !S.cast.ta ? '先在上面選 TA' : !has('E3b.me') ? '先在 E3b 錄一段' : '' },
    E3d: { t: '取消後撿回',
      what: '同一段的前 10 秒再送一次，送出 1 秒後故意取消，等 30 秒，再去你的 ElevenLabs 紀錄找：有沒有扣錢、找不找得到、下載得回來嗎。被取消的那次可能照樣扣錢（0–170 credits）。',
      logs: '取消時的狀態、紀錄裡找到幾筆、那一筆扣了多少、下載得回來嗎（要金鑰開「讀取紀錄」權限）。', est: () => vcCost(Math.min(10, secOf('E3b.me', 10))),
      needs: () => !S.cast.ta ? '先在上面選 TA' : !has('E3b.me') ? '先在 E3b 錄一段' : '' },
    E4: { t: '兩人清唱對唱',
      what: '用 Text to Dialogue（eleven_v3）讓 TA 和搭檔各唱兩句 [sings]，沒有伴奏。先帶 language_code: zh，ElevenLabs 不收就拿掉再送。',
      logs: '每段是誰唱、language_code 收不收、你的評分。', est: () => 300,
      needs: () => !S.cast.ta ? '先在上面選 TA' : !S.cast.tb ? '先選對唱的搭檔' : '' },
    E5: { t: 'AI 歌手對唱 30 秒',
      what: '用 Music 的作曲計畫做 30 秒對唱：男聲一段、女聲一段、一起唱一段。直接打 /v1/music/detailed 拿逐字時間（E5b 併在這裡）；不行就改打 /v1/music，並記下原因。',
      logs: '有沒有換人唱（你判斷）、有沒有拿到逐字時間、額度差（和 E1 比，看 detailed 會不會比較貴）。', est: () => 450, needs: () => '' },
  };
  const OUT = {
    E0: { ab: [['E0.aac', 'AAC 測試音']] },
    E1: { ab: [['E1.song', 'E1 原曲']], rate: [['E1.song', '這首歌', '']] },
    E2: { ab: [['E1.song', '原曲'], ['E2.vocals', '人聲'], ['E2.inst', '伴奏']], rate: [['E2.vocals', '分出來的人聲乾不乾淨', '']] },
    E2c: { ab: [['E2.vocals', 'MP3 分的'], ['E2c.vocals', 'AAC 分的']], rate: [['E2c.vocals', 'AAC 分出來的人聲', '']] },
    E2L: { ab: [['E2.vocals', '20 秒的'], ['E2L.vocals', '長檔的人聲']], rate: [['E2L.vocals', '長檔分出來的人聲', '']] },
    E3: { ab: [['E2.vocals', 'AI 歌手'], ['E3.off', 'TA・降噪關'], ['E3.on', 'TA・降噪開']], rate: [['E3.off', 'TA・降噪關', 'sing'], ['E3.on', 'TA・降噪開', 'sing']] },
    E3b: { ab: [['E3b.me', '你的原聲'], ['E3b.ta', 'TA 學的']], rate: [['E3b.ta', 'TA 學你唱', 'sing']] },
    E3c: { ab: [['E3b.ta', '一般檔'], ['E3c.ta', '16 kHz 小檔']], rate: [['E3c.ta', '16 kHz 版的音質', 'q']] },
    E3d: { ab: [['E3d.ta', '從紀錄撿回來的']], rate: [['E3d.ta', '撿回來的這一段', '']] },
    E4: { ab: [['E4.dlg', '兩人清唱']], rate: [['E4.dlg', '兩人清唱', 'sing']] },
    E5: { ab: [['E5.song', 'AI 歌手對唱']], rate: [['E5.song', '有沒有換人唱', 'swap']] },
  };
  // 1 和 5 各代表什麼（數字要貼回來當閘門依據，不寫端點就讀不懂）
  const ENDS = {
    'E1.song': ['不好聽', '很好聽'], 'E2.vocals': ['很髒、混著伴奏', '很乾淨'], 'E2c.vocals': ['很髒、混著伴奏', '很乾淨'], 'E2L.vocals': ['很髒、混著伴奏', '很乾淨'],
    'E3.off': ['完全不像 TA', '就是 TA 在唱'], 'E3.on': ['完全不像 TA', '就是 TA 在唱'], 'E3b.ta': ['完全不像 TA', '就是 TA 在唱'],
    'E3c.ta': ['差很多', '跟一般檔一樣好'], 'E3d.ta': ['很糟', '很好'], 'E4.dlg': ['不能聽', '很好聽'], 'E5.song': ['不能聽', '很好聽'],
  };
  const FEEL = { sing: [['sing', '像在唱'], ['speak', '像在念'], ['off', '走音']], q: [['same', '差不多'], ['worse', '變差了'], ['better', '更好']], swap: [['yes', '有換人'], ['no', '沒換人'], ['unsure', '分不清']] };

  // ---------- 每個實驗做什麼 ----------
  async function vc(x, label, blob, fname, o) {
    const mk = () => { const fd = new FormData(); fd.append('audio', blob, fname); fd.append('model_id', 'eleven_multilingual_sts_v2'); fd.append('file_format', o.fmt || 'other'); fd.append('remove_background_noise', o.noise ? 'true' : 'false'); return fd; };
    const q = { output_format: 'mp3_44100_128' };
    if (S.vc === 'legacy') return req(x, label + '（舊路徑 speech-to-speech）', 'vclegacy', { cid: S.cast.ta, q, form: mk(), upBytes: blob.size }, 180000);
    try { return await req(x, label, 'vc', { cid: S.cast.ta, q, form: mk(), upBytes: blob.size }, 180000); }
    catch (e) {
      if (e.code !== 'path') throw e;
      const r = await req(x, label + '（改打舊路徑 speech-to-speech）', 'vclegacy', { cid: S.cast.ta, q, form: mk(), upBytes: blob.size }, 180000);
      S.vc = 'legacy'; save();
      return r;
    }
  }
  async function stems(x, blob, fname, label, limit) {
    const fd = new FormData();
    fd.append('file', blob, fname);
    fd.append('stem_variation_id', 'two_stems_v1');
    const r = await req(x, label, 'stems', { q: { output_format: 'mp3_44100_128' }, form: fd, upBytes: blob.size }, limit || 360000);
    const u8 = new Uint8Array(await r.blob.arrayBuffer());
    x.data.got = { ct: r.ct, size: u8.length, head: hex(u8.subarray(0, 4)), ms: Math.round(r.total), up: blob.size };
    if (!(u8[0] === 0x50 && u8[1] === 0x4B && u8[2] === 3 && u8[3] === 4)) throw stop('notzip', { r });
    let files;
    try { files = await unzip(u8); } catch (e) { throw stop('unzip', { detail: e.message }); }
    x.data.files = files.map((f) => ({ name: f.name, size: f.size, method: f.method === 8 ? 'deflate' : f.method === 0 ? 'store' : String(f.method) }));
    return files;
  }
  async function storeStems(x, files, prefix) {
    const pk = pickStems(files);
    for (const f of pk.all) { const i = x.data.files.findIndex((g) => g.name === f.name); if (i >= 0) x.data.files[i].sec = await durOf(new Blob([f.data], { type: mimeOf(f.name) })); }
    if (pk.sure) {
      await keep(prefix + '.vocals', new Blob([pk.voc.data], { type: mimeOf(pk.voc.name) })); mark(prefix + '.vocals', { sec: (x.data.files.find((g) => g.name === pk.voc.name) || {}).sec });
      await keep(prefix + '.inst', new Blob([pk.inst.data], { type: mimeOf(pk.inst.name) })); mark(prefix + '.inst', {});
      x.data.voc = pk.voc.name; x.data.inst = pk.inst.name; x.data.sure = true;
      return;
    }
    // 認不出哪一軌是人聲：每一軌都留著，讓她聽了選
    x.data.sure = false; x.data.pick = [];
    for (let i = 0; i < pk.all.length && i < 6; i++) { const k = prefix + '.t' + i; await keep(k, new Blob([pk.all[i].data], { type: mimeOf(pk.all[i].name) })); mark(k, { sec: (x.data.files.find((g) => g.name === pk.all[i].name) || {}).sec }); x.data.pick.push({ key: k, name: pk.all[i].name }); }
  }
  const RUNS = {
    async E0(x, ctx) {
      const d = { at: Date.now() };
      Object.assign(d, uaInfo());
      d.session = sessions().length ? '有（' + (sessions()[0].type || '?') + '）' : '沒有';
      if (ctx) {
        await Promise.race([ctx.resume ? ctx.resume().catch(() => {}) : null, sleep(1500)]);
        d.rate = ctx.sampleRate; d.ctx = ctx.state;
        d.base = typeof ctx.baseLatency === 'number' ? +ctx.baseLatency.toFixed(4) : null;
        d.outL = typeof ctx.outputLatency === 'number' ? +ctx.outputLatency.toFixed(4) : null;
        if (ctx.audioWorklet && window.AudioWorkletNode) { try { await ctx.audioWorklet.addModule('singlab-worklet.js'); d.worklet = '可以'; } catch (e) { d.worklet = '載不起來（' + (e && e.name) + '）'; } }
        else d.worklet = '沒有';
        try { ctx.close(); } catch (e) { /* 略過 */ }
      } else d.worklet = '沒有 AudioContext';
      x.live('檢查 AAC…');
      d.aac = await aacSupport();
      if (d.aac.sup) {
        try {
          const b = OAC ? new OAC(2, 44100, 44100).createBuffer(2, 44100, 44100) : null;
          if (b) { const t = tone(1, 44100, 440); b.copyToChannel(t, 0); b.copyToChannel(t, 1); }
          const blob = await encodeAAC(b);
          await keep('E0.aac', blob); mark('E0.aac', { sec: 1 });
          d.adts = await canPlay(blob); d.adts.size = blob.size;
        } catch (e) { d.adts = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
      }
      try { d.canAac = (new Audio()).canPlayType('audio/aac') || '不行'; } catch (e) { d.canAac = '?'; }
      x.live('檢查螢幕常亮、儲存空間…');
      try { const n = navigator.wakeLock || (TOP.navigator && TOP.navigator.wakeLock); if (!n) d.wake = '沒有'; else { const s = await n.request('screen'); d.wake = '拿得到'; try { await s.release(); } catch (e) { /* 略過 */ } } } catch (e) { d.wake = '拿不到（' + (e && e.name) + '）'; }
      try { if (navigator.storage && navigator.storage.estimate) { const est = await navigator.storage.estimate(); d.store = { used: est.usage, quota: est.quota }; } else d.store = null; } catch (e) { d.store = null; }
      try { d.persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) { d.persisted = null; }
      try { d.mr = window.MediaRecorder ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].filter((t) => MediaRecorder.isTypeSupported(t)).join('、') || '都不行' : '沒有'; } catch (e) { d.mr = '?'; }
      try { d.inflate = typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw'); } catch (e) { d.inflate = false; }
      if (S.cast.ta) {
        x.live('讀 TA 的聲音資訊（免費）…');
        const v = await call('voice', { cid: S.cast.ta });
        logReq('E0', v, '聲音資訊（/v1/voices/…，免費）');
        d.voice = v.ok && v.json ? { category: v.json.category || '', owner: v.json.is_owner, name: String(v.json.name || '').slice(0, 40) } : { err: (v.status || v.lab) + ' ' + classify(v).code };
      }
      d.silent = (S.dev && S.dev.silent) || '';
      if (S.dev && S.dev.silentTry) d.silentTry = S.dev.silentTry;
      S.dev = d;
      x.data = { ok: true };
    },
    async E1(x) {
      const male = S.cast.g === 'm';
      const prompt = 'An original song. Gentle acoustic pop ballad, soft piano and warm nylon guitar, around 80 BPM, intimate and tender. ' +
        (male ? 'Solo male vocal, warm deep voice, gentle, close-mic.' : 'Solo female vocal, soft airy voice, gentle, close-mic.') +
        ' Sung in Mandarin Chinese (Taiwan). Sing exactly these lyrics:\n[Verse]\n' + LYR.v.join('\n') + '\n[Chorus]\n' + LYR.c.join('\n');
      const r = await req(x, '作曲（/v1/music）', 'music', { q: { output_format: 'mp3_44100_128' }, json: { prompt, music_length_ms: 20000, model_id: 'music_v2_5' } }, 360000);
      const blob = asAudio(r, 20000), sec = await durOf(blob);
      await keep('E1.song', blob); mark('E1.song', { sec });
      x.data = { sec, size: blob.size, ct: r.ct, ms: Math.round(r.total), voice: male ? '男聲' : '女聲' };
    },
    async E2(x) {
      const src = await blobOf('E1.song');
      if (!src) throw stop('nodecode', { detail: 'E1 的歌不在這台裝置了' });
      x.data = {};
      const files = await stems(x, src, 'e1.mp3', '分離（/v1/music/stem-separation）');
      await storeStems(x, files, 'E2');
    },
    async E2c(x) {
      const src = await blobOf('E1.song');
      if (!src) throw stop('nodecode', { detail: 'E1 的歌不在這台裝置了' });
      x.data = {};
      x.live('在這台把 E1 轉成 AAC…');
      const buf = await decode(src, 44100), aac = await encodeAAC(buf);
      x.data.aacSize = aac.size;
      const files = await stems(x, aac, 'e1.aac', '分離 AAC（/v1/music/stem-separation）');
      await storeStems(x, files, 'E2c');
    },
    async E2L(x) {
      const src = await blobOf('E1.song');
      if (!src) throw stop('nodecode', { detail: 'E1 的歌不在這台裝置了' });
      const sec = secOf('E1.song', 20), times = Math.max(2, Math.ceil(180 / Math.max(5, sec)));
      const long = loopMp3(new Uint8Array(await src.arrayBuffer()), times);
      x.data = { times, longSec: Math.round(sec * times), longSize: long.size };
      const files = await stems(x, long, 'e1-long.mp3', '分離 3 分鐘（/v1/music/stem-separation）', 480000);
      await storeStems(x, files, 'E2L');
    },
    async E3(x) {
      const voc = await blobOf('E2.vocals');
      if (!voc) throw stop('nodecode', { detail: 'E2 的人聲不在這台裝置了' });
      x.data = { src: srcAt('E2.vocals') };
      let A;
      if (x.reuse && (A = await blobOf('E3.off'))) {
        x.data.off = x.reuse; x.data.reused = true;   // 第一版上次已經付過錢：不再送
        x.live('降噪關那一版上次做好了，只補做降噪開…');
      } else {
        const a = await vc(x, '換聲・降噪關（/v1/voice-changer）', voc, 'vocals.mp3', { noise: false });
        A = asAudio(a, 8000); await keep('E3.off', A); mark('E3.off', { sec: await durOf(A) });
        x.data.off = { ms: Math.round(a.total), size: A.size, path: a.path };
      }
      const b = await vc(x, '換聲・降噪開（/v1/voice-changer）', voc, 'vocals.mp3', { noise: true });
      const B = asAudio(b, 8000); await keep('E3.on', B); mark('E3.on', { sec: await durOf(B) });
      x.data.on = { ms: Math.round(b.total), size: B.size, path: b.path };
      x.live('比較音高（在這台算，不花錢）…');
      if (!x.data.off.pc) x.data.off.pc = await pitchMatch(voc, A);
      x.data.on.pc = await pitchMatch(voc, B);
    },
    async E3b(x) {
      const me = await blobOf('E3b.me');
      if (!me) throw stop('nodecode', { detail: '錄音不在這台裝置了，再錄一次' });
      x.data = { rec: (dat('E3b').rec || null) };
      const r = await vc(x, '換聲・你的清唱（/v1/voice-changer）', me, 'me.wav', { noise: false });
      const A = asAudio(r, 4000); await keep('E3b.ta', A); mark('E3b.ta', { sec: await durOf(A) });
      x.data.ms = Math.round(r.total); x.data.size = me.size; x.data.path = r.path;
      x.live('比較音高（在這台算，不花錢）…');
      x.data.pc = await pitchMatch(me, A);
    },
    async E3c(x) {
      const me = await blobOf('E3b.me');
      if (!me) throw stop('nodecode', { detail: '錄音不在這台裝置了，先在 E3b 再錄一次' });
      x.live('轉成 16 kHz…');
      const p = await pcm16k(me, 10);
      x.data = { sec: +p.sec.toFixed(1), size: p.blob.size };
      const r = await vc(x, '換聲・16 kHz PCM（file_format=pcm_s16le_16）', p.blob, 'me16k.pcm', { noise: false, fmt: 'pcm_s16le_16' });
      const A = asAudio(r, 4000); await keep('E3c.ta', A); mark('E3c.ta', { sec: await durOf(A) });
      x.data.ms = Math.round(r.total); x.data.vs = dat('E3b').ms || null;
    },
    async E3d(x) {
      const me = await blobOf('E3b.me');
      if (!me) throw stop('nodecode', { detail: '錄音不在這台裝置了，先在 E3b 再錄一次' });
      const clip = await firstSec(me, 10);
      x.data = { size: clip.size };
      const fd = new FormData();
      fd.append('audio', clip, 'me10.wav'); fd.append('model_id', 'eleven_multilingual_sts_v2'); fd.append('file_format', 'other'); fd.append('remove_background_noise', 'false');
      const sentAt = Math.floor(Date.now() / 1000), rc = new AbortController(), onAbort = () => rc.abort();
      x.ac.signal.addEventListener('abort', onAbort);
      // 上一次 1 秒內就回來了（沒取消到）：這次 0.3 秒就取消
      const prevD = (x.prev && x.prev.data) || {}, delay = prevD.cancel && prevD.cancel.tooLate ? 300 : 1000;
      x.data.delay = delay;
      const lbl = '換聲（送出 ' + (delay / 1000) + ' 秒後故意取消）';
      x.sending(lbl, 1, clip.size);
      const t = setTimeout(() => rc.abort(), delay);
      const r = await call(S.vc === 'legacy' ? 'vclegacy' : 'vc', { cid: S.cast.ta, q: { output_format: 'mp3_44100_128' }, form: fd, upBytes: clip.size, signal: rc.signal });
      clearTimeout(t); x.sending(null); x.ac.signal.removeEventListener('abort', onAbort);
      logReq('E3d', r, lbl);
      if (x.ac.signal.aborted) throw stop('cancelled');
      x.data.sentAt = sentAt;
      x.data.cancel = { lab: r.lab || '', st: r.status, ms: Math.round(r.total || 0) };
      if (r.ok && r.blob) { x.data.cancel.tooLate = true; x.data.cancel.self = r.histId || ''; await keep('E3d.direct', r.blob); }
      await x.wait(30000 * TS, '等 30 秒，讓 ElevenLabs 那邊做完，再去紀錄找');
      // 時間窗放寬到 60 秒（手機和 ElevenLabs 的時鐘可能差幾秒），再用三件事挑：不是前面實驗已經拿到的那幾筆（回應標頭的 history-item-id）、
      // 時間最接近送出的那一刻、扣的 credits 最接近這段長度（10 秒約 167）
      const h = await req(x, '查換聲紀錄（/v1/history）', 'history', { cid: S.cast.ta, q: { source: 'STS', date_after_unix: sentAt - 60, page_size: 30 } }, 60000);
      const items = (h.json && Array.isArray(h.json.history)) ? h.json.history : [];
      const known = new Set(S.log.map((s) => s.hist).filter(Boolean));
      if (x.data.cancel.self) known.delete(x.data.cancel.self);   // 沒取消到的那一筆是這次自己的，不是前面實驗留下的
      const want = vcCost(Math.min(10, secOf('E3b.me', 10)));
      const charge = (it) => (+it.character_count_change_to || 0) - (+it.character_count_change_from || 0);
      // 紀錄沒有扣款欄位（或是 0）時不拿扣款來篩，只看時間——不確定換聲的紀錄會不會寫扣款，寧可多撿一筆讓她聽
      const cand = items.filter((it) => it.history_item_id && !known.has(it.history_item_id))
        .map((it) => { const ch = charge(it); return { it, dt: (+it.date_unix || 0) - sentAt, dc: ch > 0 ? Math.abs(ch - want) : null }; })
        .filter((c) => Math.abs(c.dt) <= 45 && (c.dc == null || c.dc <= Math.max(40, want * 0.4)))
        .sort((a, b) => (Math.abs(a.dt) + (a.dc || 0) / 20) - (Math.abs(b.dt) + (b.dc || 0) / 20));
      const mine = cand.map((c) => c.it);
      x.data.hist = { total: items.length, known: items.filter((it) => known.has(it.history_item_id)).length, found: mine.length, want, items: cand.slice(0, 3).map((c) => ({ id: String(c.it.history_item_id || '').slice(0, 40), dt: c.dt, charge: charge(c.it), model: c.it.model_id || '', src: c.it.source || '' })) };
      if (mine[0] && mine[0].history_item_id) {
        const a = await req(x, '下載那一筆（/v1/history/…/audio）', 'histaudio', { q: { id: mine[0].history_item_id } }, 60000);
        const A = asAudio(a, 2000); await keep('E3d.ta', A); mark('E3d.ta', { sec: await durOf(A) });
        x.data.recovered = true;
      } else x.data.recovered = false;
      // 換聲在取消之前就回來了：根本沒測到「取消後撿不撿得回來」
      if (x.data.cancel.tooLate) x.data.untested = true;
    },
    async E4(x) {
      const A = S.cast.ta, B = S.cast.tb || S.cast.ta;
      const lines = [[A, '[sings] 月光停在窗邊，把今天輕輕收好'], [B, '[sings] 風把窗簾吹成浪，我數著你的呼吸'], [A, '[sings] 你閉上眼睛的時候'], [B, '[sings] 我還在這裡']];
      const body = { model_id: 'eleven_v3', language_code: 'zh', seed: 123, inputs: lines.map((l) => ({ text: l[1], character_id: l[0] })) };
      x.data = { same: A === B, chars: lines.reduce((s, l) => s + l[1].length, 0) };
      let r;
      try { r = await req(x, '對話清唱（帶 language_code: zh）', 'dialogue', { q: { output_format: 'mp3_44100_128' }, json: body }, 180000); x.data.lang = '收'; }
      catch (e) {
        if (e.code !== 'invalid') throw e;
        x.data.lang = '不收（' + (e.r ? e.r.status : '?') + ' ' + ((e.k && (e.k.msg || e.k.reason)) || '').slice(0, 80) + '）';
        delete body.language_code;
        r = await req(x, '對話清唱（拿掉 language_code 再送）', 'dialogue', { q: { output_format: 'mp3_44100_128' }, json: body }, 180000);
      }
      const j = r.json || {};
      if (!j.audio_base64) throw stop('notaudio', { r });
      const blob = b64blob(j.audio_base64, 'audio/mpeg');
      await keep('E4.dlg', blob); mark('E4.dlg', { sec: await durOf(blob) });
      x.data.segs = (j.voice_segments || []).slice(0, 12).map((s) => ({ who: (+s.dialogue_input_index || 0) % 2 ? 'B' : 'A', i: s.dialogue_input_index, t0: +(+s.start_time_seconds || 0).toFixed(2), t1: +(+s.end_time_seconds || 0).toFixed(2) }));
    },
    async E5(x) {
      const chunks = [
        { text: '[Verse 1]\n窗外的雨停了\n街燈一盞一盞亮', duration_ms: 10000,
          positive_styles: ['intimate acoustic pop duet', '84 BPM', 'C major', 'soft piano, warm nylon guitar', 'male lead vocal only: warm deep baritone, gentle, close-mic', 'sung in Mandarin Chinese (Taiwan)', 'original song', 'great production quality'],
          negative_styles: ['female vocals', 'choir'] },
        { text: '[Verse 2]\n我把傘收進口袋\n想陪你走一段路', duration_ms: 10000,
          positive_styles: ['female lead vocal only: airy light soprano, breathy, gentle', 'sung in Mandarin Chinese (Taiwan)'], negative_styles: ['male vocals', 'choir'], context_adherence: 'high' },
        { text: '[Chorus]\n慢慢走 慢慢說\n今晚的月亮很溫柔', duration_ms: 10000,
          positive_styles: ['male and female vocals singing together in harmony', 'duet chorus'], negative_styles: [] },
      ];
      const body = { model_id: 'music_v2_5', composition_plan: { chunks }, with_timestamps: true };
      x.data = { used: 'detailed' };
      let r;
      try { r = await req(x, '對唱作曲（/v1/music/detailed）', 'detailed', { q: { output_format: 'mp3_44100_128' }, json: body }, 360000); }
      catch (e) {
        if (['path', 'invalid', 'other'].indexOf(e.code) < 0) throw e;
        x.data.used = 'music';
        x.data.detailedFail = ((e.r ? e.r.status : '?') + ' ' + ((e.k && [e.k.reason, e.k.msg].filter(Boolean).join(' ')) || e.code)).slice(0, 160);
        const b2 = { model_id: 'music_v2_5', composition_plan: { chunks } };
        r = await req(x, '對唱作曲（改打 /v1/music）', 'music', { q: { output_format: 'mp3_44100_128' }, json: b2 }, 360000);
      }
      let audio = null, meta = null;
      if (x.data.used === 'detailed') {
        const u8 = new Uint8Array(await r.blob.arrayBuffer());
        let parts = [];
        try { parts = multipart(u8, r.ct); } catch (e) { x.data.parseErr = e.message; }
        x.data.parts = parts.map((p) => (p.head['content-type'] || '?') + ' ' + fmtB(p.body.length));
        const jp = parts.find((p) => /json/i.test(p.head['content-type'] || ''));
        if (jp) { try { meta = JSON.parse(new TextDecoder().decode(jp.body)); } catch (e) { x.data.parseErr = 'JSON：' + e.message; } }
        const ap = parts.find((p) => /audio|octet/i.test(p.head['content-type'] || '') || /filename=/i.test(p.head['content-disposition'] || ''));
        if (ap && ap.body.length > 8000) audio = new Blob([ap.body.slice()], { type: 'audio/mpeg' });
        if (!audio) throw stop('notaudio', { r, got: { ct: r.ct, size: u8.length, parts: x.data.parts } });
      } else audio = asAudio(r, 20000);
      await keep('E5.song', audio); mark('E5.song', { sec: await durOf(audio) });
      const words = (meta && (meta.words_timestamps || meta.wordsTimestamps)) || [];
      x.data.words = words.length;
      x.data.sample = words.slice(0, 8).map((w) => String(w.word || w.text || '') + '@' + ((+(w.start_ms != null ? w.start_ms : w.startMs) || 0) / 1000).toFixed(1));
      if (meta && meta.song_metadata) x.data.song = { title: String(meta.song_metadata.title || '').slice(0, 40), genres: (meta.song_metadata.genres || []).slice(0, 4) };
      x.data.size = audio.size;
    },
  };

  // ---------- 跑一個實驗（整頁一次一個） ----------
  // 共同的前提（不在餘溫裡、後端沒裝、沒存金鑰）先擋，再看各實驗自己的
  function needOf(id) {
    if (!HOST) return '要從餘溫裡打開這一頁';
    if (ready.api === false) return '這一版的餘溫還沒有試唱實驗的後端，重新整理整個 App';
    if (id !== 'E0' && ready.key === false) return '先到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接 ElevenLabs';
    return EX[id].needs();
  }
  let RUN = null;
  function ctxFor(id) {
    const x = { id, ac: new AbortController(), data: {}, cur: null, waitMsg: '' };
    x.live = (msg) => { x.msg = msg; paintLive(); };
    x.sending = (label, attempt, up) => { x.cur = label ? { label, attempt, at: Date.now(), up } : null; x.waitMsg = ''; paintLive(); };
    x.countdown = (ms, next) => x.wait(ms, '排隊中：ElevenLabs 正忙（同時太多請求），', next);
    x.wait = (ms, msg, next) => new Promise((res, rej) => {
      const end = Date.now() + ms;
      const tick = () => {
        if (x.ac.signal.aborted) { clearInterval(iv); rej(stop('cancelled')); return; }
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        x.waitMsg = next ? msg + left + ' 秒後再試（第 ' + next + ' 次）' : msg + '…還有 ' + left + ' 秒';
        paintLive();
        if (Date.now() >= end) { clearInterval(iv); x.waitMsg = ''; res(); }
      };
      const iv = setInterval(tick, 1000);
      x.ac.signal.addEventListener('abort', tick);
      tick();
    });
    return x;
  }
  async function start(id, ctx) {
    if (RUN) { toast('另一個實驗正在跑，一次只做一個'); return; }
    if (REC.on) { toast('先把錄音停下來'); return; }
    const E = EX[id], need = needOf(id);
    if (need) { toast(need); return; }
    const est = E.est();
    const prev = S.runs[id] || {};
    const x = ctxFor(id);
    x.prev = prev;
    if (id === 'E3' && e3Half()) x.reuse = (prev.data || {}).off;
    RUN = x;
    const R = { st: 'run', at: Date.now(), steps: [], data: {}, est };
    if (prev.data && prev.data.rec) R.data.rec = prev.data.rec;
    S.runs[id] = R;
    paintExp(id); paintBar();
    wake.hold();
    tickT = setInterval(paintLive, 1000);
    let gone = false;
    try {
      if (est > 0) {
        x.live('先讀你的剩餘額度（免費）…');
        const c = await credits(x.ac.signal);
        if (x.ac.signal.aborted) throw stop('cancelled');
        if (c.ok) { S.usage = c; if (!S.first) S.first = c; } else S.usage = c;
        paintMeter();
        const go = await gate(id, est, c, x);
        if (!go) { gone = true; S.runs[id] = Object.assign({}, prev, { blocked: x.lowcredit ? { code: 'lowcredit', est, left: c.remaining, at: Date.now() } : x.block || null }); return; }
        R.before = c.ok ? c.used : null;
        x.live('');
      }
      await RUNS[id](x, ctx);
      R.data = Object.assign(R.data || {}, x.data);
      R.st = 'done';
      if (x.reuse) delete S.rate['E3.on']; else clearRates(id);
      staleDown(id);
    } catch (e) {
      R.data = Object.assign(R.data || {}, x.data);
      R.st = e.code === 'cancelled' ? 'cancel' : 'fail';
      R.err = errOf(e);
      if (x.hid) R.err.hid = true;
      // 要錢的請求斷線：看不出它到底送出去了沒，所以只要這一步打過要錢的端點，就照實提醒可能已經扣了
      if (est > 0 && R.err.code === 'network' && R.steps.some((s) => PAID_OPS.indexOf(s.op) >= 0)) R.err.paid = true;
    } finally {
      clearInterval(tickT); tickT = 0;
      RUN = null; wake.release();
      if (!gone) R.end = Date.now();
      save(); paintExp(id); paintBar(); paintList();          // 結果先畫出來，再去讀用了多少
      if (!gone && openId === id) prep(id);
      if (!gone && est > 0) {
        AFTER++;
        try { const c2 = await credits(); if (c2.ok) { S.usage = c2; if (R.before != null) R.used = c2.used - R.before; } } catch (e) { /* 讀不到就不顯示 */ }
        AFTER--;
        save(); paintExp(id); paintBar(); paintList();
        if (openId === id) prep(id);
      }
      paintMeter();
    }
  }
  let tickT = 0, AFTER = 0;
  const PAID_OPS = ['music', 'detailed', 'stems', 'vc', 'vclegacy', 'dialogue'];
  // 上游重做了：下游的結果是用舊的歌做的，A/B 會拿新的原曲比舊的人聲。回到「還沒做」，舊紀錄留一行在摘要裡
  const DOWN = { E1: ['E2', 'E2c', 'E2L', 'E3'], E2: ['E3'] };
  function staleDown(id) {
    (DOWN[id] || []).forEach((d) => {
      const R = S.runs[d];
      if (!R || !R.st || R.st === 'idle') return;
      S.runs[d] = { st: 'idle', stale: { from: id, st: R.st, used: R.used == null ? null : R.used, at: R.end || R.at || Date.now(), n: (R.steps || []).length } };
      ((OUT[d] && OUT[d].ab) || []).forEach((a) => { if (a[0].indexOf(d + '.') === 0) { if (S.files) delete S.files[a[0]]; dropPlayer(a[0]); BL.delete(a[0]); } });
      Object.keys(S.files || {}).forEach((k) => { if (k.indexOf(d + '.') === 0) { delete S.files[k]; dropPlayer(k); BL.delete(k); } });
      clearRates(d);
      staleDown(d);
    });
  }
  function errOf(e) {
    const k = e.k || {}, r = e.r || {};
    const o = { code: e.code || 'other', st: r.status || 0, reason: k.reason || r.lab || '', perm: k.perm || '', guess: !!k.guess, hint: k.hint || '', msg: (k.msg || '').slice(0, 200), detail: String(e.detail || (e.code ? '' : e.message) || '').slice(0, 200), body: mask((r.text || '').slice(0, 300)) };
    if (e.min) o.min = e.min;
    if (e.got) o.got = e.got;
    if (!e.code) o.detail = String(e && e.message || e).slice(0, 200);
    return o;
  }
  async function gate(id, est, c, x) {
    const lbl = '<b class="sl-num">' + fmtN(est) + '</b> credits（估計）';
    if (!c.ok) {
      // 金鑰被拒絕、沒存金鑰：跑了也一定失敗，不送
      if (c.code === 'auth' || c.code === 'nokey') { x.block = { code: c.code, st: c.status || 0, reason: c.reason || '', at: Date.now() }; toast(c.code === 'auth' ? '金鑰被拒絕了，這一項沒有跑' : '還沒存金鑰，這一項沒有跑'); return false; }
      return ask({ title: '讀不到剩多少額度', body: '讀不到你的 ElevenLabs 剩餘額度（' + esc(credWhy(c)) + '）。這一項大約要花 ' + lbl + '，還是要跑嗎？', yes: '還是要跑', no: '先不要' });
    }
    if (est > c.remaining) {
      if (!c.over.enabled) {
        x.lowcredit = true;
        toast('額度不夠，這一項沒有跑');
        return false;
      }
      return ask({ title: '會超過額度、另外收費', body: '你的 ElevenLabs 帳號開了「超出額度照用量收費」。這一項大約 ' + lbl + '，你只剩 <b class="sl-num">' + fmtN(c.remaining) + '</b>，超過的部分 ElevenLabs 會另外收你的錢。', yes: '我知道，繼續', no: '先不要' });
    }
    if (id === 'E2L') return ask({ title: '要做 3 分鐘長檔測試嗎？', body: '這是選做。把 E1 接成約 3 分鐘送去分離，大約要花 ' + lbl + '，你還剩 <b class="sl-num">' + fmtN(c.remaining) + '</b>。', yes: '要做', no: '先不要' });
    if (est > 2000 || est > c.remaining * 0.2) return ask({ title: '這一項比較貴', body: '大約 ' + lbl + '，是你剩下的 ' + Math.round(est / Math.max(1, c.remaining) * 100) + '%。要跑嗎？', yes: '要跑', no: '先不要' });
    return true;
  }
  async function cancelTap() {
    if (!RUN) return;
    const id = RUN.id;
    const music = ['E1', 'E2', 'E2c', 'E2L', 'E5'].indexOf(id) >= 0;
    const ok = await ask({
      title: music ? '這一步已經送出了' : '要停下來嗎？',
      body: music ? '作曲和分離送出之後，取消的話這一步可能還是會扣 credits，而且拿不回來（ElevenLabs 的紀錄裡沒有它們）。' : '這一段已經送出，ElevenLabs 那邊可能照樣做完、照樣扣 credits。換聲的結果之後可以從你的 ElevenLabs 紀錄找回來（E3d 就是在測這件事）。',
      yes: music ? '還是取消' : '停下來', no: music ? '等它做完' : '繼續做', danger: true, safeFirst: true,
    });
    if (ok && RUN && RUN.id === id) RUN.ac.abort();
  }

  // ---------- E3b 錄音 ----------
  let REC = { on: false };
  function recStart() {
    if (REC.on) return;
    if (RUN) { toast('等實驗跑完再錄'); return; }
    // 照專案的 iPhone 規矩，在這一次點擊裡依序：停配樂 → 讓出音訊模式 → play-and-record → 開麥克風
    duck(true);
    try { if (TOP.YWSTT && TOP.YWSTT.prepare) TOP.YWSTT.prepare(); } catch (e) { /* 略過 */ }
    setSess('play-and-record');
    let ac = null;
    try { ac = new AC(); if (ac.resume) ac.resume().catch(() => {}); } catch (e) { recEnd('mic', e); return; }
    REC = { on: true, ac, chunks: [], n: 0, rate: ac.sampleRate, peak: 0, lvl: 0, t0: Date.now(), how: '', why: '' };
    paintRec();
    const md = navigator.mediaDevices;
    const gum = md && md.getUserMedia ? md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }) : Promise.reject(new Error('這個瀏覽器沒有麥克風介面'));
    gum.then(async (stream) => {
      if (!REC.on) { stream.getTracks().forEach((t) => t.stop()); return; }
      REC.stream = stream;
      try { await ac.resume(); } catch (e) { /* 略過 */ }
      const src = ac.createMediaStreamSource(stream), sink = ac.createGain();
      sink.gain.value = 0; sink.connect(ac.destination);
      let ok = false;
      if (ac.audioWorklet && window.AudioWorkletNode) {
        try {
          await ac.audioWorklet.addModule('singlab-worklet.js');
          const node = new AudioWorkletNode(ac, 'singlab-rec', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
          node.port.onmessage = (e) => onPcm(e.data && e.data.pcm);
          src.connect(node); node.connect(sink); REC.node = node; REC.how = 'AudioWorklet'; ok = true;
        } catch (e) { REC.wErr = e && e.name; }
      }
      if (!ok) {
        const sp = ac.createScriptProcessor(4096, 1, 1);
        sp.onaudioprocess = (e) => onPcm(new Float32Array(e.inputBuffer.getChannelData(0)));
        src.connect(sp); sp.connect(sink); REC.node = sp; REC.how = 'ScriptProcessor（AudioWorklet 載不起來' + (REC.wErr ? '：' + REC.wErr : '') + '）';
      }
      REC.src = src; REC.rate = ac.sampleRate; REC.t0 = Date.now(); REC.live = true;
      stream.getAudioTracks().forEach((t) => { t.addEventListener('ended', () => recEnd('interrupted')); t.addEventListener('mute', () => recEnd('interrupted')); });
      ac.onstatechange = () => { if (REC.on && REC.live && ac.state !== 'running') recEnd('interrupted'); };
      REC.timer = setInterval(() => { paintRecTick(); if ((Date.now() - REC.t0) / 1000 >= 15) recEnd('max'); }, 200);
      paintRec();
    }, (e) => recEnd('mic', e));
  }
  function onPcm(f) {
    if (!REC.on || !f || !f.length) return;
    REC.chunks.push(f); REC.n += f.length;
    let e = 0;
    for (let i = 0; i < f.length; i++) e += f[i] * f[i];
    const rms = Math.sqrt(e / f.length);
    REC.lvl = Math.max(rms, REC.lvl * 0.85); REC.peak = Math.max(REC.peak, rms);
  }
  async function recEnd(why, err) {
    if (!REC.on) return;
    const R0 = REC;
    R0.on = false; R0.live = false;
    clearInterval(R0.timer);
    try { if (R0.node && R0.node.port) R0.node.port.postMessage('stop'); } catch (e) { /* 略過 */ }
    try { if (R0.src) R0.src.disconnect(); if (R0.node) R0.node.disconnect(); } catch (e) { /* 略過 */ }
    try { if (R0.stream) R0.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* 略過 */ }
    setSess('auto');
    duck(false);
    try { R0.ac.close(); } catch (e) { /* 略過 */ }
    const R = S.runs.E3b = S.runs.E3b || {};
    if (why === 'mic') {
      R.recErr = { code: 'mic', name: String((err && err.name) || ''), msg: String((err && err.message) || '').slice(0, 120) };
      save(); paintExp('E3b'); return;
    }
    const sec = R0.n / (R0.rate || 48000);
    if (sec < 3) { R.recErr = { code: 'short', sec: +sec.toFixed(1), why }; save(); paintExp('E3b'); toast(why === 'interrupted' ? '被打斷了（可能是來電或 Siri），而且太短，再錄一次' : '太短了，至少唱 3 秒'); return; }
    const n = Math.min(R0.n, Math.floor(15 * R0.rate)), pcm = new Float32Array(n);
    let o = 0;
    for (const c of R0.chunks) { if (o >= n) break; pcm.set(c.subarray(0, Math.min(c.length, n - o)), o); o += c.length; }
    const blob = wav([pcm], R0.rate);
    R.recErr = null;
    await keep('E3b.me', blob); mark('E3b.me', { sec: +(n / R0.rate).toFixed(1) });
    // 換了一段錄音：上一段換聲的結果對不上了，E3b 回到「還沒送」
    const rec = { sec: +(n / R0.rate).toFixed(1), rate: R0.rate, how: R0.how, peak: +R0.peak.toFixed(3), cut: why === 'interrupted' ? '被打斷' : why === 'max' ? '到 15 秒自動停' : '' };
    if (R.st && R.st !== 'idle') { R.prevSt = R.st; }
    R.st = 'idle'; R.err = null; R.data = { rec }; R.steps = []; R.used = null; R.blocked = null;
    if (S.files) delete S.files['E3b.ta'];
    dropPlayer('E3b.ta'); BL.delete('E3b.ta');
    delete S.rate['E3b.ta'];
    save(); paintExp('E3b'); paintBar();
    if (why === 'interrupted') toast('被打斷了（可能是來電或 Siri），錄到的部分留著');
    if (openId === 'E3b') prep('E3b');
  }

  // ---------- E0 的靜音鍵測試 ----------
  function silentTest() {
    duck(true);
    const before = sessions().map((s) => s.type);
    setSess('play-and-record');
    let ac;
    try { ac = new AC(); if (ac.resume) ac.resume().catch(() => {}); } catch (e) { duck(false); toast('這個瀏覽器不能播 Web Audio'); return; }
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.9), ac.sampleRate);
    b.copyToChannel(tone(0.9, ac.sampleRate, 660), 0);
    const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start();
    S.dev = S.dev || {}; S.dev.silentTry = { at: Date.now(), mode: sessions().length ? 'play-and-record' : '（沒有 audioSession）', before: before.join('/') };
    setTimeout(() => { setSess('auto'); duck(false); try { ac.close(); } catch (e) { /* 略過 */ } }, 1400);
    save(); paintExp('E0');
  }

  // ---------- 播放器（一般的 <audio>，A/B 對聽） ----------
  const PL = new Map();          // key → { el, url }
  const SEL = {};                // 每個實驗現在選哪一軌
  let NOW = null;                // 正在播的 { id, key }
  function dropPlayer(key) { const p = PL.get(key); if (!p) return; try { p.el.pause(); p.el.removeAttribute('src'); p.el.load(); URL.revokeObjectURL(p.url); } catch (e) { /* 略過 */ } PL.delete(key); }
  function player(key) {
    let p = PL.get(key);
    if (p) return p;
    const b = BL.get(key);
    if (!b) return null;
    const el = new Audio(), url = URL.createObjectURL(b);
    el.preload = 'auto'; el.src = url;
    p = { el, url };
    PL.set(key, p);
    const upd = () => paintPlay();
    ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach((t) => el.addEventListener(t, upd));
    el.addEventListener('play', () => duckPlay(true));
    el.addEventListener('pause', () => { if (!NOW || PL.get(NOW.key) === p) duckPlay(false); });
    el.addEventListener('ended', () => duckPlay(false));
    return p;
  }
  async function prep(id) {                // 打開卡片時先把音檔讀進記憶體，點播放時才能在同一次點擊裡 play()
    const o = OUT[id];
    if (!o) return;
    const keys = (o.ab || []).map((a) => a[0]).concat((dat(id).pick || []).map((p) => p.key));
    for (const k of keys) if (has(k)) { await blobOf(k); player(k); }
    paintOut(id);
  }
  function avail(id) { return ((OUT[id] && OUT[id].ab) || []).filter((a) => has(a[0]) && BL.has(a[0])); }
  function selKey(id) { const av = avail(id); if (!av.length) return null; const k = SEL[id]; return av.some((a) => a[0] === k) ? k : (av[1] || av[0])[0]; }
  function playTap(id, key) {
    key = key || selKey(id);
    const p = key && player(key);
    if (!p) { toast('這個結果還沒讀進來，再按一次'); return; }
    if (NOW && NOW.key !== key) { const q = PL.get(NOW.key); if (q) q.el.pause(); }
    if (!p.el.paused) { p.el.pause(); return; }
    NOW = { id, key };
    const pr = p.el.play();
    if (pr && pr.catch) pr.catch((e) => { toast(e && e.name === 'NotAllowedError' ? '瀏覽器擋住了播放，再點一次' : '這個音檔播不出來'); });
  }
  function abTap(id, key) {
    const was = NOW && NOW.id === id ? PL.get(NOW.key) : null;
    const playing = !!(was && !was.el.paused), t = was ? was.el.currentTime : 0;
    SEL[id] = key;
    if (was && NOW.key !== key) was.el.pause();
    const p = player(key);
    if (p && playing) {
      try { const d = p.el.duration; p.el.currentTime = isFinite(d) ? Math.min(t, Math.max(0, d - 0.05)) : t; } catch (e) { /* 略過 */ }
      NOW = { id, key };
      const pr = p.el.play(); if (pr && pr.catch) pr.catch(() => {});
    }
    paintOut(id);
  }
  function seek(id, v) {
    const k = selKey(id), p = k && PL.get(k);
    if (!p) return;
    const d = p.el.duration;
    if (isFinite(d) && d > 0) p.el.currentTime = d * v / 1000;
  }
  function stopAll() { PL.forEach((p) => { try { p.el.pause(); } catch (e) { /* 略過 */ } }); duckPlay(false); }

  // ---------- 畫面 ----------
  let CH = [];          // 有 ElevenLabs 聲音的角色
  let openId = null;
  let ready = { key: null, api: null };
  const ICO = {
    idle: '<svg viewBox="0 0 24 24"><circle class="ring" cx="12" cy="12" r="7.5"/></svg>',
    run: '<svg viewBox="0 0 24 24"><path d="M12 4.5a7.5 7.5 0 0 1 7.5 7.5"/></svg>',
    done: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" opacity=".35"/><path d="M8.6 12.3l2.3 2.3 4.6-4.8"/></svg>',
    fail: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" opacity=".35"/><path d="M9.6 9.6l4.8 4.8M14.4 9.6l-4.8 4.8"/></svg>',
    cancel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" opacity=".35"/><path d="M9 12h6"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/></svg>',
  };
  const ST_ZH = { idle: '還沒做', run: '進行中', done: '完成', fail: '沒成功', cancel: '停了' };

  function paintNotes() {
    const el = $('#notes'), out = [];
    if (!HOST) out.push('<div class="sl-note"><b>要在餘溫裡打開。</b>從餘溫的「我的 → 通知與聲音 → 聲音與通話 → 唱歌」，按「試唱實驗」。</div>');
    else if (ready.api === false) out.push('<div class="sl-note"><b>這一版的餘溫還沒有試唱實驗的後端。</b>重新整理整個 App 再進來一次。</div>');
    else if (ready.key === false) out.push('<div class="sl-note"><b>這台裝置還沒存 ElevenLabs 金鑰。</b>先到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」填好金鑰，再回來做實驗。<br><button type="button" class="sl-btn sm" data-act="go-ai">去填金鑰</button></div>');
    if (HOST && ready.api && CH.loaded && !CH.length) out.push('<div class="sl-note"><b>還沒有角色用 ElevenLabs 的聲音。</b>到「語音」幫角色選 ElevenLabs、填好 Voice ID，換聲和對唱才有 TA 的聲音可以用。<br><button type="button" class="sl-btn sm" data-act="go-voice">去語音設定</button></div>');
    el.innerHTML = out.join('');
  }

  // 額度錶：半圓刻度盤＋黃銅指針；指針＝剩餘／上限，黃銅色那一段＝這輪必做實驗大約會用掉的部分
  const CX = 175, CY = 150, RR = 128;
  const pt = (f, r) => [CX - r * Math.cos(Math.PI * f), CY - r * Math.sin(Math.PI * f)];
  function planLeft() { return MUST.filter((id) => run(id).st !== 'done').reduce((s, id) => s + EX[id].est(), 0); }
  function paintMeter() {
    const u = S.usage, el = $('#meter');
    let ticks = '';
    for (let i = 0; i <= 20; i++) { const f = i / 20, mj = i % 5 === 0, a = pt(f, RR - (mj ? 14 : 9)), b = pt(f, RR - 3); ticks += '<line class="tk' + (mj ? ' mj' : '') + '" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>'; }
    const f1 = u && u.ok && u.limit > 0 ? Math.max(0, Math.min(1, u.remaining / u.limit)) : 0;
    const plan = planLeft();
    let band = '';
    if (u && u.ok && u.limit > 0 && plan > 0) {
      const f2 = Math.max(0, (u.remaining - plan) / u.limit), a = pt(f2, RR + 8), b = pt(Math.max(f1, f2 + 0.004), RR + 8);
      band = '<path class="band" d="M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + ' A' + (RR + 8) + ' ' + (RR + 8) + ' 0 0 1 ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1) + '"/>';
    }
    const arcA = pt(0, RR), arcB = pt(1, RR);
    const ang = f1 * 180;
    const nokey = !u && (!HOST || ready.key === false || ready.api === false);
    const read = nokey ? '<b class="na">' + (!HOST ? '要在餘溫裡打開' : ready.api === false ? '後端還沒裝好' : '還沒存金鑰') + '</b><small>剩餘 credits</small>' : !u ? '<b class="na">讀取中…</b><small>剩餘 credits</small>' : u.ok ? '<b>' + fmtN(u.remaining) + '</b><small>剩餘 credits</small>' : '<b class="na">讀不到額度</b><small>' + esc(credWhy(u)) + '</small>';
    el.innerHTML = '<svg class="sl-dial" viewBox="0 0 350 166" role="img" aria-label="' + (u && u.ok ? '剩餘 ' + fmtN(u.remaining) + ' credits，上限 ' + fmtN(u.limit) : '還沒讀到額度') + '">' +
      '<defs><radialGradient id="slFace" cx="50%" cy="100%" r="100%"><stop offset="0" stop-color="#1B2438" stop-opacity=".9"/><stop offset=".7" stop-color="#121A2A" stop-opacity=".75"/><stop offset="1" stop-color="#0D1320" stop-opacity=".2"/></radialGradient></defs>' +
      '<path class="face" d="M' + (CX - RR - 18) + ' ' + CY + ' A' + (RR + 18) + ' ' + (RR + 18) + ' 0 0 1 ' + (CX + RR + 18) + ' ' + CY + ' Z"/>' +
      '<path class="arc" d="M' + arcA[0] + ' ' + arcA[1] + ' A' + RR + ' ' + RR + ' 0 0 1 ' + arcB[0] + ' ' + arcB[1] + '"/>' + band + ticks +
      '<text class="lab" x="' + (CX - RR + 2) + '" y="' + (CY + 14) + '">0</text>' +
      '<text class="lab" x="' + (CX + RR - 2) + '" y="' + (CY + 14) + '" text-anchor="end">' + (u && u.ok ? '上限 ' + fmtN(u.limit) : '上限') + '</text>' +
      '<g class="needle" style="transform:rotate(' + (meterShown ? ang : 0) + 'deg)"><line x1="' + (CX - 10) + '" y1="' + CY + '" x2="' + (CX - RR + 16) + '" y2="' + CY + '"/><path class="tip" d="M' + (CX - RR + 10) + ' ' + CY + ' l9 -2.6 v5.2z"/><circle cx="' + CX + '" cy="' + CY + '" r="6"/></g>' +
      '</svg><div class="sl-read">' + read + '</div>' +
      '<div class="sl-mfoot"><p>' + meterLine(u, plan) + '</p>' + (nokey ? '' : '<button type="button" class="sl-link" data-act="credits">' + (u ? '重新讀取' : '讀取額度') + '</button>') + '</div>';
    if (!meterShown && u && u.ok) {
      meterShown = true;
      const n = $('.needle', el);
      if (reduced()) n.style.transform = 'rotate(' + ang + 'deg)';
      else requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transform = 'rotate(' + ang + 'deg)'; }));
    }
  }
  let meterShown = false;
  function credWhy(u) { return u.code === 'perm' ? '金鑰沒開「User（讀取帳號）」權限' : u.code === 'auth?' ? '金鑰被拒絕，或沒開「User（讀取帳號）」權限' : u.code === 'nokey' ? '還沒存金鑰' : u.code === 'network' ? '連不上 ElevenLabs' : u.code === 'auth' ? '金鑰被拒絕' : u.code === 'timeout' ? '等太久沒回來' : '狀態 ' + (u.status || u.code || '?'); }
  function meterLine(u, plan) {
    if (!u && (!HOST || ready.key === false || ready.api === false)) return '填好金鑰後，每一項開始前都會先讀你的剩餘額度（不花錢）。';
    if (!u) return '開始前先讀你的剩餘額度（不花錢）。';
    if (!u.ok) return '還是可以做實驗，每一項開始前會先問你。';
    const parts = [];
    if (plan > 0) parts.push('黃銅那一段＝還沒做的必做項目約 <em class="sl-num">' + fmtN(plan) + '</em>');
    else parts.push('必做的都做完了');
    if (u.reset) { try { parts.push('<span class="nw">' + new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric' }).format(new Date(u.reset * 1000)) + ' 重置</span>'); } catch (e) { /* 略過 */ } }
    parts.push('<span class="nw">超額付費' + (u.over.enabled ? '<span class="bad">開著</span>' : '關') + '</span>');
    return parts.join('・');
  }

  function paintCast() {
    const el = $('#cast');
    if (!CH.loaded) { el.innerHTML = '<div class="sl-crow"><span>TA</span><p class="sl-tt"><small>讀取角色中…</small></p></div>'; return; }
    const opt = (sel, none) => (none ? '<option value="">' + none + '</option>' : '') + CH.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
    if (!CH.length) { el.innerHTML = '<div class="sl-crow"><span>TA</span><p class="sl-tt"><small>沒有用 ElevenLabs 聲音的角色</small></p></div>'; return; }
    el.innerHTML =
      '<div class="sl-crow"><span id="lbTa">TA 的聲音</span><div class="sl-sel"><select data-in="ta" aria-labelledby="lbTa">' + opt(S.cast.ta, S.cast.ta ? '' : '選一位') + '</select></div></div>' +
      '<div class="sl-crow"><span id="lbG">TA 唱歌時</span><div class="sl-seg" data-wk-capsule="sl-voice" role="group" aria-labelledby="lbG"><button type="button" data-g="m" aria-pressed="' + (S.cast.g === 'm') + '">男聲</button><button type="button" data-g="f" aria-pressed="' + (S.cast.g === 'f') + '">女聲</button></div></div>' +
      '<div class="sl-crow"><span id="lbTb">對唱搭檔</span><div class="sl-sel"><select data-in="tb" aria-labelledby="lbTb">' + opt(S.cast.tb, S.cast.tb ? '' : '選一位（E4 用）') + '</select></div></div>';
  }

  function costText(id) {
    const E = EX[id], est = E.est();
    if (id === 'E0') return '免費';
    if (id === 'E3d') return '約 0–' + fmtN(est) + ' credits';
    if (id === 'E4') return '約 100–300 credits';
    return '約 ' + fmtN(est) + ' credits';
  }
  function paintList() {
    const list = $('#list');
    if (!list.children.length) {
      list.innerHTML = ORDER.map((id) => '<li class="sl-exp" data-exp="' + id + '"' + (EX[id].opt ? ' data-opt="1"' : '') + '><button type="button" class="sl-row" aria-expanded="false" aria-controls="x-' + id + '"></button><div class="sl-body" id="x-' + id + '" hidden></div></li>').join('');
    }
    ORDER.forEach(paintRow);
    const done = MUST.filter((id) => run(id).st === 'done').length;
    $('#tally').textContent = '必做 ' + done + '／' + MUST.length + (S.usage && S.usage.ok ? '' : '');
  }
  function paintRow(id) {
    const li = $('.sl-exp[data-exp="' + id + '"]');
    if (!li) return;
    const R = run(id), st = R.st || 'idle', E = EX[id];
    li.setAttribute('data-st', st);
    li.classList.toggle('open', openId === id);
    const code = id.replace(/^E(\d)(\w?)$/, (m, a, b) => 'E' + a + (b ? '<small>' + b + '</small>' : ''));
    const used = R.used != null && R.st !== 'run' ? '・實際約 ' + fmtN(R.used) : '';
    $('.sl-row', li).innerHTML = '<span class="sl-code" aria-hidden="true">' + code + '</span><span class="sl-tt"><b>' + esc(E.t) + (E.opt ? '（選做）' : '') + '</b><small>' + costText(id) + used + (st !== 'idle' ? '<i>・' + ST_ZH[st] + '</i>' : '') + '</small></span><span class="sl-st" aria-hidden="true">' + ICO[st] + '</span>';
    $('.sl-row', li).setAttribute('aria-expanded', String(openId === id));
    $('.sl-row', li).setAttribute('aria-label', id + ' ' + E.t + '，' + costText(id) + '，' + ST_ZH[st]);
  }
  function paintExp(id) {
    paintRow(id);
    if (openId === id) paintBody(id);
  }
  function paintBody(id) {
    const body = $('#x-' + id);
    if (!body) return;
    const E = EX[id], R = run(id), need = needOf(id), busy = !!RUN, mine = RUN && RUN.id === id;
    let h = '<p class="sl-what">' + esc(E.what) + '</p><p class="sl-logs">會記下：' + esc(E.logs) + '</p>';
    if (id === 'E3b') h += recBox();
    h += '<div class="sl-act">';
    if (mine) h += '<button type="button" class="sl-btn stop" data-act="stop">停</button>';
    else {
      const again = id === 'E3' && e3Half() ? '補做降噪開' : id === 'E3d' && R.st === 'done' && dat('E3d').untested ? '再測一次（0.3 秒就取消）' : R.st === 'done' ? '再跑一次' : id === 'E3b' ? '送去換聲' : R.st === 'fail' || R.st === 'cancel' ? '再跑一次' : '跑 ' + id;
      const label = id === 'E0' ? (R.st === 'done' ? '再檢查一次' : '開始檢查（免費）') : again + '<b>（' + costText(id).replace(/^約 /, '約 ') + '）</b>';
      h += '<button type="button" class="sl-btn pri" data-act="run" data-id="' + id + '"' + (need || busy || REC.on ? ' disabled' : '') + '>' + label + '</button>';
      if (need) h += '<p class="sl-why">' + esc(need) + '</p>';
      else if (id === 'E3' && e3Half()) h += '<p class="sl-why">降噪關那一版上次已經做好（付過了），這次只送缺的降噪開。</p>';
      else if (busy) h += '<p class="sl-why">' + esc(RUN.id) + ' 正在跑，一次只做一個</p>';
    }
    h += '</div><div class="sl-live" data-live role="status" aria-live="polite"></div>';
    h += '<div data-res>' + resultHtml(id) + '</div>';
    if (id === 'E0') h += e0Html();
    h += '<div data-out></div>';
    body.innerHTML = h;
    paintLive();
    paintOut(id);
  }
  function paintLive() {
    if (!RUN || openId !== RUN.id) return;
    const el = $('#x-' + RUN.id + ' [data-live]');
    if (!el) return;
    const x = RUN;
    let s = '';
    if (x.waitMsg) s = esc(x.waitMsg);
    else if (x.cur) s = esc(x.cur.label.replace(/（\/v1[^）]*）/g, '').replace(/（(?:file_format|帶 language_code)[^）]*）/g, '')) + (x.cur.attempt > 1 ? '（第 ' + x.cur.attempt + ' 次）' : '') + '：' + (x.cur.up ? '上傳約 ' + fmtB(x.cur.up) + '，' : '') + '等 ElevenLabs 回來…<span class="t">已經 ' + Math.floor((Date.now() - x.cur.at) / 1000) + ' 秒</span>';
    else if (x.msg) s = esc(x.msg);
    el.innerHTML = s;
  }
  function resultHtml(id) {
    const R = run(id), d = R.data || {};
    let h = '';
    if (R.stale && R.st === 'idle') h += '<p class="sl-ok">上次的結果是用舊的 ' + esc(R.stale.from) + ' 做的，' + esc(R.stale.from) + ' 重做之後就收起來了（紀錄還在結果摘要裡）。要比較新的，再跑一次。</p>';
    if (R.blocked && R.st !== 'run') h += errHtml(R.blocked);
    if (R.st === 'fail' || R.st === 'cancel') h += errHtml(R.err || { code: 'other' });
    if (R.st === 'done' || ((R.st === 'fail' || R.st === 'cancel') && Object.keys(d).length)) h += okHtml(id, d, R);
    if (R.steps && R.steps.length) h += '<details class="sl-log"><summary>請求紀錄（' + R.steps.length + ' 筆，結果摘要裡也有）</summary><ul class="sl-steps">' + R.steps.slice(-8).map((s) => '<li class="' + (s.ok ? '' : 'bad') + '">' + esc((s.path || s.op) + ' → ' + (s.st || s.lab || '?') + '・' + fmtMs(s.ms) + (s.up ? '・上傳 ' + fmtB(s.up) : '') + (s.down && s.ok ? '・回 ' + fmtB(s.down) : '') + (s.reason ? '・' + s.reason : '')) + '</li>').join('') + '</ul></details>';
    return h;
  }
  function errHtml(e) {
    const w = WHY[e.code] || WHY.other;
    let next = w[1];
    if (e.code === 'perm') next = next.replace('%s', PERM_ZH[e.perm] || e.perm || '對應的');
    if (e.code === 'lowcredit') next = next.replace('%s', fmtN(e.est)).replace('%s', fmtN(e.left));
    if (e.code === 'timeout' && e.min) next = '超過 ' + e.min + ' 分鐘還沒回來，先停在這裡。這一步可能已經扣了 credits。';
    let extra = '';
    if (e.code === 'perm' && e.guess) extra = '（金鑰本身是好的：/v1/user 讀得到。也可能是你的方案不含這個功能。）';
    if (e.code === 'rejected' && e.hint) extra = '它建議：' + e.hint;
    if (e.code === 'network' && e.paid) extra = '如果請求已經送出，ElevenLabs 那邊可能照樣做完、照樣扣 credits。重跑之前先看一下上面的額度有沒有少。';
    if (e.hid && ['network', 'timeout', 'cancelled', 'other'].indexOf(e.code) >= 0) extra = (extra ? extra + ' ' : '') + '跑的時候畫面被收起來過（切到別的 App 或鎖了螢幕），iPhone 可能因此把連線切斷。下次跑的時候讓畫面停在這裡。';
    const tech = [e.st ? '狀態 ' + e.st : '', e.reason, e.msg, e.detail, e.got ? JSON.stringify(e.got).slice(0, 160) : ''].filter(Boolean).join('・');
    return '<div class="sl-err"><b>' + esc(w[0]) + '</b><p>' + esc(next) + esc(extra ? ' ' + extra : '') + '</p>' + (tech || e.body ? '<code>' + esc(tech + (e.body ? '\n' + e.body : '')) + '</code>' : '') + '</div>';
  }
  function pcText(pc) { return !pc ? '' : pc.r == null ? '音高相關：算不出來（有聲音的地方太少）' : '音高相關 <em>' + pc.r.toFixed(2) + '</em>（粗估；1＝旋律一樣，0.6 以下多半是在念）'; }
  function okHtml(id, d, R) {
    const L = [];
    const used = R.used != null ? '用了約 <b class="n">' + fmtN(R.used) + '</b> credits（前後差額）' : '';
    if (id === 'E0') return '';
    if (id === 'E1' && d.sec) L.push('<b>' + d.voice + '</b>・' + (d.sec ? d.sec.toFixed(1) + ' 秒' : '') + '・' + fmtB(d.size) + '・等了 ' + fmtMs(d.ms));
    if (/^E2/.test(id)) {
      if (d.longSec) L.push('接成約 ' + d.longSec + ' 秒（' + fmtB(d.longSize) + '）');
      if (d.aacSize) L.push('AAC 檔 ' + fmtB(d.aacSize));
      if (d.got) L.push('回來的是 ' + esc(d.got.ct || '?') + '・' + fmtB(d.got.size) + '・等了 ' + fmtMs(d.got.ms));
      if (d.files) L.push('ZIP 裡：' + d.files.map((f) => esc(f.name) + '（' + (f.sec ? f.sec.toFixed(1) + ' 秒' : fmtB(f.size)) + '）').join('、'));
      if (d.sure === false && d.pick && d.pick.length) L.push('<b>認不出哪一軌是人聲</b>，請你聽了選一軌。');
      else if (d.sure === 'picked' && d.picked) L.push('你選了 <b>' + esc(d.picked) + '</b> 當人聲');
    }
    if (id === 'E3' && d.off) L.push('降噪關：等了 ' + fmtMs(d.off.ms) + (d.off.pc ? '・' + pcText(d.off.pc) : '') + (d.on ? '<br>降噪開：等了 ' + fmtMs(d.on.ms) + (d.on.pc ? '・' + pcText(d.on.pc) : '') : '') + (S.vc === 'legacy' ? '<br>新路徑不行，用的是舊路徑 speech-to-speech' : ''));
    if (id === 'E3b' && d.ms) L.push('等了 ' + fmtMs(d.ms) + '・上傳 ' + fmtB(d.size) + (d.pc ? '・' + pcText(d.pc) : ''));
    if (id === 'E3c' && d.ms) L.push('上傳 ' + fmtB(d.size) + '（' + d.sec + ' 秒）・等了 ' + fmtMs(d.ms) + (d.vs ? '（E3b 是 ' + fmtMs(d.vs) + '）' : ''));
    if (id === 'E3d' && d.cancel) {
      const dl = (d.delay || 1000) / 1000;
      L.push('取消：' + (d.cancel.tooLate ? dl + ' 秒內就回來了，沒取消到' : '送出 ' + dl + ' 秒後取消了（' + esc(d.cancel.lab || d.cancel.st) + '）'));
      if (d.untested) L.push('<b>這次沒測到</b>：換聲太快回來，取消來不及。按下面「再測一次」會改成 0.3 秒就取消。');
      if (d.hist) L.push('紀錄裡找到 <b class="n">' + d.hist.found + '</b> 筆' + (d.hist.items[0] ? '，最接近的那筆扣了 <b class="n">' + fmtN(d.hist.items[0].charge) + '</b> credits' : '') + '・' + (d.recovered ? '下載回來了' : '沒有可以下載的'));
    }
    if (id === 'E4' && d.segs) L.push('language_code：' + esc(d.lang || '?') + (d.same ? '・搭檔跟 TA 是同一個聲音' : '') + '<br>' + d.segs.map((s) => s.who + ' ' + s.t0.toFixed(1) + '–' + s.t1.toFixed(1) + ' 秒').join('、'));
    if (id === 'E5' && d.used) L.push('用的是 /v1/' + (d.used === 'detailed' ? 'music/detailed' : 'music') + (d.detailedFail ? '（detailed 不行：' + esc(d.detailedFail) + '）' : '') + '・逐字時間 <b class="n">' + (d.words || 0) + '</b> 個' + (d.sample && d.sample.length ? '：' + esc(d.sample.join(' ')) : ''));
    if (used) L.push(used);
    if (!L.length) return '';
    return '<p class="sl-ok">' + L.join('<br>') + '</p>';
  }
  function e0Html() {
    const d = S.dev;
    let h = '';
    if (d) {
      const row = (k, v, cls) => '<li><span>' + k + '</span><b class="' + (cls || '') + '">' + esc(v) + '</b></li>';
      h += '<ul class="sl-checks">' +
        row('裝置', d.dev + '・iOS ' + d.ios) + row('瀏覽器', d.br + (d.standalone ? '・主畫面 App' : '・瀏覽器分頁')) +
        row('錄音用的音訊模式', /^有/.test(d.session) ? '可以' : '沒有（照樣能錄）', /^有/.test(d.session) ? 'ok' : 'na') +
        row('錄音（AudioWorklet）', d.worklet === '可以' ? '可以' : /可以|mp4|webm/.test(d.mr || '') ? '不行，改用備用錄法' : '不行', d.worklet === '可以' ? 'ok' : /可以|mp4|webm/.test(d.mr || '') ? 'na' : 'no') +
        row('存成 AAC（比較小）', d.aac && d.aac.sup ? '可以' : '不行（存成 WAV，比較大）', d.aac && d.aac.sup ? 'ok' : 'na') +
        (d.adts ? row('AAC 播得出來', d.adts.ok ? '可以' : '不行', d.adts.ok ? 'ok' : 'na') : '') +
        row('螢幕常亮', d.wake === '拿得到' ? '可以' : '不行（跑的時候別鎖螢幕）', d.wake === '拿得到' ? 'ok' : 'na') +
        row('儲存空間', d.store ? fmtG(d.store.used) + '／' + fmtG(d.store.quota) + (d.persisted ? '・已保留' : '') : '讀不到', '') +
        row('解開分好的音軌', d.inflate ? '可以' : '不行（E2 可能打不開）', d.inflate ? 'ok' : 'no') +
        (d.voice ? row('TA 的聲音', d.voice.err ? '讀不到' : d.voice.owner ? '你自己做的' : '可以用', d.voice.err ? 'na' : 'ok') : '') +
        '</ul>' +
        '<details class="sl-log"><summary>技術細節（結果摘要裡也有）</summary><ul class="sl-steps">' +
        ['audioSession：' + d.session, '取樣率 ' + (d.rate || '?') + ' Hz・base ' + (d.base != null ? d.base : '—') + '・output ' + (d.outL != null ? d.outL : '—'), 'AudioWorklet：' + d.worklet,
          'AAC 編碼：' + (d.aac && d.aac.sup ? '可以' : '不行' + (d.aac && d.aac.why ? '（' + d.aac.why + '）' : '')), d.adts ? 'ADTS 播放：' + (d.adts.ok ? '可以（' + d.adts.dur + ' 秒）' : '不行（' + (d.adts.why || '') + '）') : '',
          '螢幕常亮：' + d.wake, 'MediaRecorder：' + d.mr, '儲存：' + (d.store ? fmtB(d.store.used) + '／' + fmtB(d.store.quota) : '讀不到') + '・persisted ' + d.persisted,
          d.voice ? 'TA 的聲音類別：' + (d.voice.err || (d.voice.category || '?')) : ''].filter(Boolean).map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></details>';
    }
    const s = d && d.silent;
    h += '<div class="sl-recbox"><p><b>靜音鍵測試</b>：把 iPhone 側邊的靜音鍵切到靜音（看得到橘色），再按「播一聲」。這是在錄音用的音訊模式（play-and-record）下，用 Web Audio 播 1 秒的「嗶」。</p>' +
      '<div class="sl-act"><button type="button" class="sl-btn sm" data-act="beep"' + (RUN || REC.on ? ' disabled' : '') + '>播一聲</button></div>' +
      (d && d.silentTry ? '<div class="sl-rate"><b>聽得到嗎？</b><div class="sl-chips" data-wk-capsule="sl-silent" role="radiogroup" aria-label="靜音模式下聽得到嗎">' +
        [['heard', '聽得到'], ['not', '聽不到'], ['nosw', '沒有切靜音']].map((c) => '<button type="button" role="radio" data-silent="' + c[0] + '" aria-checked="' + (s === c[0]) + '">' + c[1] + '</button>').join('') + '</div></div>' : '') +
      '</div>';
    return h;
  }
  function recBox() {
    const R = run('E3b'), d = R.data || {};
    let h = '<div class="sl-recbox" data-recbox>';
    if (REC.on) {
      h += '<p><b>錄音中</b>：清唱就好，唱完按「停」。最多 15 秒。</p><div class="sl-lvl" aria-hidden="true"><i data-lvl></i></div><div class="sl-act"><span class="sl-rect" data-rect>0.0 秒</span><button type="button" class="sl-btn stop" data-act="recstop">停</button></div>';
    } else {
      h += '<p>戴上<b>有線耳機</b>比較好（AirPods 錄音時會切成通話用的窄頻）。找個安靜的地方，按「開始錄」清唱 10–15 秒。App 配樂會先停下來。你的錄音先只存在這台裝置，按下面的「送去換聲」才會上傳。</p>' +
        '<div class="sl-act"><button type="button" class="sl-btn rec" data-act="rec"' + (RUN ? ' disabled' : '') + '>' + (has('E3b.me') ? '重錄' : '開始錄') + '</button>' + (d.rec ? '<span class="sl-pinfo">' + d.rec.sec + ' 秒・' + esc(d.rec.how) + (d.rec.cut ? '・' + esc(d.rec.cut) : '') + '</span>' : '') + '</div>';
      if (R.recErr) h += R.recErr.code === 'mic' ? errHtml({ code: 'mic', detail: R.recErr.name + ' ' + R.recErr.msg }) : '<p class="sl-why">太短了（' + R.recErr.sec + ' 秒），至少唱 3 秒。</p>';
    }
    return h + '</div>';
  }
  function paintRec() { if (openId === 'E3b') { paintBody('E3b'); paintRecTick(); } }
  function paintRecTick() {
    if (!REC.on) return;
    const t = $('#x-E3b [data-rect]'), l = $('#x-E3b [data-lvl]');
    if (t) t.textContent = ((Date.now() - REC.t0) / 1000).toFixed(1) + ' 秒';
    if (l) l.style.transform = 'scaleX(' + Math.min(1, REC.lvl * 4).toFixed(3) + ')';
  }
  function paintOut(id) {
    const box = $('#x-' + id + ' [data-out]');
    if (!box) return;
    const av = avail(id), d = dat(id);
    let h = '';
    if (av.length) {
      const k = selKey(id), p = PL.get(k), el = p && p.el, playing = !!(el && !el.paused);
      const dur = el ? el.duration : NaN, cur = el ? el.currentTime : 0;
      h += '<div class="sl-ab">' + (av.length > 1 ? '<div class="sl-tabs" data-wk-capsule="sl-ab" role="tablist" aria-label="切換對聽">' + av.map((a) => '<button type="button" role="tab" data-ab="' + a[0] + '" aria-selected="' + (a[0] === k) + '">' + esc(a[1]) + '</button>').join('') + '</div>' : '') +
        '<div class="sl-pl"><button type="button" class="sl-play" data-act="play" aria-label="' + (playing ? '暫停' : '播放') + '">' + (playing ? ICO.pause : ICO.play) + '</button>' +
        '<input class="sl-seek" type="range" min="0" max="1000" step="1" value="' + (isFinite(dur) && dur > 0 ? Math.round(cur / dur * 1000) : 0) + '" data-seek aria-label="播放位置">' +
        '<span class="sl-time" data-time>' + mmss(cur) + ' / ' + mmss(dur) + '</span></div>' +
        '<p class="sl-pinfo">' + esc((av.find((a) => a[0] === k) || [])[1] || '') + '・' + fmtB((BL.get(k) || {}).size || 0) + '・用一般的播放器播，靜音鍵不會把它消音' + (av.length > 1 ? '；切換時會接著同一個秒數' : '') + '</p></div>';
    } else if (((OUT[id] && OUT[id].ab) || []).some((a) => has(a[0]))) h += '<p class="sl-pinfo">讀取結果中…</p>';
    if (d.pick && d.pick.length && d.sure === false) {
      h += '<div class="sl-rate"><b>哪一軌是人聲？</b><div class="sl-chips">' + d.pick.map((p, i) => '<button type="button" data-pickplay="' + p.key + '">聽 ' + esc(p.name) + '</button><button type="button" data-pick="' + i + '">這軌是人聲</button>').join('') + '</div></div>';
    }
    ((OUT[id] && OUT[id].rate) || []).filter((r) => has(r[0])).forEach((r) => { h += rateHtml(r[0], r[1], r[2]); });
    box.innerHTML = h;
  }
  function paintPlay() {
    if (!openId) return;
    const id = openId, k = selKey(id), p = k && PL.get(k), box = $('#x-' + id + ' .sl-ab');
    if (!p || !box) return;
    const el = p.el, dur = el.duration, playing = !el.paused;
    const b = $('[data-act="play"]', box);
    if (b) { b.innerHTML = playing ? ICO.pause : ICO.play; b.setAttribute('aria-label', playing ? '暫停' : '播放'); }
    const s = $('[data-seek]', box);
    if (s && document.activeElement !== s) s.value = isFinite(dur) && dur > 0 ? Math.round(el.currentTime / dur * 1000) : 0;
    const t = $('[data-time]', box);
    if (t) t.textContent = mmss(el.currentTime) + ' / ' + mmss(dur);
  }
  function rateHtml(key, label, kind) {
    const r = S.rate[key] || {};
    let h = '<div class="sl-rate" data-rate="' + key + '"><b>' + esc(label) + '</b>';
    if (kind && FEEL[kind]) h += '<div class="sl-chips" data-wk-capsule="sl-feel-' + key + '" role="radiogroup" aria-label="' + esc(label) + '聽起來">' + FEEL[kind].map((f) => '<button type="button" role="radio" data-feel="' + f[0] + '" aria-checked="' + (r.f === f[0]) + '">' + f[1] + '</button>').join('') + '</div>';
    const en = ENDS[key] || ['很差', '很好'];
    h += '<div class="sl-score" data-wk-capsule="sl-score-' + key + '" role="radiogroup" aria-label="' + esc(label) + '的分數，1＝' + esc(en[0]) + '，5＝' + esc(en[1]) + '">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" role="radio" data-score="' + n + '" aria-checked="' + (r.s === n) + '" class="' + (r.s && n < r.s ? 'lit' : '') + '" aria-label="' + n + ' 分">' + n + '</button>').join('') + '</div>' +
      '<div class="sl-ends" aria-hidden="true"><span>1＝' + esc(en[0]) + '</span><span>5＝' + esc(en[1]) + '</span></div>';
    h += '<input class="sl-say" type="text" maxlength="80" enterkeyhint="done" autocomplete="off" placeholder="一句感想（選填）" aria-label="' + esc(label) + '的一句感想" data-say value="' + esc(r.n || '') + '"></div>';
    return h;
  }
  function clearRates(id) { ((OUT[id] && OUT[id].rate) || []).forEach((r) => { delete S.rate[r[0]]; }); }

  function paintBar() {
    const done = MUST.filter((id) => run(id).st === 'done').length;
    const used = ORDER.reduce((s, id) => s + (run(id).used > 0 ? run(id).used : 0), 0);
    const dots = MUST.map((id) => '<i class="' + (run(id).st === 'done' ? 'done' : run(id).st === 'fail' ? 'fail' : '') + '"></i>').join('');
    $('#bar').innerHTML = '<div class="sl-prog"><b>' + (done === MUST.length ? '必做的都做完了' : '必做 ' + done + '／' + MUST.length) + '</b><small>' + (used ? '這輪實際約用了 ' + fmtN(used) + ' credits' : '整輪大約 2,200–2,600 credits') + '</small><div class="sl-dots" aria-hidden="true">' + dots + '</div></div>' +
      '<button type="button" class="sl-btn pri" data-act="sum">結果摘要</button>';
    const t = $('#tally'); if (t) t.textContent = '必做 ' + done + '／' + MUST.length;
  }

  // ---------- 結果摘要（貼回給 Claude；不含金鑰） ----------
  function summary() {
    const L = [], d = S.dev;
    const ts = (t) => { try { return new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); } catch (e) { return new Date(t).toISOString(); } };
    L.push('【餘溫 試唱實驗結果】v1・' + ts(Date.now()));
    if (d) {
      L.push('裝置：' + d.dev + '・iOS ' + d.ios + '・' + d.br + (d.standalone ? '・主畫面 App' : '・瀏覽器分頁'));
      L.push('UA：' + d.ua);
      L.push('E0：audioSession ' + d.session + '・取樣率 ' + (d.rate || '?') + '・baseLatency ' + (d.base != null ? d.base : '—') + '・outputLatency ' + (d.outL != null ? d.outL : '—') + '・AudioWorklet ' + d.worklet +
        '・AAC 編碼 ' + (d.aac && d.aac.sup ? '可以' : '不行' + (d.aac && d.aac.why ? '（' + d.aac.why + '）' : '')) + (d.adts ? '・ADTS 播放 ' + (d.adts.ok ? '可以' : '不行（' + d.adts.why + '）') : '') + '・canPlayType(aac) ' + (d.canAac || '?') +
        '・螢幕常亮 ' + d.wake + '・儲存 ' + (d.store ? fmtB(d.store.used) + '／' + fmtB(d.store.quota) : '讀不到') + '・persisted ' + d.persisted + '・MediaRecorder ' + d.mr + '・deflate-raw ' + (d.inflate ? '可以' : '不行') +
        (d.voice ? '・TA 聲音類別 ' + (d.voice.err || d.voice.category + (d.voice.owner ? '（自己的）' : '')) : ''));
      L.push('靜音鍵測試（play-and-record＋Web Audio）：' + ({ heard: '聽得到', not: '聽不到', nosw: '沒切靜音' }[d.silent] || (d.silentTry ? '播了，沒回答' : '沒做')));
    } else L.push('E0：沒做');
    const f = S.first, u = S.usage;
    if (f && f.ok) L.push('額度：第一次讀到剩 ' + fmtN(f.remaining) + '／上限 ' + fmtN(f.limit) + '（' + f.src + '）・方案 ' + (f.tier || '?') + '・超額付費 ' + (f.over.enabled ? '開（上限 ' + f.over.cap + '，目前 ' + f.over.current + '）' : '關'));
    if (u) L.push('額度（最後一次）：' + (u.ok ? '剩 ' + fmtN(u.remaining) : '讀不到（' + credWhy(u) + '）'));
    L.push('TA 唱歌時：' + ({ m: '男聲', f: '女聲' }[S.cast.g] || '沒選') + '・搭檔' + (S.cast.tb && S.cast.tb === S.cast.ta ? '跟 TA 同一個聲音' : S.cast.tb ? '另一個角色' : '沒選') + '・換聲路徑 ' + (S.vc === 'legacy' ? '舊（speech-to-speech）' : '新（voice-changer）'));
    L.push('');
    ORDER.forEach((id) => {
      const R = run(id), E = EX[id], dd = R.data || {};
      if (id === 'E0') return;
      const st = R.st || 'idle';
      let line = id + ' ' + E.t + '：' + ST_ZH[st];
      if (R.stale) line += '（之前' + ST_ZH[R.stale.st] + (R.stale.used != null ? '、額度差 ' + fmtN(R.stale.used) : '') + '，' + R.stale.from + ' 重做後重設）';
      if (R.used != null) line += '・額度差 ' + fmtN(R.used);
      if (R.est) line += '（估 ' + fmtN(R.est) + '）';
      if (R.at && R.end) line += '・共 ' + fmtMs(R.end - R.at);
      L.push(line);
      if (R.err) L.push('  錯誤：' + R.err.code + (R.err.paid ? '（要錢的請求斷線，可能照樣扣了）' : '') + (R.err.st ? ' ' + R.err.st : '') + (R.err.reason ? ' ' + R.err.reason : '') + (R.err.perm ? ' 權限 ' + R.err.perm : '') + (R.err.msg ? ' ' + R.err.msg : '') + (R.err.detail ? ' ' + R.err.detail : '') + (R.err.hid ? '・跑的時候畫面被收起來過' : '') + (R.err.body ? '\n  主體：' + R.err.body.replace(/\s+/g, ' ') : ''));
      const info = sumInfo(id, dd);
      if (info) L.push('  ' + info);
      ((OUT[id] && OUT[id].rate) || []).forEach((r) => { const v = S.rate[r[0]]; if (v && (v.s || v.f || v.n)) L.push('  她的評分［' + r[1] + '］：' + (v.s ? v.s + '/5' : '—') + (v.f ? '・' + ((FEEL[r[2]] || []).find((x) => x[0] === v.f) || [0, v.f])[1] : '') + (v.n ? '・「' + v.n + '」' : '')); });
      (R.steps || []).forEach((s) => L.push('  ・' + (s.path || s.op) + ' → ' + (s.st || s.lab) + '・' + fmtMs(s.ms) + (s.head ? '（標頭 ' + fmtMs(s.head) + '）' : '') + (s.up ? '・上 ' + fmtB(s.up) : '') + (s.ok && s.down ? '・下 ' + fmtB(s.down) : '') + (s.ct ? '・' + s.ct : '') + (s.req ? '・req ' + s.req : '') + (s.hist ? '・hist ' + s.hist : '') + (s.att > 1 ? '・第 ' + s.att + ' 次' : '') + (s.reason ? '・' + s.reason : '') + (!s.ok && s.body ? '・' + s.body.replace(/\s+/g, ' ').slice(0, 200) : '')));
    });
    const bad = S.log.filter((s) => !s.ok && (s.st === 429 || s.st === 401 || s.st === 403)).slice(-6);
    if (bad.length) { L.push(''); L.push('429／401／403 主體：'); bad.forEach((s) => L.push('  ' + s.exp + ' ' + (s.path || s.op) + ' ' + s.st + '：' + (s.body || '').replace(/\s+/g, ' ').slice(0, 240))); }
    L.push(''); L.push('自動判斷（照計畫 §3 的閘門，只供參考）：' + gateText());
    L.push('（這段文字不含金鑰。）');
    return L.join('\n');
  }
  function sumInfo(id, d) {
    const pc = (p) => p ? (p.r == null ? '音高相關算不出來' : '音高相關 ' + p.r.toFixed(2) + '（位移 ' + p.lagMs + ' ms，' + p.n + ' 格）') : '';
    switch (id) {
      case 'E1': return d.sec ? d.voice + '・' + d.sec.toFixed(1) + ' 秒・' + fmtB(d.size) + '・' + d.ct : '';
      case 'E2': case 'E2c': case 'E2L':
        return [d.longSec ? '接成 ' + d.longSec + ' 秒 ' + fmtB(d.longSize) : '', d.aacSize ? 'AAC ' + fmtB(d.aacSize) : '', d.got ? '回 ' + d.got.ct + ' ' + fmtB(d.got.size) + ' 檔頭 ' + d.got.head : '', d.files ? 'ZIP：' + d.files.map((f) => f.name + '（' + f.method + '，' + (f.sec ? f.sec.toFixed(1) + ' 秒' : fmtB(f.size)) + '）').join('、') : '', d.sure === false || d.sure === 'picked' ? '認不出人聲軌' + (d.picked ? '，她選了 ' + d.picked : '，她還沒選') : ''].filter(Boolean).join('・');
      case 'E3': return [d.off ? '降噪關 ' + fmtMs(d.off.ms) + ' ' + pc(d.off.pc) + ' ' + (d.off.path || '') : '', d.on ? '降噪開 ' + fmtMs(d.on.ms) + ' ' + pc(d.on.pc) : ''].filter(Boolean).join('；');
      case 'E3b': return [d.rec ? '錄音 ' + d.rec.sec + ' 秒・' + d.rec.rate + ' Hz・' + d.rec.how + '・峰值 ' + d.rec.peak + (d.rec.cut ? '・' + d.rec.cut : '') : '', d.ms ? '換聲 ' + fmtMs(d.ms) + '・上 ' + fmtB(d.size) + '・' + pc(d.pc) : ''].filter(Boolean).join('・');
      case 'E3c': return d.ms ? '16 kHz PCM ' + d.sec + ' 秒 ' + fmtB(d.size) + '・' + fmtMs(d.ms) + (d.vs ? '（E3b ' + fmtMs(d.vs) + '）' : '') : '';
      case 'E3d': return d.cancel ? (d.untested ? '沒測到（太快回來了，' + ((d.delay || 1000) / 1000) + ' 秒內就做完）・' : '') + '取消：' + (d.cancel.tooLate ? ((d.delay || 1000) / 1000) + ' 秒內就回來了' : (d.cancel.lab || d.cancel.st)) + '・紀錄（60 秒內）共 ' + (d.hist ? d.hist.total + ' 筆，其中 ' + (d.hist.known || 0) + ' 筆是前面實驗的，對得上的 ' + d.hist.found + ' 筆' + (d.hist.items[0] ? '（差 ' + d.hist.items[0].dt + ' 秒、扣 ' + d.hist.items[0].charge + '，預期約 ' + d.hist.want + '、' + d.hist.items[0].model + '）' : '') : '沒查到') + '・' + (d.recovered ? '下載回來了' : '沒下載') : '';
      case 'E4': return d.segs ? 'language_code ' + d.lang + '・' + d.chars + ' 字' + (d.same ? '・同一個聲音' : '') + '・段落 ' + d.segs.map((s) => s.who + s.t0 + '–' + s.t1).join(' ') : '';
      case 'E5': return d.used ? '用 ' + d.used + (d.detailedFail ? '（detailed 失敗：' + d.detailedFail + '）' : '') + '・逐字時間 ' + (d.words || 0) + ' 個' + (d.sample && d.sample.length ? '：' + d.sample.join(' ') : '') + (d.parts ? '・multipart ' + d.parts.join('、') : '') + (d.parseErr ? '・解析：' + d.parseErr : '') : '';
      default: return '';
    }
  }
  function gateText() {
    const f = (k) => (S.rate[k] || {}).f;
    const out = [];
    const sing3 = f('E3.off') === 'sing' || f('E3.on') === 'sing', sing3b = f('E3b.ta') === 'sing';
    if (sing3 || sing3b) out.push('有一版「像在唱」→ 可以開 Phase 2 與翻唱（標實驗）');
    else if (f('E3.off') || f('E3b.ta')) out.push('換聲還沒有一版像在唱 → 先維持清唱（實驗），考慮電腦錄音室');
    if (sing3b) out.push('E3b 像在唱 → 可以開「我唱一段給 TA 學」與回聲接唱');
    if (f('E3c.ta') === 'same' || f('E3c.ta') === 'better') out.push('16 kHz 音質沒掉 → 回聲接唱用 16 kHz PCM');
    if (run('E2').st === 'done') out.push('分離可用'); else if (run('E2').st === 'fail') out.push('分離失敗 → 一起唱改純伴奏、翻唱只收清唱');
    if (dat('E3d').untested) out.push('取消後撿不撿得回來：還不能判斷（換聲太快回來，沒取消到；再測一次）');
    else if (dat('E3d').recovered) out.push('取消後從紀錄撿得回來 → 中斷時自動撿回'); else if (run('E3d').st === 'done') out.push('撿不回來 → 中斷時直接問要不要重送');
    if (run('E5').st === 'done') out.push((dat('E5').words ? '有逐字時間 → 卡拉 OK 用逐字時間' : '沒有逐字時間 → 用段落時間平均分') + (S.rate['E5.song'] && S.rate['E5.song'].f ? '；她說「' + ((FEEL.swap.find((x) => x[0] === S.rate['E5.song'].f) || [0, ''])[1]) + '」' : ''));
    return out.length ? out.join('；') : '還不夠判斷';
  }

  // ---------- 底部抽屜 ----------
  let sheetDone = null, sheetBack = null, sheetTok = 0;
  function openSheet(html, onClose, focusSel) {
    const sh = $('#sheet'), sc = $('#scrim');
    if (!sh.hidden) closeSheet(null, true);
    sheetTok++;
    sheetBack = document.activeElement;
    sh.innerHTML = '<div class="sl-grab" aria-hidden="true"></div><div class="sl-sbody">' + html + '</div>';
    sh.hidden = false; sc.hidden = false;
    sh.classList.remove('out');
    sheetDone = onClose || null;
    requestAnimationFrame(() => { sh.classList.add('on'); sc.classList.add('on'); const f = $(focusSel || '[data-focus]', sh) || $('button, textarea, input', sh); if (f) try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } });
  }
  function closeSheet(val, quick) {
    const sh = $('#sheet'), sc = $('#scrim'), cb = sheetDone;
    sheetDone = null;
    sh.classList.remove('on'); sc.classList.remove('on'); sh.classList.add('out');
    const tok = sheetTok;
    const fin = () => { if (tok !== sheetTok) return; sh.hidden = true; sc.hidden = true; sh.innerHTML = ''; };
    if (quick) fin(); else setTimeout(fin, reduced() ? 170 : 300);
    try { if (sheetBack && sheetBack.focus) sheetBack.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    if (cb) cb(val);
  }
  function ask(o) {
    return new Promise((res) => {
      const yes = '<button type="button" class="sl-btn ' + (o.danger ? 'stop' : 'pri') + '" data-ask="1"' + (o.safeFirst ? '' : ' data-focus') + '>' + esc(o.yes) + '</button>';
      const no = '<button type="button" class="sl-btn" data-ask="0"' + (o.safeFirst ? ' data-focus' : '') + '>' + esc(o.no) + '</button>';
      openSheet('<h3 id="sheetTitle">' + esc(o.title) + '</h3><p>' + o.body + '</p><div class="sl-act">' + (o.safeFirst ? no + yes : no + yes) + '</div>', (v) => res(v === true));
    });
  }
  function openSummary() {
    const text = summary();
    openSheet('<h3 id="sheetTitle">結果摘要</h3><p>按「複製」，整段貼回給 Claude。裡面有裝置、每個請求的狀態與延遲、你的評分，<b>沒有你的金鑰</b>。</p>' +
      '<textarea class="sl-sum" readonly aria-label="結果摘要全文" data-sum>' + esc(text) + '</textarea>' +
      '<div class="sl-act"><button type="button" class="sl-btn" data-ask="0">關閉</button><button type="button" class="sl-btn pri" data-act="copy" data-focus>複製</button></div>' +
      '<button type="button" class="sl-danger" data-act="wipe">清除這台的實驗紀錄與音檔</button>');
  }
  async function copy() {
    const ta = $('#sheet [data-sum]'), text = ta ? ta.value : summary();
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok && ta) { try { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; } }
    const b = $('#sheet [data-act="copy"]');
    if (b) { b.textContent = ok ? '已複製' : '複製不了，請長按文字全選'; setTimeout(() => { if (b.isConnected) b.textContent = '複製'; }, 1800); }
  }
  async function wipe() {
    closeSheet(null, true);
    const ok = await ask({ title: '清除實驗紀錄？', body: '這台裝置上的實驗結果、你的評分和錄音都會刪掉（ElevenLabs 帳號裡的紀錄不受影響）。之後要重做會再花 credits。', yes: '清除', no: '先不要', danger: true, safeFirst: true });
    if (!ok) return;
    stopAll();
    PL.forEach((p, k) => dropPlayer(k)); BL.clear();
    try { await tx('readwrite', (st) => st.clear()); } catch (e) { /* 略過 */ }
    const cast = S.cast;
    Object.keys(S).forEach((k) => delete S[k]);
    Object.assign(S, blank(), { cast });
    save(); openId = null; $('#list').innerHTML = ''; paintAll();
    toast('清掉了');
  }

  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  function paintMore() {
    const el = $('#more');
    let ok = false;
    try { ok = !!(TOP && TOP.YWPCStudio && TOP.YWPCStudio.open); } catch (e) { ok = false; }
    el.hidden = !ok;
    if (ok) el.innerHTML = '<p><b>翻唱你自己的歌</b>家裡的電腦開機時，用它把整首歌換成 TA 的聲音（品質比較好；只有第一次念 TA 的參考音會花一點 credits）。</p><button type="button" class="sl-btn sm" data-act="pcstudio">家裡的錄音室</button>';
  }
  function paintAll() { paintNotes(); paintMeter(); paintCast(); paintList(); paintBar(); paintMore(); if (openId) paintBody(openId); }
  function toggle(id) {
    const was = openId;
    openId = was === id ? null : id;
    if (was) { if (NOW && NOW.id === was) stopAll(); const b = $('#x-' + was); if (b) { b.hidden = true; b.innerHTML = ''; } paintRow(was); }
    if (openId) {
      const b = $('#x-' + id); b.hidden = false; paintRow(id); paintBody(id); prep(id);
      const li = $('.sl-exp[data-exp="' + id + '"]'), sc = $('#main');
      requestAnimationFrame(() => { try { const r = li.getBoundingClientRect(), rs = sc.getBoundingClientRect(); if (r.top < rs.top + 80 || r.top > rs.top + rs.height * 0.55) sc.scrollTo({ top: sc.scrollTop + r.top - rs.top - 86, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { /* 略過 */ } });
    }
  }

  // ---------- 事件 ----------
  root.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-act]');
    if (!t || !root.contains(t) || t.disabled) return;
    const act = t.getAttribute('data-act');
    if (t.classList.contains('sl-row')) { toggle(t.closest('.sl-exp').getAttribute('data-exp')); return; }
    if (t.hasAttribute('data-ask')) { closeSheet(t.getAttribute('data-ask') === '1'); return; }
    if (t.hasAttribute('data-g')) { S.cast.g = t.getAttribute('data-g'); save(); paintCast(); if (openId) paintBody(openId); return; }
    if (t.hasAttribute('data-ab')) { abTap(openId, t.getAttribute('data-ab')); return; }
    if (t.hasAttribute('data-feel') || t.hasAttribute('data-score')) {
      const box = t.closest('[data-rate]'), key = box.getAttribute('data-rate'), r = S.rate[key] = S.rate[key] || {};
      if (t.hasAttribute('data-feel')) r.f = t.getAttribute('data-feel'); else r.s = +t.getAttribute('data-score');
      r.at = Date.now(); save();
      const kind = ((OUT[openId] && OUT[openId].rate) || []).find((x) => x[0] === key);
      box.outerHTML = rateHtml(key, kind ? kind[1] : '', kind ? kind[2] : '');
      const nb = $('[data-rate="' + key + '"] [aria-checked="true"]' + (t.hasAttribute('data-feel') ? '[data-feel]' : '[data-score]'));
      if (nb) nb.focus({ preventScroll: true });
      return;
    }
    if (t.hasAttribute('data-silent')) { S.dev = S.dev || {}; S.dev.silent = t.getAttribute('data-silent'); save(); paintBody('E0'); return; }
    if (t.hasAttribute('data-pickplay')) { playPick(t.getAttribute('data-pickplay')); return; }
    if (t.hasAttribute('data-pick')) { pickVocal(+t.getAttribute('data-pick')); return; }
    switch (act) {
      case 'back': leave(); break;
      case 'sum': openSummary(); break;
      case 'copy': copy(); break;
      case 'wipe': wipe(); break;
      case 'credits': refreshCredits(); break;
      case 'run': {
        const id = t.getAttribute('data-id');
        let ctx = null;
        if (id === 'E0') { try { ctx = new AC(); if (ctx.resume) ctx.resume().catch(() => {}); } catch (er) { ctx = null; } }   // 在這一次點擊裡建立，iPhone 才肯讓它出聲
        start(id, ctx);
        break;
      }
      case 'stop': cancelTap(); break;
      case 'rec': recStart(); break;
      case 'recstop': recEnd('user'); break;
      case 'beep': silentTest(); break;
      case 'play': playTap(openId); break;
      case 'go-ai': if (W.go) W.go('AI.html'); break;
      case 'go-voice': if (W.go) W.go('Voice.html'); break;
      case 'pcstudio': try { TOP.YWPCStudio.open({ characterId: S.cast.ta || '' },window); } catch (err) { toast('這一版的餘溫還沒有家裡的錄音室，重新整理整個 App'); } break;
      default: break;
    }
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.hasAttribute('data-seek')) seek(openId, +t.value);
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('select[data-in]')) {
      const k = t.getAttribute('data-in');
      S.cast[k] = t.value;
      if (k === 'ta') { const c = CH.find((x) => x.id === t.value); const g = c ? genderOf(c) : ''; if (g) S.cast.g = g; if (S.dev) S.dev.voice = null; }
      save(); paintCast(); if (openId) paintBody(openId);
    }
    if (t.hasAttribute('data-say')) { const key = t.closest('[data-rate]').getAttribute('data-rate'); const r = S.rate[key] = S.rate[key] || {}; r.n = t.value.trim().slice(0, 80); save(); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#sheet').hidden) { e.preventDefault(); closeSheet(false); return; }
    if (e.key === 'Tab' && !$('#sheet').hidden) {
      const f = $$('#sheet button:not([disabled]), #sheet textarea, #sheet input');
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-say')) e.target.blur();
  });
  $('#scrim').addEventListener('click', () => closeSheet(false));
  function playPick(key) { blobOf(key).then(() => { player(key); playTap(openId, key); }); }
  async function pickVocal(i) {
    const R = S.runs[openId], d = R && R.data;
    if (!d || !d.pick || !d.pick[i]) return;
    const pre = openId.replace(/\..*$/, ''), voc = d.pick[i], other = d.pick.find((p, j) => j !== i);
    const vb = await blobOf(voc.key);
    if (vb) { await keep(pre + '.vocals', vb); mark(pre + '.vocals', S.files[voc.key]); }
    if (other) { const ob = await blobOf(other.key); if (ob) { await keep(pre + '.inst', ob); mark(pre + '.inst', {}); } }
    d.picked = voc.name; d.sure = 'picked';
    save(); paintBody(openId); prep(openId); paintList();
  }
  async function refreshCredits() {
    if (RUN) { toast('實驗跑完會自動再讀一次'); return; }
    S.usage = null; paintMeter();
    const c = await credits();
    S.usage = c; if (c.ok && !S.first) S.first = c;
    save(); paintMeter();
  }
  async function leave() {
    if (RUN) {
      const ok = await ask({ title: '實驗還在跑', body: '離開的話會停下來，已經送出的那一步可能還是會扣 credits。', yes: '停下來並離開', no: '留下來', danger: true, safeFirst: true });
      if (!ok) return;
      if (RUN) RUN.ac.abort();
    }
    if (REC.on) recEnd('user');
    stopAll();
    if (W.back) W.back();
  }
  // 畫面被收起來或關掉：停播放、停錄音；離開這一頁就取消還在跑的請求
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (RUN) RUN.hid = true; if (REC.on) recEnd('interrupted'); stopAll(); }
    else if (wake.want) wake.hold();
  });
  window.addEventListener('wos:park', () => { if (REC.on) recEnd('interrupted'); stopAll(); });
  window.addEventListener('pagehide', () => { if (RUN) RUN.ac.abort(); if (REC.on) recEnd('interrupted'); stopAll(); });

  function genderOf(c) { const g = String((c.data && c.data.gender) || ''); return /男|male|^m$/i.test(g) ? 'm' : /女|female|^f$/i.test(g) ? 'f' : ''; }

  // ---------- 開始 ----------
  async function init() {
    // 上次跑到一半就被關掉：照實標成「停了」
    ORDER.forEach((id) => { const R = S.runs[id]; if (R && R.st === 'run') { R.st = 'cancel'; R.err = { code: 'cancelled', detail: '上次跑到一半這一頁被關掉了，那一步可能已經扣了 credits' }; } });
    save();
    CH = []; CH.loaded = false;
    paintAll();
    setTimeout(() => root.classList.remove('sl-enter'), 1200);
    if (!HOST) { CH.loaded = true; ready.api = null; paintAll(); return; }
    try { const r = await HOST.fetch('/api/singlab/ready', { cache: 'no-store' }); ready.api = r.ok; ready.key = r.ok ? !!(await r.json()).key : null; }
    catch (e) { ready.api = false; }
    try {
      const list = await W.api('/api/characters');
      const arr = Array.isArray(list) ? list : (list && (list.characters || list.items)) || [];
      CH = arr.filter((c) => c && c.data && c.data.voice && c.data.voice.provider === 'elevenlabs' && c.data.voice.voiceId).map((c) => ({ id: c.id, name: c.name || c.data.name || '（沒有名字）', data: c.data }));
    } catch (e) { CH = []; }
    CH.loaded = true;
    if (!CH.some((c) => c.id === S.cast.ta)) S.cast.ta = CH[0] ? CH[0].id : '';
    if (!CH.some((c) => c.id === S.cast.tb)) S.cast.tb = (CH.find((c) => c.id !== S.cast.ta) || CH[0] || {}).id || '';
    if (!S.cast.g) { const c = CH.find((x) => x.id === S.cast.ta); S.cast.g = c ? genderOf(c) : ''; }
    save();
    paintAll();
    if (ready.key) refreshCredits();
  }

  // 測試用（只讀的純函式）
  window.SingLabTest = { adtsHeader, unzip, multipart, wav, loopMp3, frameLen, stripId3, classify, corrAt, pickStems, summary, state: () => S, get peak() { return PEAK; }, get run() { return RUN ? RUN.id : AFTER ? 'after' : null; }, get rec() { return REC.on; } };
  init();
})();
