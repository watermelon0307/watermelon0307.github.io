/* 餘溫 WARMTH OS · 把一張圖記進 TA 的記憶
 *
 * 記憶裡只放圖片的位置（/uploads/…）和你取的名字，不塞整張圖。相簿的檢視畫面、記憶館的編輯頁都用這一份；
 * 別的畫面（例如聊天長按圖片）要用時，載入這個檔案後呼叫：
 *
 *   WarmthImageMemory.open({ image:'/uploads/u_x.jpg', characterId:'mira' })   // 已經在餘溫裡的圖
 *   WarmthImageMemory.open({ blob:file, name:'海邊' })                          // 還沒上傳的圖
 *
 * 會跳出一張小卡：選角色、取名字、寫一句話，按下才存。回傳存好的那條記憶；取消是 null。
 * 其他方法：shrink(blob)、upload(blob)、save({…})。
 */
(function () {
  'use strict';
  if (window.WarmthImageMemory) return;
  var W = window.WOS || null;
  var MAX_SIDE = 1600, KEEP_BYTES = 1.5 * 1048576, LIMIT = { name: 24, title: 24, content: 500 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return Promise.resolve(W.host.fetch(u, o)); } catch (e) { /* 略過 */ } return fetch(u, o); }
  function api(path, opt) {
    if (W && W.api) return W.api(path, opt || {});
    opt = opt || {};
    return fetch(path, { method: opt.method || (opt.body ? 'POST' : 'GET'), headers: opt.body ? { 'content-type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error((d && d.error) || '沒有成功'); return d; }); });
  }
  // 圖庫裡已經有的圖才直接用；其他網址、base64 都要先上傳
  function stored(u) { return typeof u === 'string' && /^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(u) ? u : ''; }
  function cut(t, n) { return Array.from(String(t || '').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }

  // 太大的照片縮到長邊 1600，省空間也傳得快。動圖不動（縮了就不會動了）
  function shrink(blob) {
    if (!(blob && /^image\//.test(blob.type || 'image/'))) return Promise.reject(new Error('這不是圖片'));
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, MAX_SIDE / Math.max(w || 1, h || 1));
        var same = /^image\/(?:jpeg|png|webp|gif)$/.test(blob.type) && (/gif$/.test(blob.type) || k === 1) && blob.size <= (/gif$/.test(blob.type) ? 5 * 1048576 : KEEP_BYTES);
        if (same || !w) { URL.revokeObjectURL(u); return same ? ok(blob) : no(new Error('讀不出這張圖')); }
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { c.width = c.height = 0; b ? ok(b) : no(new Error('這張圖沒辦法處理')); }, 'image/jpeg', 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error('讀不出這張圖，換一張試試')); };
      im.src = u;
    });
  }
  function upload(blob) {
    return shrink(blob).then(function (b) {
      var FD = FormData; try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
      var fd = new FD(); fd.append('file', b, 'memory.' + ((b.type || 'image/jpeg').split('/')[1] || 'jpg').replace('jpeg', 'jpg'));
      return hostFetch('/api/upload', { method: 'POST', body: fd });
    }).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !stored(d.url)) throw new Error((d && d.error) || '圖片沒有存起來'); return d.url; });
    });
  }
  /** 存成一條記憶。圖片傳 image（/uploads/…）或 blob */
  function save(o) {
    var url = stored(o.image);
    return (url ? Promise.resolve(url) : o.blob ? upload(o.blob) : Promise.reject(new Error('沒有圖片'))).then(function (u) {
      o.image = u;   // 沒存成功再試一次時，不用重傳
      var name = cut(o.name, LIMIT.name);
      return api('/api/characters/' + encodeURIComponent(o.characterId) + '/memories', { method: 'POST', body: {
        kind: o.kind || 'event', content: String(o.content || '').trim(), title: cut(o.title || name, LIMIT.title), importance: o.importance || 3, image: u, imageName: name
      } });
    }).then(function (m) {
      if (!m || !m.id || m.characterId !== o.characterId || m.retracted || !m.image) throw new Error('無法確認有沒有存好，請到記憶館看一下');
      return m;
    });
  }

  function css() {
    if (document.getElementById('ywim-css')) return;
    var s = document.createElement('style'); s.id = 'ywim-css';
    s.textContent =
      '.ywim{position:absolute;inset:0;pointer-events:auto;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;--i:var(--wk-ink,#E8EDF6);--i2:var(--wk-ink-2,#9AAAC3);--i3:var(--wk-ink-3,#8595AF);--well:var(--wk-well,rgba(255,255,255,.07));--acc:var(--wk-acc,#AEC8F5);font:400 15px/1.6 var(--wk-sans,-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif);color:var(--i)}' +
      '.ywim *{box-sizing:border-box}.ywim .sc{position:absolute;inset:0;background:var(--wk-scrim,rgba(4,7,14,.55));border:0}' +
      '.ywim .cd{position:relative;width:100%;max-width:520px;max-height:92%;overflow:auto;overscroll-behavior:contain;padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:22px 22px 0 0;background:var(--wk-surface-solid,#172136);box-shadow:var(--wk-float-shadow,0 -20px 60px rgba(0,0,0,.4));animation:ywimUp .34s cubic-bezier(.2,.9,.2,1) both}' +
      '@keyframes ywimUp{from{transform:translateY(40px);opacity:0}}' +
      '.ywim h3{margin:0 0 12px;font:600 19px/1.35 var(--wk-serif,"Noto Serif TC","Songti TC",serif);letter-spacing:.02em}' +
      '.ywim .top{display:flex;gap:14px;align-items:flex-start}.ywim .pic{flex:none;width:104px;height:104px;border-radius:16px;overflow:hidden;background:var(--well);display:grid;place-items:center;font-size:12px;color:var(--i3)}.ywim .pic img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.ywim .top .r{flex:1;min-width:0}.ywim label{display:block;margin:0 0 12px}.ywim label>span,.ywim .lb{display:block;margin:0 0 6px;font-size:13px;color:var(--i2)}' +
      '.ywim input,.ywim textarea{display:block;width:100%;min-height:44px;padding:10px 14px;border:0;outline:0;border-radius:14px;background:var(--well);color:var(--i);font:inherit;font-size:16px;resize:none}.ywim textarea{min-height:84px}.ywim :is(input,textarea):focus{outline:2px solid var(--acc);outline-offset:1px}' +
      '.ywim .who{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:none;margin:0 -2px 6px}.ywim .who::-webkit-scrollbar{display:none}' +
      '.ywim button{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}.ywim .who button{flex:none;display:flex;align-items:center;gap:8px;height:44px;padding:0 16px 0 6px;border-radius:22px;background:var(--well);color:var(--i2);font-size:14px;max-width:190px}.ywim .who button[aria-checked=true]{color:var(--i);box-shadow:inset 0 0 0 2px var(--acc)}' +
      '.ywim .who i{position:relative;flex:none;width:32px;height:32px;border-radius:16px;overflow:hidden;display:grid;place-items:center;font:600 14px/1 var(--wk-serif,serif);background:var(--wk-surface-2,rgba(255,255,255,.1))}.ywim .who img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ywim .who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.ywim .hint{margin:0 0 4px;font-size:12.5px;line-height:1.55;color:var(--i3)}.ywim .er{min-height:20px;margin:6px 0 0;font-size:13px;color:var(--wk-bad,#F2B8C0)}' +
      '.ywim .ft{display:flex;gap:10px;margin-top:8px}.ywim .ft button{flex:1;height:48px;border-radius:var(--wk-btn-r,24px);background:var(--wk-surface-2,rgba(255,255,255,.08));font-weight:600}.ywim .ft .ok{background:var(--wk-btn,linear-gradient(135deg,#E2EFFF,#AEC8F5));color:var(--wk-btn-ink,#0B1222)}.ywim button:disabled{opacity:.5;cursor:default}' +
      '.ywim button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}@media(min-width:700px){.ywim{align-items:center}.ywim .cd{border-radius:22px}}@media(prefers-reduced-motion:reduce){.ywim .cd{animation:none}}';
    document.head.appendChild(s);
  }

  var openOne = null;
  /** 選角色、取名字、寫一句話。o：{ image | blob, characterId?, name?, content?, mount? } */
  function open(o) {
    o = Object.assign({}, o);
    if (!stored(o.image) && !o.blob) return Promise.reject(new Error('沒有圖片'));
    if (openOne) openOne(null);
    css();
    var mount = o.mount || document.querySelector('[data-wos-root]') || document.body, back = document.activeElement;
    var owner = W && W.draftOwner ? W.draftOwner() : null, blobUrl = o.blob ? URL.createObjectURL(o.blob) : '', busy = false, chars = [], cid = o.characterId || '';
    var el = document.createElement('div'); el.className = 'ywim'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '記進 TA 的記憶');
    el.innerHTML = '<button class="sc" data-x="no" tabindex="-1" aria-label="關閉"></button><div class="cd"><h3>記進 TA 的記憶</h3><div class="lb" id="ywim-who">讓誰記得</div><div class="who" role="radiogroup" aria-labelledby="ywim-who"><span class="hint">讀取角色…</span></div>' +
      '<div class="top"><div class="pic"><img alt="要記住的圖片" src="' + esc(blobUrl || o.image) + '"></div><div class="r"><label><span>這張圖叫什麼</span><input class="nm" maxlength="' + LIMIT.name + '" placeholder="例如 窗邊的芒果" value="' + esc(cut(o.name, LIMIT.name)) + '"></label></div></div>' +
      '<label style="margin-top:12px"><span>想讓 TA 記得什麼</span><textarea class="ct" maxlength="' + LIMIT.content + '" placeholder="例如 這是我們一起選的窗簾，掛上去那天出了大太陽">' + esc(String(o.content || '').slice(0, LIMIT.content)) + '</textarea></label>' +
      '<p class="hint">TA 之後想起這件事時，會知道有這張圖和它的名字；圖片可以在記憶館看到、拿掉。</p><p class="er" role="alert"></p><div class="ft"><button data-x="no">取消</button><button class="ok" data-x="ok" disabled>記下來</button></div></div>';
    if (mount !== document.body && getComputedStyle(mount).position === 'static') el.style.position = 'fixed'; else if (mount === document.body) el.style.position = 'fixed';
    mount.appendChild(el);
    var q = function (s) { return el.querySelector(s); }, ok = q('.ok'), er = q('.er'), nm = q('.nm'), ct = q('.ct'), who = q('.who');
    q('.pic img').onerror = function () { var im = q('.pic img'); if (/^blob:/.test(im.src) || o.blob) q('.pic').textContent = '看不到預覽'; };
    function ready() { ok.disabled = busy || !cid || !ct.value.trim(); }
    function draw() {
      who.innerHTML = chars.length ? chars.map(function (c) {
        return '<button type="button" role="radio" aria-checked="' + (c.id === cid) + '" data-c="' + esc(c.id) + '"><i aria-hidden="true">' + esc(Array.from(c.name)[0] || '✧') + (c.avatar ? '<img alt="" src="' + esc(c.avatar) + '">' : '') + '</i><span>' + esc(c.name) + '</span></button>';
      }).join('') : '<span class="hint">還沒有角色，先建立一位再來。</span>';
      ready();
    }
    return new Promise(function (resolve) {
      function close(v) {
        if (openOne !== close) return; openOne = null;
        el.remove(); document.removeEventListener('keydown', key, true);
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        try { back && back.isConnected && back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
        resolve(v);
      }
      openOne = close;
      function key(e) {
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (!busy) close(null); return; }
        if (e.key !== 'Tab') return;
        var f = Array.from(el.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input,textarea')), i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      }
      document.addEventListener('keydown', key, true);
      api('/api/characters').then(function (r) {
        var list = (r && r.characters) || r;
        chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; });
        if (!chars.some(function (c) { return c.id === cid; })) cid = chars.length === 1 ? chars[0].id : '';
        // 已經知道是誰的排最前面
        chars.sort(function (a, b) { return (b.id === cid) - (a.id === cid); });
        draw();
      }, function () { who.innerHTML = '<span class="hint">角色清單讀不到，關掉再開一次。</span>'; });
      el.addEventListener('input', ready);
      ct.addEventListener('focus', function () { if (!ct.value && nm.value.trim()) ct.placeholder = '例如 「' + nm.value.trim() + '」是什麼時候、為什麼重要'; });
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var c = e.target.closest('[data-c]'), x = e.target.closest('[data-x]');
        if (c && !busy) { cid = c.getAttribute('data-c'); who.querySelectorAll('[data-c]').forEach(function (b) { b.setAttribute('aria-checked', String(b === c)); }); ready(); return; }
        if (!x || busy) return;
        if (x.getAttribute('data-x') === 'no') { close(null); return; }
        if (owner !== null && W.draftOwner() !== owner) { er.textContent = '帳號已經切換，請重新打開。'; return; }
        busy = true; er.textContent = ''; ok.textContent = '存檔中…'; ready();
        o.characterId = cid; o.name = nm.value; o.content = ct.value;
        (o.verify ? Promise.resolve(o.verify()) : Promise.resolve()).then(function () { return save(o); }).then(function (m) {
          var ch = chars.find(function (z) { return z.id === cid; }); m.characterName = ch ? ch.name : 'TA'; close(m);
        }, function (err) { if (openOne !== close) return; busy = false; ok.textContent = '再試一次'; er.textContent = (err && err.message) || '沒有存成功，內容還在這裡。'; ready(); });
      });
      if (!nm.value) nm.focus({ preventScroll: true });
    });
  }

  window.WarmthImageMemory = { open: open, save: save, upload: upload, shrink: shrink, stored: stored };
})();
