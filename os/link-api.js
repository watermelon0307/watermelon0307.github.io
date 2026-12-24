/* 真人好友 · 資料層（window.WarmthLink）
 *
 * 用好友碼加真人朋友、私聊、群聊、紅包轉帳、帶自己的角色進聊天室。畫面在 os/Link.html（link.js）。
 * 後端是 Supabase 的資料庫函式 warmth_link_*（supabase/migrations/20270104_warmth_link.sql），這裡只是把它們包成 Promise：
 *   POST <supabaseUrl>/rest/v1/rpc/warmth_link_<名字>，帶 apikey 與登入的 access token。
 * 伺服器的錯誤訊息開頭是代碼（LINK_XXX: 中文說明），這裡拆成 e.code 與 e.message。
 *
 * WarmthLink.ready() → { state, me?, msg }
 *   signedOut    沒有登入雲端帳號（示範帳號也算：沒有雲端身分就不能加好友）
 *   notDeployed  這個版本沒有設定後端，或資料庫還沒套用好友系統的那一份（函式不存在）
 *   offline      連不上
 *   ok           可以用了；me＝{ id, code, nickname, avatar }
 *
 * Supabase Realtime 僅通知變更，內容走原本的 RPC；不支援時退回輪詢。
 * 圖片在這台裝置上先縮到最長邊 1280、400 KB 以內才送出；頭像縮成 256 見方。
 * 要登入 WARMTH 帳號；在主畫面（外殼）裡打開才拿得到登入狀態。登入的 token 不寫進 log。
 */
