/* 頭像小工具（window.WarmthAvatar）：主畫面「你和 TA」、聊天室裡自己那一側的頭像共用
   - 你的個人頭像存在 App 本機後端的 user.avatar（「我的資料」裡換的；PUT /api/user）。
     上傳的圖片網址是 /uploads/xxx，存在外殼的記憶體裡，iframe 不能直接當網址用，要跟外殼拿回來。
   - src(網址) → Promise<這一頁能直接顯示的網址>：/uploads/ 的換成 blob 網址（同一張只拿一次）；
     data:／blob:／https: 照用；站內路徑（/avatars/xxx.svg）補成完整網址；其他的回 ''。
   - profile() → Promise<{ raw, src, name }>：讀 /api/home/summary?view=avatar 的你。
   - pick() → Promise<data URL>：選一張圖，裁成正方形 320px（JPEG）；取消回 ''。
   - setProfile(dataUrl) → Promise<'/uploads/…'>：上傳、存成個人頭像，通知外殼重讀資料（免得之後存「我的資料」用舊的蓋回去），
     再在 localStorage「warmth.local.meav.at」記一下時間：別的畫面靠 storage 事件知道要重讀（warmth.local.* 不跟雲端存檔走；頭像本身在 App 資料裡，會跟著存檔）。
   - sheet({ note, done(src) })：聊天室點自己頭像時的小面板（看現在的頭像、從相簿換一張）。 */