(function () {
  'use strict';
  if (window.WarmthLink) return;
  var TOP = (function () { try { return window.top && window.top.location.origin === location.origin ? window.top : window; } catch (e) { return window; } })();
  var IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;

  function cfg() { var c = (TOP && TOP.YOWEN_AUTH_CONFIG) || window.YOWEN_AUTH_CONFIG || {}; return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') }; }
  function yid() { return (TOP && TOP.YowenID) || null; }
  /** 登入憑證。連不上登入服務（不是登入失效）丟 NET：畫面說「連不上」，不會叫人重新登入 */
  function token() {
    var Y = yid(); if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; }).then(function (x) {
      if (!x && session() && (navigator.onLine === false || (Y.status && Y.status().lost))) throw err('NET', '連不上伺服器，請檢查網路後再試');
      return x;
    });
  }
  function session() { var Y = yid(); try { var s = Y && Y.session ? Y.session() : null; return s && s.id ? s : null; } catch (e) { return null; } }
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }
  /** 舊的伺服器訊息、以前存下來的系統訊息還寫著「聯機好友」：畫面上一律說好友 */
  function tidy(s, meta) {
    s = String(s || '').replace(/聯機(?=好友|群聊|名片|暱稱)/g, '');
    var due = meta && meta.closing && new Date(meta.closing);   // 註銷日期：伺服器照台灣時間寫，換成這台裝置的時區，才會跟好友頁寫同一天
    return due && !isNaN(due) ? s.replace(/[0-9]+ 月 [0-9]+ 日/, (due.getMonth() + 1) + ' 月 ' + due.getDate() + ' 日') : s;
  }
  /** 伺服器回來的物件都做個記號：裡面是別人寫的資料，只能當內容。畫面工具（os/social/dom.mjs 的 h）看到記號就不會把它當成屬性，
   *  所以有人在該寫字的地方存了 { onclick:… }、{ style:… }，也不會在看的人那裡執行或蓋住整頁。跟 dom.mjs 的 asContent 同一個記號。 */
  var DATA = Symbol.for('warmth.data');
  function asContent(x) {
    for (var todo = [x], o, k; todo.length;) {
      o = todo.pop(); if (!o || typeof o !== 'object' || o[DATA]) continue;
      if (!Array.isArray(o)) Object.defineProperty(o, DATA, { value: true });
      for (k in o) if (o[k] && typeof o[k] === 'object') todo.push(o[k]);
    }
    return x;
  }
  /** 一行預覽用：拿掉排版的記號（粗體、標題、清單、表格框線、連結網址）。看不出是排版的字原樣不動；伺服器把換行壓成空白、切到一半的也認得。
   *  完整的規則在 os/link/format.mjs（泡泡用的），這裡只求「不要把記號露出來」。 */
  function gist(s) {
    s = String(s || ''); if (!/[*~`|$[>#-]/.test(s)) return s;
    var out = s, cut = s.length > 27, word = /[\p{L}\p{N}]/u, edge = function (c) { return !c || !word.test(c); };
    var swap = function (re, fine) { out = out.replace(re, function (all, v, at, text) { var a = text[at - 1], b = text[at + all.length]; return word.test(v) && !(a && /[\w*~`]/.test(a)) && !(b && /[\w*~`]/.test(b)) && fine(v, edge(a) && edge(b), all === text.trim()) ? v : all; }); };
    out = out.replace(/(^|\s)```[\w+-]*\s+([^]*?)\s*(?:```(?!\S)|$)/g, '$1$2').replace(/\$\$([^$]+)\$\$/g, function (all, v) { return /\\[a-z]{2,}/i.test(v) ? '[公式]' : /[\^_=+]/.test(v) ? v.trim() : all; });
    if (/(^|\s)\|(?:\s*:?-{2,}:?\s*\|)+/.test(out) || /^\|[^|\n]+\|[^|\n]+\|/.test(out)) out = out.replace(/\|(?:\s*:?-{2,}:?\s*\|)+/g, ' ').replace(/(^|[^\\])\|/g, '$1 ').replace(/\\\|/g, '|').replace(/\s:?-{2,}:?\s*$/, '').replace(/[^\S\n]+/g, ' ').trim();
    if (/^\s*#{1,6}\s+\S+\s+\S/.test(out)) out = out.replace(/(^|\s)#{1,6}\s+(?=\S)/g, '$1');
    if (/^\s*[-*]\s+(?:\[[ xX]\]\s|\S[^]*\s[-*]\s+\S)/.test(out) || /\n\s*[-*]\s+\S[^\n]*\n\s*[-*]\s+\S/.test(out)) out = out.replace(/(^|\s)[-*]\s+(?:\[[ xX]\]\s+)?(?=\S)/g, '$1');
    out = out.replace(/(^|\n)\s*>\s+(?=[\p{L}「『])/gu, '$1').replace(/\[([^[\]\n]+)\]\(https:\/\/[^\s()]*(?:\)|$)/g, '$1');
    swap(/\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*/g, function (v, both) { return both || !/[，。！？；,!?;\s]/.test(v); });
    swap(/\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, function (v, both) { return both && /[\u3040-\u9fff\uac00-\ud7af]|\p{L}[^]*\p{L}/u.test(v) && !/[´゜゚ﾟ≧≦▽∀ﾉ]/.test(v); });
    swap(/~~([^\s~](?:[^~\n]*[^\s~])?)~~/g, function (v, both, whole) { return both && !whole; });   // 整句只有 ~~晚安~~ 是語氣
    swap(/`([^`\n]+)`/g, function (v, both) { return !/´/.test(v) && !(both && v.length < 4 && /\(`/.test(out)); });   // (`Д`)
    return cut ? out.replace(/(^|[^\w*~`])(?:\*\*|~~|`)(?=[^\s*~`][^*~`]{3,}$)/, '$1') : out;
  }

  // ---------- 呼叫函式 ----------
  const account = () => session()?.id || '';
  let bound = account(), generation = 0, welcome = 0, KEPT;
  const subscriptions = new Set();
  function track(unsubscribe) {
    const stop = () => {
      if (subscriptions.delete(stop)) unsubscribe();
    };
    subscriptions.add(stop);
    return stop;
  }
  // Keep the sign-in generation as well as the account ID. Logging out
  // and returning to the same account must retire every old continuation.
  function bind(owner) {
    generation++;
    bound = owner;
    ME = null; KEPT = undefined; readyP = null; readyAt = 0;
    received.clear(); faces.clear(); inside.clear();
    // Include pending provider calls, room cursors and list timers.
    for (const stop of [...subscriptions]) {
      try { stop(); } catch { /* A provider may already have shut down. */ }
    }
  }
  function stale() { return err('AUTH', '帳號已變更，請重新開啟聊天'); }
  function signedOut() { return { state: 'signedOut', msg: stale().message }; }
  /** 拿過的頭像不再傳：聊天列表每 20 秒、每來一則訊息就問一次，聊天室每次打開都會問，好友多、群大的時候頭像一次就是好幾 MB。
      伺服器每張頭像附一個短碼 face，手上那張還是同一個就不送，從這裡補回去。舊的伺服器不認得 p_known，就照以前的問法 */
  const faces = new Map(), inside = new Map(); let lean = true;   // inside：聊天室 → 上次問到裡面有誰
  const byId = (list) => (list || []).filter(Boolean).map((x) => [x.id, x]);
  const everyone = (r) => byId([r, r.main, r.peer].concat(r.members || [])).concat((r.guests || []).map((g) => ['g:' + g.owner + ':' + g.key, g]));
  const LEAN = { rooms: (r) => byId((r.rooms || []).map((o) => o.peer || o)), friends: (r) => byId(r.friends), room: everyone, group_get: everyone };
  const learn = (list) => { for (const [id, x] of list) if (x.avatar && x.face) faces.set(id, { face: x.face, avatar: x.avatar }); };
  /** 這台留著的那份聊天室資料（os/social/last.mjs、mini/host.mjs）：裡面的頭像算手上有的 */
  function knew(info, room) { const me = account(); if (!info?.id || (bound && bound !== me)) return; if (!bound && me) bind(me); const list = everyone(info); learn(list); inside.set(room || info.id, list.map((x) => x[0])); }
  function slim(name, args, signal) {
    const had = new Map(faces), room = args?.p_room, known = {};
    for (const id of room ? inside.get(room) || [] : had.keys()) if (had.has(id)) known[id] = had.get(id).face;
    return rpc(name, { ...args, p_known: known }, signal).then((r) => {
      const list = r ? LEAN[name](r) : []; learn(list);
      for (const [id, x] of list) if (!x.avatar && x.face && had.get(id)?.face === x.face) x.avatar = had.get(id).avatar;
      if (room) inside.set(room, list.map((x) => x[0]));
      return r;
    }, (e) => { if (e.code !== 'MISSING') throw e; lean = false; return rpc(name, args, signal); });
  }
  function rpc(name, args, signal) {
    if (lean && Object.hasOwn(LEAN, name) && !args?.p_known) return slim(name, args, signal);
    const owner = account();
    if (bound && bound !== owner) return Promise.reject(stale());
    if (!bound && owner) bind(owner);
    const revision = generation, current = () => generation === revision && account() === owner;
    var c = cfg();
    if (!c.url) return Promise.reject(err('MISSING', '這個版本沒有接上雲端，好友功能用不了'));
    return token().then(function (tok) {
      if (!tok || !current()) throw err('AUTH', '要先登入 WARMTH 雲端帳號');
      if (signal?.aborted) throw err('NET', '已中止連線');
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }; if (c.key) h.apikey = c.key;
      return fetch(c.url + '/rest/v1/rpc/warmth_link_' + name, { method: 'POST', headers: h, body: JSON.stringify(args || {}), signal: signal || window.AbortSignal?.timeout?.(30000) }).then(function (r) {
        return r.text().then(function (s) {
          var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
          if (!current()) throw stale();
          if (r.ok) return asContent(j);
          var raw = String((j && (j.message || j.msg || j.error_description || j.error)) || ''), m = /^(LINK_[A-Z_]+)\s*:?\s*([\s\S]*)$/.exec(raw);
          if (m && m[1] === 'LINK_AUTH') dropped();
          if (m) throw err(m[1], tidy(m[2]) || m[1]);
          var pg = String((j && j.code) || '');
          // Only an explicit PostgREST "function missing" permits using
          // the older send API. Never retry a network or permission failure.
          if (name === 'history_page' && r.status === 404 && pg === 'PGRST202') throw err('LOOKUP_MISSING','此版本尚未支援群內發言者標示');
          if (name === 'call_checks' && r.status === 404 && pg === 'PGRST202') throw err('CALL_CHECK_MISSING', '尚未提供群聊引用核對');
          if (name === 'direct_checks' && r.status === 404 && pg === 'PGRST202') throw err('DIRECT_CHECK_MISSING', '尚未提供點名訊息核對');
          if (name === 'send_turn' && r.status === 404 && pg === 'PGRST202') throw err('TURN_MISSING', '尚未提供回合確認');
          if (r.status === 404 || pg === 'PGRST202' || pg === '42883' || /could not find the function|does not exist/i.test(raw)) throw err('MISSING', '好友功能還沒開通');
          if (r.status === 401 || r.status === 403 || pg === 'PGRST301' || /jwt/i.test(raw)) throw err('AUTH', '登入過期了，請重新登入');
          if (r.status === 413 || /too large|payload/i.test(raw)) throw err('LINK_TOO_BIG', '內容太大了，傳不上去');
          throw err('HTTP', r.status >= 500 ? '伺服器暫時有狀況，等一下再試' : '沒有成功（' + r.status + '）');
        });
      }, function () { throw err('NET', '連不上伺服器，請檢查網路後再試'); });
    });
  }

  // 這台被別台登出了：權杖還沒到期，畫面自己不會知道。請登入元件確認一次，真的失效就顯示「重新登入」
  let droppedAt = 0;
  function dropped() {
    if (Date.now() - droppedAt < 30000) return; droppedAt = Date.now();
    try { (window.top.YowenID || window.YowenID).dropped().catch(function () { /* 下次再試 */ }); } catch (e) { /* 略過 */ }
  }

  // Same account and login generation as signalling. No caching a bearer
  // token or returning it to the call UI. POST only on explicit call setup.
  async function voiceRoute(grant,signal) {
    const owner=account(), c=cfg();
    if (!owner || (bound && bound!==owner)) throw stale();
    if (!bound) bind(owner);
    if (!c.url) throw err('MISSING','未連線到雲端');
    const revision=generation;
    const guard=()=>{
      if (revision!==generation || account()!==owner || signal?.aborted) throw stale();
      if (ctrl.signal.aborted) throw err('LINK_ROUTE','中繼連線已逾時');
      if (protectedMode()) throw err('LINK_CALL_PROTECTED','帳號保護已限制即時通話');
    };
    const ctrl=new AbortController(), abort=()=>ctrl.abort();
    guard();
    const stop=track(abort);
    const timer=setTimeout(abort,6500);
    signal?.addEventListener('abort',abort,{once:true});
    try {
      const headers=c.key?{apikey:c.key}:{};
      if (grant) {
        const tok=await token();
        guard();
        if (!tok) throw stale();
        headers.Authorization='Bearer '+tok;
        headers['Content-Type']='application/json';
      }
      const response=await fetch(c.url+'/functions/v1/voice-route',{
        method:grant?'POST':'GET',headers,cache:'no-store',credentials:'omit',redirect:'error',
        signal:ctrl.signal,body:grant?JSON.stringify(grant):undefined
      });
      const j=await response.json().catch(()=>null);
      guard();
      if (response.status===404 || (response.status===503 && j?.error==='unconfigured')) return null;
      if (response.status===401) throw stale();
      if (response.status===403) throw err('LINK_ROUTE_DENIED','通話已結束或授權已失效');
      if (response.status===429) throw err('LINK_RATE','中繼連線已達上限，請稍後再試');
      if (!response.ok || j?.ok!==true || j.v!==1) throw err('LINK_ROUTE','中繼服務暫時無法使用');
      return j;
    } catch(e) {
      guard();
      if (typeof e.code==='string') throw e;
      throw err('LINK_ROUTE','中繼服務暫時無法使用');
    } finally {
      signal?.removeEventListener('abort',abort);
      clearTimeout(timer);
      stop();
    }
  }

  // ---------- 我的名片 ----------
  var ME = null, readyP = null, readyAt = 0, ME_KEY = 'warmth.acct.social.me';
  /** 我的名片在這台裝置留一份：還沒連上時也知道「我」是誰，留著的聊天才分得出哪邊是自己說的（os/social/last.mjs） */
  function keepMe(me) { ME = me; KEPT = undefined; try { localStorage.setItem(ME_KEY, JSON.stringify({ u: account(), t: Date.now(), v: me })); } catch (e) { /* 空間不夠：不留 */ } return me; }
  function keptMe() { if (KEPT === undefined) { try { var j = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); KEPT = j && j.u === account() ? j.v : null; } catch (e) { KEPT = null; } } return KEPT; }
  function protectedMode() {
    try { return !!JSON.parse(localStorage.getItem('warmth.acct.minor') || 'null')?.at; } catch { return false; }
  }
  async function protect() {
    if (!protectedMode()) return;
    // Apply privacy choices without uploading an age or the user's original statement.
    // Same list as warmth_link__can() on the server: every way a stranger could find or write to this account.
    await rpc('privacy',{p_options:{presence:'hidden',searchable:false,handle:false,uid:false,phone:false,group:false,card:false,strangers:false,mood:false}});
  }
  function host() { try { return window.WOS && window.WOS.live && window.WOS.api ? window.WOS : null; } catch (e) { return null; } }
  /** App 裡現有的暱稱與頭像（第一次用好友系統時帶過去；之後在個人資料裡自己改） */
  function localProfile() {
    var s = session() || {}, W = host(), base = { nick: String(s.nick || '旅人').slice(0, 24), avatar: '' };
    if (!W) return Promise.resolve(base);
    return W.api('/api/user').then(function (u) {
      var nick = String((u && (u.nickname || u.name)) || base.nick || '').slice(0, 24);
      return avatarFrom(u && u.avatar).then(function (av) { return { nick: nick, avatar: av }; }, function () { return { nick: nick, avatar: '' }; });
    }, function () { return base; });
  }
  function ready(force) {
    const owner = account();
    if (bound && bound !== owner) return Promise.resolve(signedOut());
    if (!bound && owner) bind(owner);
    if (readyP && !force && Date.now() - readyAt < 4000) return readyP;
    const revision = generation, attempt = ++welcome;
    const current = () => attempt === welcome && generation === revision && owner === account();
    readyAt = Date.now();
    var c = cfg(), Y = yid();
    if (!c.url) { ME = null; return (readyP = Promise.resolve({ state: 'notDeployed', msg: '這個版本沒有接上雲端，好友功能用不了。' })); }
    readyP = token().then(function (tok) {
      if (!current()) return signedOut();
      if (!tok || !owner) {
        ME = null;
        var demo = !!session() && Y && Y.mode && Y.mode !== 'supabase';
        return { state: 'signedOut', msg: demo ? '現在用的是只存在這台裝置的帳號，沒有雲端身分。用 WARMTH 雲端帳號登入後就能加好友。' : '登入 WARMTH 帳號之後，才能用好友碼加朋友、一起聊天。' };
      }
      var p = ME ? Promise.resolve({ nick: null, avatar: null }) : localProfile();
      return p.then(function (lp) {
        if (!current()) throw stale();
        return rpc('hello', { p_nick: lp.nick || null, p_avatar: lp.avatar || null });
      }).then(function (me) {
        if (!current()) return signedOut();
        protect().catch(function () { /* 下次打開再設 */ });   // 名片可能是現在才建立的：聊天首頁啟動時設的那一次還沒有名片
        keepMe(me); return { state: 'ok', me: me, msg: '' };
      }, function (e) {
        if (!current()) return signedOut();
        ME = null;
        if (e.code === 'MISSING') return { state: 'notDeployed', msg: '伺服器那邊還沒準備好。開通之後，這裡就能加好友。' };
        if (e.code === 'AUTH' || e.code === 'LINK_AUTH') return { state: 'signedOut', msg: '登入過期了，請重新登入 WARMTH 帳號。' };
        if (e.code === 'LINK_HELD') return { state: 'held', msg: e.message };   // 檢舉處理後停用：帳號安全、匯出、註銷仍可開
        if (e.code === 'LINK_SECOND') {   // 別台開了兩步驟驗證：在外殼問一次 6 位數，過了再開
          return Promise.resolve(Y && Y.provider && Y.provider()).then(function (P) { return P && P.secondFactor && P.secondFactor.ask(); }).then(function (ok) { if (!ok) throw e; readyP = null; return ready(true); }).catch(function () { return { state: 'signedOut', msg: '請重新登入，並完成兩步驟驗證。' }; });
        }
        if (e.code === 'NET') return { state: 'offline', msg: '現在連不上伺服器。檢查一下網路，再試一次。' };
        return { state: 'offline', msg: e.message || '現在用不了，等一下再試。' };
      });
    }, function (e) { if (!current()) return signedOut(); ME = null; return { state: 'offline', msg: e.message }; });   // 連登入服務都連不上
    return readyP;
  }

  // ---------- 圖片 ----------
  function okImg(u) { return typeof u === 'string' && u.length < 600000 && IMG_RE.test(u) ? u : ''; }
  function loadImage(src) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { if (im.naturalWidth > 0) res(im); else rej(err('IMG', '這張圖讀不出來')); };
      im.onerror = function () { rej(err('IMG', '這張圖讀不出來')); };
      im.src = src;
    });
  }
  function blobURL(src) {
    // /uploads/…（頁內上傳的圖）要跟外殼拿；data: 與 blob: 直接用
    if (src instanceof Blob) return Promise.resolve({ url: URL.createObjectURL(src), revoke: true });
    src = String(src || '');
    if (/^(data:image\/|blob:)/.test(src)) return Promise.resolve({ url: src, revoke: false });
    var W = host();
    if (/^\/(uploads|api)\//.test(src) && W && W.host && W.host.fetch) {
      return Promise.resolve(W.host.fetch(src)).then(function (r) { if (!r || !r.ok) throw err('IMG', '這張圖讀不出來'); return r.blob(); }).then(function (b) { return { url: URL.createObjectURL(b), revoke: true }; });
    }
    if (/^(avatars|\.\.\/avatars|\/)[^:]*$/.test(src) || /^https?:/.test(src)) {
      return fetch(src).then(function (r) { if (!r.ok) throw err('IMG', '這張圖讀不出來'); return r.blob(); }).then(function (b) { return { url: URL.createObjectURL(b), revoke: true }; }, function () { throw err('IMG', '這張圖讀不出來'); });
    }
    return Promise.reject(err('IMG', '這張圖讀不出來'));
  }
  function draw(im, w, h, sx, sy, sw, sh) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.drawImage(im, sx || 0, sy || 0, sw || im.naturalWidth, sh || im.naturalHeight, 0, 0, w, h);
    return cv;
  }
  /** 把圖片縮到 max 位元組以內的 JPEG data URL：side＝最長邊。一路降品質、再縮尺寸，縮不進去就報錯 */
  function shrink(src, side, max, square) {
    return blobURL(src).then(function (b) {
      return loadImage(b.url).then(function (im) {
        var nw = im.naturalWidth, nh = im.naturalHeight, out = '', w = 0, h = 0, s = side;
        for (var round = 0; round < 6 && !out; round++) {
          var cv;
          if (square) { var m = Math.min(nw, nh); w = h = Math.min(s, m); cv = draw(im, w, h, (nw - m) / 2, (nh - m) / 2, m, m); }
          else { var k = Math.min(1, s / Math.max(nw, nh)); w = Math.max(1, Math.round(nw * k)); h = Math.max(1, Math.round(nh * k)); cv = draw(im, w, h); }
          for (var q = 0.86; q >= 0.5; q -= 0.12) { var d = cv.toDataURL('image/jpeg', q); if (d.length <= max) { out = d; break; } }
          s = Math.round(s * 0.75);
        }
        if (b.revoke) try { URL.revokeObjectURL(b.url); } catch (e) { /* 略過 */ }
        if (!out || !IMG_RE.test(out)) throw err('IMG', '這張圖太大了，縮不下來');
        return { img: out, w: w, h: h };
      }, function (e) { if (b.revoke) try { URL.revokeObjectURL(b.url); } catch (e2) { /* 略過 */ } throw e; });
    });
  }
  function compress(file) { return shrink(file, 1280, 400 * 1024 - 2048); }
  function avatarFrom(src, max) { if (!src) return Promise.resolve(''); return shrink(src, 256, (max || 190 * 1024), true).then(function (r) { return r.img; }); }
  /** 表情：縮到 200 以內、100 KB 以內（動圖只留第一格）。透明的地方要留著，所以存 PNG，太大才用 WebP；都不行才退回白底 JPEG */
  function stickerFrom(src) {
    return blobURL(src).then(function (b) {
      return loadImage(b.url).then(function (im) {
        var out = '', max = 96 * 1024;
        for (var s = 200; s >= 96 && !out; s = Math.round(s * 0.8)) {
          var k = Math.min(1, s / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
          var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
          var png = cv.toDataURL('image/png'); if (png.length <= max) { out = png; break; }
          var webp = cv.toDataURL('image/webp', 0.86); if (/^data:image\/webp/.test(webp) && webp.length <= max) out = webp;
        }
        if (b.revoke) try { URL.revokeObjectURL(b.url); } catch (e) { /* 略過 */ }
        return out && IMG_RE.test(out) ? out : shrink(src, 200, max).then(function (r) { return r.img; });
      });
    });
  }

  // Server signals never carry message content. Do not advance a cursor on a socket event.
  function listen(cb) {
    let stopped = false, off;
    const owner = account();
    if (!bound && owner) bind(owner);
    const revision = generation;
    const current = () => !stopped && revision === generation && !!owner && owner === bound && owner === account();
    const call = (topic, stage) => { if (current()) cb(topic, false, stage); };
    const stop = track(() => {
      stopped = true;
      window.removeEventListener('pagehide',stop);
      window.removeEventListener('online',sync);
      try { off?.(); } catch { /* native bridge closed */ }
    });
    Promise.resolve().then(() => current() && yid()?.provider?.()).then(p => {
      if (current()) return p?.watchFriends?.(call);
    }).then(fn => {
      if (!current()) { stop(); fn?.(); return; }
      off = fn;
      if (!fn) call('fallback');
    }).catch(() => call('fallback'));
    function sync() { if (current()) cb('sync', true); }
    window.addEventListener('online',sync);
    window.addEventListener('pagehide',stop);
    return stop;
  }
  // ---------- 即時喚醒與補抓 ----------
  function hidden() {
    try { if (document.hidden) return true; } catch (e) { /* 略過 */ }
    try { if (TOP !== window && TOP.document.hidden) return true; } catch (e) { /* 略過 */ }
    var H = document.documentElement;
    return H.classList.contains('wos-covered') || H.classList.contains('wos-parked');
  }
  var FAST = 3000, SLOW = 8000, IDLE_MS = 120000, LIST_MS = 20000;
  // A failed acknowledgement can be retried by the next refresh. Do not mark a preview as read.
  const received = new Set();
  function acknowledge(ids) {
    if (hidden()) return;
    const batch=ids.filter(id=>!received.has(id)).slice(0,100);
    if (!batch.length) return;
    for (const id of batch) received.add(id);
    if (received.size>1500) for (const id of [...received].slice(0,500)) received.delete(id);
    const revision = generation;
    rpc('delivered',{p_ids:batch}).catch(()=>{
      if (revision === generation) for (const id of batch) received.delete(id);
    });
  }
  /** 盯著一個聊天室：有新訊息叫 onMessages(list, info)；群資料變了叫 onRev(rev)；不在裡面了叫 onGone(e)。回傳 { stop, poke, now, after } */
  function watchRoom(room, opt) {
    opt = opt || {};
    var after = opt.after || 0, rev = opt.rev || 0, seen = -1, delivered = -1, cleared = opt.cleared||0, stopped = false, timer = 0, busy = false, last = Date.now(), fails = 0;
    let again = false, live = false, joinChecks = 0, due = Infinity;
    const off = listen((topic, networkOnly, stage) => {
      if (topic === 'fallback') {
        if (!live && !joinChecks) return;
        joinChecks = 0;
        live = false;   // 接手已排到 16 秒後的保底檢查，立即回到輪詢。
      } else if (networkOnly || stage === 'joining') {
        // 連上網路或加入頻道時，資料庫通知可能尚未啟用。
        live = false;
        joinChecks = stage === 'joining' ? 2 : 0;
      } else {
        live = true;
        joinChecks = 0;
      }
      if (topic === 'typing') { if (!hidden()) opt.onTyping?.(); return; }
      if (topic === 'plans') { if (!hidden()) opt.onPlans?.(); return; }
      if (topic === 'activity' || topic === 'isles' || topic === 'coast' || topic === 'play' || topic === 'casebook' || topic === 'studio' || topic === 'table' || topic === 'table_voice' || topic === 'air' || topic === 'air_voice' || topic === 'mini' || topic === 'mood' || topic === 'meet' || topic === 'party' || topic === 'prefs' || topic === 'ai' || topic === 'moment' || topic === 'home' || topic === 'stage') return;
      if (busy) again = true; else plan(40,true);
    });
    function plan(ms, earlier) {
      const at = Date.now() + ms;
      if (stopped || (earlier && due <= at)) return;
      clearTimeout(timer);
      due = at;
      timer = setTimeout(tick, ms);
    }
    function next() { return fails ? Math.min(30000, FAST * Math.pow(2, fails)) : (Date.now() - last > IDLE_MS ? SLOW : FAST); }
    function tick() {
      due = Infinity;
      if (stopped) return;
      if (hidden() || busy) { plan(FAST); return; }
      busy = true;
      rpc('messages', { p_room: room, p_after: after, p_limit: 100 }).then(function (r) {
        busy = false; fails = 0;
        if (stopped || !r) return;
        opt.onOk?.();
        var L = r.messages || [];
        // 畫面那邊的處理出錯也不能讓輪詢停下來
        try {
          if (L.length) { after = Math.max(after, L[L.length - 1].id); last = Date.now(); if (opt.onMessages) opt.onMessages(L, r); }
          if (r.rev && r.rev !== rev) { var first = !rev; rev = r.rev; if (!first && opt.onRev) opt.onRev(r.rev); }
          if (r.cleared > cleared) { cleared=r.cleared; opt.onClear?.(cleared); }
          if (r.seen !== seen || r.delivered !== delivered) {
            seen=r.seen; delivered=r.delivered; opt.onSeen?.(seen,delivered);
          }
          acknowledge(L.filter(m=>m.sender!==ME?.id && !m.recalled && m.kind!=='system').map(m=>m.id));
        } catch (x) { try { console.warn('[link] 處理新訊息時出錯', x && x.message); } catch (y) { /* 略過 */ } }
        // 前兩次短檢查分別接住新話與快速回覆。舊服務若沒有就緒通知，
        // 維持正常輪詢直到收到真正的更新，避免長時間密集查詢。
        if (r.more || again) plan(40);
        else if (joinChecks) { plan(joinChecks === 2 ? 300 : 520); joinChecks--; }
        else plan(live ? 16000 : next());
        again = false;
      }, function (e) {
        busy = false;
        if (stopped) return;
        if (e.code === 'LINK_FORBIDDEN') { stop(); if (opt.onGone) opt.onGone(e); return; }
        fails = Math.min(4, fails + 1); if (opt.onError) opt.onError(e);
        plan(next());
      });
    }
    function wake() { if (!stopped && !hidden()) { clearTimeout(timer); tick(); } }
    document.addEventListener('visibilitychange', wake); document.addEventListener('wos:uncovered', wake); document.addEventListener('wos:shown', wake);
    const stop = track(() => {
      stopped = true;
      off(); clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('wos:uncovered', wake);
      document.removeEventListener('wos:shown', wake);
    });
    plan(opt.first == null ? FAST : opt.first);
    return {
      stop,
      poke: function () { last = Date.now(); },                       // 使用者有動作：回到 3 秒一次
      now: function () { last = Date.now(); if (busy) again = true; else { clearTimeout(timer); tick(); } },   // 馬上問一次（剛送出訊息之後）
      bump: function (id) { if (id > after) after = id; },            // 自己送出的那一則不用再拿
      after: function () { return after; }
    };
  }
  /** 盯著聊天列表與「新的好友」：每 20 秒一次（被蓋住就停）。cb({ rooms, requests }) */
  function watchList(cb, onError) {
    var stopped = false, timer = 0, busy = false, again = false;
    const off = listen(topic => {
      if (['fallback','plans','activity','typing','isles','coast','play','casebook','studio','table','table_voice','air','air_voice','mini','mood','meet','party','prefs','ai','moment','home','stage'].includes(topic)) return;
      if (busy) { again=true; return; }
      clearTimeout(timer); timer=setTimeout(tick,100);
    });
    function tick() {
      if (stopped) return;
      if (hidden() || busy) { timer = setTimeout(tick, 4000); return; }
      busy = true;
      Promise.all([rpc('rooms', {}), rpc('requests', {})]).then(function (r) {
        busy = false; if (stopped) return;
        badgeSave(r[0].rooms, r[1].incoming);
        acknowledge((r[0].rooms||[]).filter(r=>r.kind==='direct' && r.unread && r.last && !r.last.mine && r.last.kind!=='system').map(r=>r.last.id));
        try { cb({ rooms: r[0].rooms || [], requests: r[1] || { incoming: [], outgoing: [] } }); } catch (x) { try { console.warn('[link] 更新列表時出錯', x && x.message); } catch (y) { /* 略過 */ } }
        if (!stopped) timer = setTimeout(tick, again ? 100 : LIST_MS);
        again=false;
      }, function (e) { busy = false; if (stopped) return; if (onError) onError(e); if (!stopped) timer = setTimeout(tick, LIST_MS); });
    }
    function wake() { if (!stopped && !hidden() && !busy) { clearTimeout(timer); tick(); } else if (busy) again = true; }
    document.addEventListener('visibilitychange', wake); document.addEventListener('wos:uncovered', wake); document.addEventListener('wos:shown', wake);
    const stop = track(() => {
      stopped = true;
      off(); clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('wos:uncovered', wake);
      document.removeEventListener('wos:shown', wake);
    });
    tick();
    return { stop, now: wake };
  }

  // ---------- 入口的小紅點（聊天首頁用） ----------
  var BADGE_KEY = 'warmth.link.badge';
  function badgeSave(rooms, incoming) {
    var n = 0; (rooms || []).forEach(function (r) { if (!r.muted) n += r.unread || 0; });
    try { localStorage.setItem(BADGE_KEY, JSON.stringify({ u: (session() || {}).id || '', unread: n, requests: (incoming || []).length, rooms: (rooms || []).length, at: Date.now() })); } catch (e) { /* 略過 */ }
  }
  /** 沒讀的訊息＋新的好友申請。沒登入、沒開通都回 0，不報錯 */
  function badge() {
    if (!cfg().url) return Promise.resolve({ unread: 0, requests: 0, total: 0 });
    return rpc('badge', {}).then(function (b) {
      var o = { unread: (b && b.unread) || 0, requests: (b && b.requests) || 0 }; o.total = o.unread + o.requests;
      try { localStorage.setItem(BADGE_KEY, JSON.stringify({ u: (session() || {}).id || '', unread: o.unread, requests: o.requests, at: Date.now() })); } catch (e) { /* 略過 */ }
      return o;
    }, function () { return { unread: 0, requests: 0, total: 0 }; });
  }

  function cid() { return window.crypto?.randomUUID?.() || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var A = function (name, map) { return function () { var a = arguments; return rpc(name, map ? map.apply(null, a) : {}); }; };

  // An embedded room uses the top-level identity. Retire its readers
  // when the host signs out, even if the frame is parked in the OS.
  const retire = () => bind(bound);
  const hostDocument = TOP.document;
  const checkOwner = () => { if (bound && bound !== account()) retire(); };
  const attach = () => {
    hostDocument?.addEventListener?.('yowen:logout', retire);
    hostDocument?.addEventListener?.('yowen:authenticated', checkOwner);
  };
  attach();
  if (TOP !== window) {
    window.addEventListener('pagehide', () => {
      hostDocument?.removeEventListener?.('yowen:logout', retire);
      hostDocument?.removeEventListener?.('yowen:authenticated', checkOwner);
    });
    window.addEventListener('pageshow', attach);
  }
  window.WarmthLink = {
    // Only the main inbox can be re-used across logins. A room frame stays bound to its original account.
    bindInbox() {
      const user = account();
      if (bound !== user) bind(user);
    },
    // A local review belongs to this login, even on sign-in with the same ID.
    loginGuard(){
      const user=account();
      if(!bound&&user)bind(user);
      const revision=generation;
      return ()=>!!user&&revision===generation&&user===bound&&user===account();
    },
    ready: ready,
    me: function () { return bound === account() ? ME || keptMe() : null; },
    session: session, protectedMode, protect, voiceRoute,
    rpc: rpc, knew: knew, tidy: tidy, gist: gist,
    okImg: okImg, compress: compress, avatarFrom: avatarFrom, stickerFrom: stickerFrom, imageOf: blobURL, clientId: cid,
    hidden, listen, watchRoom: watchRoom, watchList: watchList, badge: badge,
    // 名片
    setProfile: function (nick, avatar, sign) { return rpc('profile_set', Object.assign({ p_nick: nick == null ? null : nick, p_avatar: avatar == null ? null : avatar }, sign == null ? {} : { p_sign: sign })).then(keepMe); },
    /** 換虹信號。已經有人用回 { taken: true }，名片不變 */
    setHandle: function (handle) { return rpc('handle_set', { p_handle: handle }).then(function (r) { return r && r.taken ? r : keepMe(r); }); },
    resetCode: function () { return rpc('code_reset', {}).then(function (r) { if (ME) ME.code = r.code; return r; }); },
    // 好友
    find: function (code) { return rpc('find', { p_code: code }).then(function (r) { if (!r || !r.found) throw err('LINK_NOT_FOUND', '找不到這個好友碼，確認一下有沒有打錯'); return r; }); },
    request: function (code, note) { return rpc('request', { p_code: code, p_note: note || '' }).then(function (r) { if (r && r.state === 'not_found') throw err('LINK_NOT_FOUND', '找不到這個好友碼，確認一下有沒有打錯'); return r; }); },
    requests: A('requests'),
    respond: A('respond', function (id, yes) { return { p_id: id, p_accept: !!yes }; }),
    cancelRequest: A('request_cancel', function (id) { return { p_id: id }; }),
    friends: function () { return rpc('friends', {}).then(function (r) { return (r && r.friends) || []; }); },
    remark: A('remark', function (id, t) { return { p_friend: id, p_remark: t || '' }; }),
    unfriend: A('unfriend', function (id) { return { p_friend: id }; }),
    block: A('block', function (id) { return { p_user: id }; }),
    unblock: A('unblock', function (id) { return { p_user: id }; }),
    blocks: function () { return rpc('blocks', {}).then(function (r) { return (r && r.blocks) || []; }); },
    // 聊天室
    direct: function (id) { return rpc('direct', { p_friend: id }).then(function (r) { return r.room; }); },
    createGroup: function (name, ids) { return rpc('group_create', { p_name: name || '', p_ids: ids || [] }).then(function (r) { return r.room; }); },
    rooms: function () { return rpc('rooms', {}).then(function (r) { return (r && r.rooms) || []; }); },
    room: A('room', function (id) { return { p_room: id }; }),
    updateRoom: A('room_update', function (id, patch) { return { p_room: id, p_patch: patch || {} }; }),
    invite: A('invite', function (id, ids) { return { p_room: id, p_ids: ids || [] }; }),
    remove: A('remove', function (id, u) { return { p_room: id, p_user: u }; }),
    leave: A('leave', function (id) { return { p_room: id }; }),
    setOwner: A('owner_set', function (id, u) { return { p_room: id, p_user: u }; }),
    guestSet: A('guest_set', function (id, name, avatar, key) { return { p_room: id, p_name: name, p_avatar: avatar || null, p_key: key || '' }; }),
    guestRemove: A('guest_remove', function (id, owner) { return { p_room: id, p_owner: owner || null }; }),
    // 訊息
    sendChecked: A('send_checked', function (id, key, body, epoch, origin, trigger, seen, clientId, stamp) {
      return { p_room: id, p_key: key, p_body: body, p_epoch: epoch, p_origin: origin,
        p_trigger: trigger, p_seen: seen, p_client_id: clientId, p_stamp: stamp };
    }),
    sendTurn: A('send_turn', function (id, key, body, epoch, origin, trigger, seen, clientId) {
      return { p_room: id, p_key: key, p_body: body, p_epoch: epoch, p_origin: origin,
        p_trigger: trigger, p_seen: seen, p_client_id: clientId };
    }),
    send: A('send', function (id, kind, body, meta, clientId) { return { p_room: id, p_kind: kind, p_body: body || '', p_meta: meta || {}, p_client_id: clientId || cid() }; }),
    messages: A('messages', function (id, o) { o = o || {}; return { p_room: id, p_after: o.after == null ? null : o.after, p_before: o.before == null ? null : o.before, p_limit: o.limit || 50 }; }),
    read: A('read', function (id, upto) { return { p_room: id, p_upto: upto == null ? null : upto }; }),
    recall: A('recall', function (mid) { return { p_id: mid }; }),
    clear: A('clear', function (id) { return { p_room: id }; }),
    // 紅包、轉帳
    packet: A('packet', function (id) { return { p_id: id }; }),
    claim: A('packet_claim', function (id) { return { p_id: id }; }),
    refund: A('packet_refund')
  };
})();