(function () {
  'use strict';
  if (window.WarmthAvatar) return;
  var W = window.WOS || null, STAMP = 'warmth.local.meav.at';
  // Only revoke object URLs created by this document. Other views may
  // still be using a caller's blob URL, including during a bfcache restore.
  const owner=W?.draftOwner?.(), life=new AbortController();
  const created=new Set(), picking=new Set();
  const live=()=>!life.signal.aborted && W?.isCurrentProfile?.()!==false && W?.draftOwner?.()===owner;
  function check() {
    if (!live()) throw new DOMException('請重新開啟頭像設定','AbortError');
  }
  function localUrl(blob) {
    check();
    const url=URL.createObjectURL(blob);
    created.add(url);
    return url;
  }
  function retire() {
    if (life.signal.aborted) return;
    life.abort();
    close();
    for (const finish of picking) finish('');
    for (const url of created) URL.revokeObjectURL(url);
    created.clear();
    cache=Object.create(null);
  }
  window.addEventListener('pagehide',e=>{ if (!e.persisted) retire(); });
  window.addEventListener('wos:discard',retire,{once:true});
  W?.onOwnerChange?.(retire);
  function shell() { try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) return window.parent; } catch (e) { /* 不同網域 */ } return null; }
  function hostFetch(url, init) {
    if (!live()) return Promise.reject(new DOMException('請重新開啟頭像設定','AbortError'));
    init=Object.assign({},init,{signal:life.signal});
    var P = shell();
    if (P && P.WarmthOS && typeof P.WarmthOS.fetch === 'function') return Promise.resolve(P.WarmthOS.fetch(url, init));
    return window.fetch(url, init);
  }
  function api(path, opts) {
    if (W && typeof W.api === 'function') return W.api(path, Object.assign({},opts,{signal:life.signal}));
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' } };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return hostFetch(path, init).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function toast(m) { try { if (W && W.toast) W.toast(m); } catch (e) { /* 略過 */ } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- 網址 → 能顯示的網址 ----------
  var cache = {};
  function src(raw) {
    if (!live()) return Promise.resolve('');
    var a = typeof raw === 'string' ? raw.trim() : '';
    if (!a) return Promise.resolve('');
    if (/^(data:image\/|blob:)/i.test(a)) return Promise.resolve(a);
    var m = /^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(a);
    if (m && (a.charAt(0) === '/' || a.indexOf(location.origin) === 0)) {
      var p = m[1];
      if (!cache[p]) {
        cache[p] = hostFetch(p).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
          .then(localUrl).catch(function () { delete cache[p]; return ''; });
      }
      return cache[p];
    }
    if (/^https?:/i.test(a) || /^\.?\//.test(a)) { try { return Promise.resolve(new URL(a, (shell() || window).location.href).href); } catch (e) { return Promise.resolve(''); } }
    return Promise.resolve('');
  }

  function profile() {
    const empty={raw:'',src:'',name:''};
    if (!live()) return Promise.resolve(empty);
    return api('/api/home/summary?view=avatar').then(function (d) {
      var u = (d && d.user) || {}, raw = typeof u.avatar === 'string' ? u.avatar.trim() : '';
      return src(raw).then(function (s) { return live() ? { raw:raw,src:s,name:String(u.nickname || u.name || '') } : empty; });
    }, function () { return empty; });
  }

  // ---------- 選圖：裁成正方形 ----------
  function readFile(f, size) {
    return new Promise(function (res, rej) {
      if (!f || !/^image\//.test(f.type || 'image/')) { rej(new Error('請選一張圖片')); return; }
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        try {
          var w = im.naturalWidth || 1, h = im.naturalHeight || 1, s = Math.min(w, h), out = Math.min(size, s), cv = document.createElement('canvas');
          cv.width = out; cv.height = out;
          cv.getContext('2d').drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 0, 0, out, out);
          res(cv.toDataURL('image/jpeg', 0.86));
        } catch (e) { rej(new Error('這張圖片讀不出來')); }
        try { URL.revokeObjectURL(url); } catch (e) { /* 略過 */ }
      };
      im.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) { /* 略過 */ } rej(new Error('這張圖片讀不出來')); };
      im.src = url;
    });
  }
  function pick(size) {
    return new Promise(function (res) {
      if (!live()) { res(''); return; }
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.style.cssText = 'position:fixed;left:-9999px;opacity:0';
      document.body.appendChild(inp);
      var done = false;
      picking.add(fin);
      function fin(v) { if (done) return; done = true; picking.delete(fin); if (inp.parentNode) inp.parentNode.removeChild(inp); res(v); }
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) { fin(''); return; }
        readFile(f, size || 320).then(fin, function (e) { toast(e.message); fin(''); });
      });
      inp.addEventListener('cancel', function () { fin(''); });
      inp.click();
    });
  }

  function dataBlob(d) {
    var m = /^data:([^;,]+);base64,(.*)$/.exec(d || '');
    if (!m) return null;
    var bin = atob(m[2]), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: m[1] });
  }
  async function setProfile(dataUrl) {
    check();
    var b = dataBlob(dataUrl);
    if (!b) return Promise.reject(new Error('這張圖片讀不出來'));
    var fd = new FormData();
    fd.append('file', new File([b], 'avatar.jpg', { type: b.type || 'image/jpeg' }));
    return hostFetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok || !j || !j.url) throw new Error((j && j.error) || '沒有上傳成功'); return j.url; });
    }).then(function (url) {
      check();
      return api('/api/user', { method: 'PUT', body: { avatar: url } }).then(function () {
        cache[url] = Promise.resolve(localUrl(b));
        var P = shell();
        try { if (P) P.dispatchEvent(new P.Event('yw-user-changed')); } catch (e) { /* 略過 */ }
        try { localStorage.setItem(STAMP, String(Date.now())); } catch (e) { /* 略過 */ }
        return url;
      });
    });
  }

  // ---------- 聊天室用的小面板 ----------
  var css = '' +
    '#wma{position:fixed;inset:0;z-index:2147482700;display:flex;align-items:flex-end;justify-content:center;font:400 15px/1.5 var(--wk-sans,-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif);color:var(--wk-ink,#27313D);-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}' +
    '#wma .q-dim{position:absolute;inset:0;background:var(--wk-scrim,rgba(10,14,20,.42));animation:wmaF .25s both}' +
    '#wma .q-sh{position:relative;box-sizing:border-box;width:min(430px,100%);padding:10px 22px calc(18px + env(safe-area-inset-bottom,0px));border-radius:30px 30px 0 0;text-align:center;' +
      'background:var(--wk-surface-solid,#F6F7F9);box-shadow:inset 0 0 0 1px var(--wk-line-2,rgba(60,84,110,.14)),0 -18px 40px -24px rgba(0,0,0,.5);animation:wmaU .3s cubic-bezier(.2,.9,.2,1) both}' +
    '#wma .q-grab{width:38px;height:5px;border-radius:3px;margin:0 auto 14px;background:var(--wk-line-2,rgba(60,84,110,.2))}' +
    '#wma b.q-t{display:block;font:600 19px/1.4 var(--wk-serif,"Noto Serif TC",serif);letter-spacing:.04em}#wma b.q-t:focus{outline:none}' +
    '#wma .q-av{width:96px;height:96px;margin:16px auto 12px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#FFD3DF,#C9BCFF) center/cover no-repeat;color:#4A2A5A;font:600 30px/1 var(--wk-serif,serif);box-shadow:0 0 0 3px var(--wk-surface-solid,#fff),0 0 0 4px var(--wk-line-2,rgba(60,84,110,.16))}' +
    '#wma p{margin:0 auto;max-width:300px;font-size:13.5px;color:var(--wk-ink-2,#5D6B7B)}#wma p+p{margin-top:6px}' +
    '#wma .q-bt{display:flex;gap:10px;margin-top:18px}#wma .q-bt button{height:48px;border:0;border-radius:24px;font:600 16px/1 var(--wk-sans,-apple-system,sans-serif);cursor:pointer}' +
    '#wma .q-bt .q-no{flex:0 0 96px;background:var(--wk-surface-2,rgba(60,84,110,.08));color:var(--wk-ink-2,#5F6E7E)}' +
    '#wma .q-bt .q-ok{flex:1;background:var(--wk-btn,#27313D);color:var(--wk-btn-ink,#FFFFFF);box-shadow:var(--wk-btn-shadow,none)}#wma .q-bt .q-ok[disabled]{opacity:.6}' +
    '@keyframes wmaF{from{opacity:0}}@keyframes wmaU{from{transform:translateY(100%)}}' +
    '@media (prefers-reduced-motion:reduce){#wma .q-dim,#wma .q-sh{animation:none}}';
  var cur = null;
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.key, true);
    if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    try { if (c.back && c.back.focus) c.back.focus(); } catch (e) { /* 略過 */ }
  }
  /** o：{ src: 現在顯示的頭像（可省略，會自己讀）, note: 多一行說明, done(src, url) } */
  function sheet(o) {
    if (!live()) return;
    o = o || {};
    close();
    if (!document.getElementById('wma-css')) { var st = document.createElement('style'); st.id = 'wma-css'; st.textContent = css; document.head.appendChild(st); }
    var el = document.createElement('div');
    el.id = 'wma'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wma-t');
    el.innerHTML = '<div class="q-dim" data-a="x"></div><div class="q-sh"><div class="q-grab" aria-hidden="true"></div>' +
      '<b class="q-t" id="wma-t" tabindex="-1">我的頭像</b><div class="q-av" aria-hidden="true">我</div><p class="q-s"></p>' + (o.note ? '<p>' + esc(o.note) + '</p>' : '') +
      '<div class="q-bt"><button type="button" class="q-no" data-a="x">取消</button><button type="button" class="q-ok" data-a="pick">從相簿選一張</button></div></div>';
    document.body.appendChild(el);
    var av = el.querySelector('.q-av'), s = el.querySelector('p.q-s'), ok = el.querySelector('.q-ok');
    function show(u) {
      av.style.backgroundImage = u ? 'url("' + u + '")' : ''; av.textContent = u ? '' : '我';
      s.textContent = u ? '這是你的個人頭像，聊天室和主畫面「你和 TA」都用這一張。' : '你還沒有設頭像。選一張照片，聊天室和主畫面「你和 TA」都會用它。';
      ok.textContent = u ? '換一張' : '從相簿選一張';
    }
    show(o.src || '');
    if (!o.known && !o.src) profile().then(function (p) { if (cur && cur.el === el && p.src) show(p.src); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'x') close();
      else if (a === 'pick' && !ok.disabled) {
        pick(320).then(function (d) {
          if (!d || !live() || cur?.el!==el) return;
          ok.disabled = true; ok.textContent = '正在換…';
          setProfile(d).then(function (url) {
            if (!live() || cur?.el!==el) return;
            show(d); toast('頭像換好了');
            var cb = o.done; close();
            if (typeof cb === 'function') src(url).then(function (u) { try { cb(u || d, url); } catch (x) { /* 略過 */ } });
          }, function (er) { if (!live() || cur?.el!==el) return; ok.disabled = false; ok.textContent = '再試一次'; toast((er && er.message) || '沒有換成功'); });
        });
      }
    });
    var key = function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', key, true);
    cur = { el: el, key: key, back: document.activeElement };
    try { el.querySelector('#wma-t').focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  window.WarmthAvatar = { src: src, profile: profile, pick: pick, setProfile: setProfile, sheet: sheet, close: close, STAMP: STAMP };
})();
