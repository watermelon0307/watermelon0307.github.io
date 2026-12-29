/* 聊天室：傳照片與影片（WARMTH OS · 一對一聊天，2026-12-22）
   - 一次選好幾張照片、影片（合計最多 9 個），整批只送一次、TA 只回一次。
     影片在這台裝置取幾格畫面給 TA 看；影片本體留在這台裝置（IndexedDB「warmth-chat-video」），不進雲端存檔，換一台就只剩畫面，照實說。
   - 從餘溫相簿挑：名字、時間、備註和「當時的對話」一起帶給 TA（可以關掉，送出前看得到會帶哪幾句）。私密照片不會列出來。
   - 兩張以上疊成一疊：左右撥動換張，按「展開」鋪成格子。模板欄位在 Main.dc.html 的 m.pkOn 區塊，樣式在 chat-pics.css。
   後端：POST /api/conversations/:id/messages 的 images（index.app.js 的 ywPicItems、ywPicParts）；一個一則訊息，同一批的 meta.grp 相同。
   需要 chat-plus.js 的共用工具（inst.__xpKit）。玩家的文字一律 esc 再放進畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__pkPics) return;
  window.__pkPics = true;

  var MAX = 9, FRAMES = 4, DAY = 86400000, BODY_MAX = 500 * 1048576;
  var ICON = {
    pic: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8',
    cam: 'M4 8h3l1.6-2.5h6.8L17 8h3v11H4zM12 16.6a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
    lib: 'M7.5 4.5h12v12h-12zM4.5 8v11.5H16M10.5 9.2a1 1 0 1 0 0-.01M19.5 13.5l-3.3-3.2-5.4 6',
    look: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    x: 'M6 6l12 12M18 6L6 18', warn: 'M12 8v5M12 16.5v.01M4.5 19.5h15L12 5z', plus: 'M12 5v14M5 12h14',
    prev: 'M14.5 6l-6 6 6 6', next: 'M9.5 6l6 6-6 6', save: 'M12 4v11M7 10.5l5 5 5-5M5 19.5h14', ok: 'M5 12.5l4.5 4.5L19 7.5'
  };
  function rid(p) { var a = new Uint8Array(12); crypto.getRandomValues(a); return p + Array.from(a, function (x) { return (x % 36).toString(36); }).join('') + Date.now().toString(36); }
  function mmss(s) { s = Math.max(1, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function day(ts) { var d = new Date(+ts); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ============================================================
  // 影片本體：只放在這台裝置（每個身分各一份，由 yw-idn.js 分開）
  // ============================================================
  const videoStore = () => import('./chat-video-store.mjs');
  function belongsTo(owner) { return W.isCurrentProfile() && W.draftOwner() === owner; }
  var VID = {
    async put(key, blob, name) {
      const owner = W.draftOwner();
      if (!belongsTo(owner)) throw new Error('已經換了身分');
      let room;
      try { room = await navigator.storage?.estimate?.(); } catch { /* 以實際交易結果為準 */ }
      if (blob.size > BODY_MAX || (room?.quota && blob.size > (room.quota - (room.usage || 0)) * 0.8)) {
        throw new DOMException('空間不夠', 'QuotaExceededError');
      }
      return (await videoStore()).saveVideo(key, blob, name, () => belongsTo(owner));
    },
    async get(key) {
      const owner = W.draftOwner();
      if (!key || !belongsTo(owner)) return null;
      try {
        const { videoTransaction, videoBlob } = await videoStore();
        const record = await videoTransaction('readonly', s => s.get(key), () => belongsTo(owner));
        return belongsTo(owner) ? videoBlob(record) : null;
      } catch { return null; }
    },
    // 影片留在身分專用的 IndexedDB。沒有過期影片，不必讀取整份聊天庫。
    sweep: async function (current) {
      if (typeof indexedDB.databases==='function' &&
          !(await indexedDB.databases()).some(d=>d.name==='warmth-chat-video')) return true;
      if (!current()) return false;
      const cutoff=Date.now()-30*DAY, candidates=new Map();
      const { videoTransaction } = await videoStore();
      const vtx = (mode, fn) => videoTransaction(mode, fn, current);
      await vtx('readonly',s=>{
        const cursor=s.openCursor();
        cursor.onsuccess=()=>{
          const x=cursor.result;
          if (!x || !current()) return;
          const at=x.value?.at;
          if (typeof x.key==='string' && Number.isFinite(at) && at>0 && at<cutoff) candidates.set(x.key,at);
          x.continue();
        };
      });
      if (!current()) return false;
      if (!candidates.size) return true;

      // 軟刪除的訊息仍算引用。切換帳戶、更換存檔、還原或收到訊息都放棄本輪。
      const raw=window.top.YWVecMemApp?.db?.raw, revision=raw?.messageRevision;
      const stable=()=>current() && window.top.YWVecMemApp?.db?.raw===raw && !raw.inTx && raw.messageRevision===revision;
      if (!Number.isSafeInteger(revision) || !stable()) return false;
      const r=await W.api('/api/chat-videos');
      if (!stable() || !Array.isArray(r?.keys) || r.keys.some(k=>typeof k!=='string')) return false;
      for (const key of r.keys) candidates.delete(key);
      if (candidates.size) await vtx('readwrite',s=>{
        if (!stable()) return;
        // 讀回時間再刪，避免在核對引用期間以同一把 key 重送。
        for (const [key,at] of candidates) {
          const get=s.get(key);
          get.onsuccess=()=>{
            if (!stable()) { s.transaction.abort(); return; }
            if (get.result?.at===at) s.delete(key);
          };
        }
      });
      return stable();
    }
  };

  function scheduleVideoSweep() {
    const key='warmth.chat.vidsweep', owner=W.draftOwner();
    let timer, visible=false, started=false;
    const current=()=>visible && W.isCurrentProfile() && W.draftOwner()===owner;
    function due() {
      try {
        const last=Number(localStorage.getItem(key)), now=Date.now();
        return !last || last>now || now-last>=DAY;
      } catch { return false; }
    }
    if (!due()) return;
    const stop=W.onVisibility(on=>{
      visible=on;
      clearTimeout(timer);
      if (on && !started) timer=setTimeout(sweepVideos,20000);
    });
    async function sweepVideos() {
      if (!current() || started) return;
      started=true;
      try {
        if (due() && await VID.sweep(current) && current()) localStorage.setItem(key,String(Date.now()));
      } catch { /* 未完成不留標記，重開時可再核對 */ }
      finally { stop(); }
    }
  }

  // ---------- 在這台裝置取影片的畫面 ----------
  function once(v, ev, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { off(); rej(new Error('timeout')); }, ms);
      function ok() { off(); res(); } function bad() { off(); rej(new Error('decode')); }
      function off() { clearTimeout(t); v.removeEventListener(ev, ok); v.removeEventListener('error', bad); }
      v.addEventListener(ev, ok); v.addEventListener('error', bad);
    });
  }
  async function grab(file) {
    var url = URL.createObjectURL(file), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0';
    document.body.appendChild(v);
    try {
      // iPhone 沒開始播就只給長度和尺寸（loadedmetadata），不一定會有 loadeddata，所以不能等它
      var meta = once(v, 'loadedmetadata', 20000);
      v.src = url; v.load();
      await meta;
      var dur = v.duration;
      if (!isFinite(dur)) {   // 瀏覽器錄的 WebM 沒寫長度：先跳到最後才知道
        var e = once(v, 'seeked', 8000); v.currentTime = 1e7; await e; dur = isFinite(v.duration) ? v.duration : v.currentTime;
      }
      if (!v.videoWidth || !v.videoHeight) throw new Error('decode');
      dur = Math.max(0.1, dur || 0.1);
      // iPhone 要先播過一下，跳到別的時間才畫得出來
      try { await Promise.race([v.play(), sleep(1200)]); v.pause(); } catch (er) { /* 不能自動播也沒關係 */ }
      var n = dur < 1.5 ? 1 : dur < 4 ? 2 : FRAMES, k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight)), out = [];
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
      for (var i = 0; i < n; i++) {
        try {
          var s = once(v, 'seeked', 8000); v.currentTime = Math.min(dur - 0.05, dur * (i + 0.4) / n) || 0.01; await s;
          for (var t = 0; v.readyState < 2 && t < 30; t++) await sleep(50);   // 跳到了但這一格還沒解出來，這時畫會是全黑
          if (v.readyState < 2) throw new Error('decode');
        } catch (er2) { if (out.length) break; throw er2; }   // 後面讀不到（檔尾壞掉、解碼太慢）：已經取到的照用
        await sleep(40);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        var b = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.78); });
        if (b) out.push(b);
      }
      if (!out.length) throw new Error('decode');
      return { dur: Math.max(1, Math.round(dur)), w: v.videoWidth, h: v.videoHeight, frames: out };
    } finally { v.removeAttribute('src'); try { v.load(); } catch (e2) { /* 略過 */ } v.remove(); URL.revokeObjectURL(url); }
  }
  function isVideo(f) { return /^video\//i.test(f.type || '') || !f.type && /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || ''); }

  // 相機自己取的檔名、「我傳給 誰」這種自動名字，帶給 TA 沒有意義
  function realName(p, names) {
    var n = String(p.name || '').replace(/\.(jpe?g|png|gif|webp|heic|heif|avif|mov|mp4|m4v|webm)$/i, '').trim();
    if (!n || /^我傳給 /.test(n) || names.indexOf(n) >= 0 || /^(IMG|DSC|DSCN|PXL|MVIMG|VID|WP|P|image|photo|screenshot|螢幕快照|截圖|album|download|unnamed)?[\s_-]*[\d_\-.\s()（）:]*$/i.test(n) || /^[0-9a-f-]{20,}$/i.test(n)) return '';
    return n.slice(0, 60);
  }
  // 帶給 TA 的名字和備註。別的角色傳的、拍的照片：自動名字寫著那個人，備註是那個人私下寫的，都不能拿給這一位看
  function record(p, names, charId) {
    var cs = p.chars || [], ours = !cs.length || cs.some(function (c) { return String(c.id) === String(charId); });
    var hide = !ours && (p.src === 'char' || p.src === 'chat' && p.ai);
    return { name: hide ? '' : realName(p, names), note: hide && p.src === 'char' ? '' : String(p.note || '').slice(0, 200) };
  }

  // 相簿「傳給 TA」也用同一套（os/album.js）
  window.WarmthChatPics = { MAX: MAX, FRAMES: FRAMES, grab: grab, keep: function (blob, name) { var k = rid('v_'); return VID.put(k, blob, name).then(function () { return k; }); }, record: record, rid: rid };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__pics || !inst.__xpKit) return;
    var root = W.root(), K = inst.__xpKit;
    if (!root) return;
    var esc = K.esc, svgI = K.svgI, flash = K.flash;
    function threadOf(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function multiOn() { return root.classList.contains('xo-multi'); }

    // ============================================================
    // 傳照片的面板
    // ============================================================
    // Keep the exact album permission snapshot with the local job, outside
    // message data. Also recheck when resending a previously uploaded batch.
    async function verifyAlbum(cells) {
      const groups = new Map();
      for (const c of cells) if (c.verify) {
        if (!groups.has(c.verify)) groups.set(c.verify, []);
        groups.get(c.verify).push(c.photoId);
      }
      for (const [verify, ids] of groups) await verify(ids);
    }
    function openSheet(who, src, image) {
      const owner = W.draftOwner(), room = K.convOf(who)?.id;
      let busy = false, context, offOwner, offSelected;
      const isHere = () => !el.__closing && belongsTo(owner) && inst.state.who === who && room === K.convOf(who)?.id;
      var nm = K.nameOf(who), cells = [], chain = Promise.resolve(), withAlb = false, showCtx = false, seq = 0;
      var el = K.overlay('xp-sheet xp-pick pk-sheet', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<h3>傳給 ' + esc(nm) + '</h3><div class="xp-pv pk-box" data-box></div>' +
        '<div class="pk-from"><button type="button" data-x="album">' + svgI(ICON.pic, 19) + '裝置相簿</button><button type="button" data-x="camera">' + svgI(ICON.cam, 19) + '拍照</button><button type="button" data-x="lib">' + svgI(ICON.lib, 19) + '餘溫相簿</button></div>' +
        '<div class="pk-alb" data-alb hidden></div>' +
        '<div class="pk-send"><label class="xp-field"><span class="sr">想說的話</span><input id="xp-cap" maxlength="300" placeholder="想說的話（可以不填）" autocomplete="off" enterkeyhint="send"></label><button type="button" class="xp-go" data-x="send" disabled>傳送</button></div>' +
        '<p class="xp-note" data-note role="status"></p><p class="xp-note pk-live" data-live>實況照片只會傳靜態的那一張；想傳會動的，先在手機相簿把它存成影片。</p>' +
        '<input type="file" accept="image/*,video/*" multiple data-in="album" hidden><input type="file" accept="image/*" capture="environment" data-in="camera" hidden></div>', '傳照片和影片');
      var q = function (s) { return el.querySelector(s); }, box = q('[data-box]'), sendB = q('[data-x="send"]'), cap = q('#xp-cap'), note = q('[data-note]'), albBox = q('[data-alb]'), seesOK = true;
      K.sees(who).then(function (ok) { seesOK = ok; paintNote(); });

      function good() { return cells.filter(function (c) { return c.st === 'ok'; }); }
      function paintNote() {
        if (el.__closing) return;
        var n = good().length, vids = cells.filter(function (c) { return c.vid; }).length, t;
        if (!seesOK) t = nm + ' 的模型看不到圖，只會收到你寫的話。';
        else t = (n > 1 ? nm + ' 會看完這一批再回你一次。圖越多，用掉的模型額度也越多。' : nm + ' 會看' + (vids ? '影片裡的幾格畫面' : '這張照片') + '，用自己的方式回你。');
        if (vids && seesOK) t += '影片只取幾格畫面給 TA，聽不到聲音；影片本體留在這台裝置。';
        note.textContent = t;
      }
      function cellHTML(c, i) {
        var one = cells.length === 1, x = '<button type="button" class="pk-cx" data-x="del" data-id="' + c.id + '" aria-label="拿掉第 ' + (i + 1) + ' 個">' + svgI(ICON.x, 14) + '</button>';
        if (c.st === 'wait') return '<div class="pk-c" role="status"><span class="xp-pv-spin" aria-hidden="true"></span><small>' + (c.kind === 'vid' ? '取畫面…' : '準備中…') + '</small>' + x + '</div>';
        if (c.st === 'bad') return '<div class="pk-c pk-bad" role="alert">' + svgI(ICON.warn, 20) + '<small>' + esc(one ? c.text : '傳不了') + '</small>' + x + '</div>';
        return '<div class="pk-c"><img alt="第 ' + (i + 1) + ' 個' + (c.vid ? '（影片）' : '') + '" src="' + esc(c.url) + '">' + (c.vid ? '<span class="pk-vid" aria-hidden="true"><i></i><b>' + mmss(c.vid.dur) + '</b></span>' : '') + (c.alb ? '<span class="pk-tag">相簿</span>' : '') + x + '</div>';
      }
      function paint() {
        if (el.__closing) return;
        var n = cells.length;
        box.className = 'xp-pv pk-box' + (n ? ' xp-has' : '') + (n === 1 ? ' pk-one' : '');
        if (!n) box.innerHTML = '<button type="button" class="xp-pv-empty" data-x="album">' + svgI(ICON.pic, 30) + '<b>選照片或影片</b><small>一次最多 ' + MAX + ' 個</small></button>';
        else box.innerHTML = cells.map(cellHTML).join('') + (n < MAX && n > 1 ? '<button type="button" class="pk-c pk-add" data-x="album" aria-label="再加">' + svgI(ICON.plus, 22) + '<small>' + n + '／' + MAX + '</small></button>' : '');
        var bad = cells.filter(c => c.st === 'bad');
        paintNote(); paintAlb();
        if (bad.length && n > 1) note.textContent = bad.length + ' 個傳不了，會略過：' + bad[0].text;
      }
      function resetRecords() {
        withAlb = showCtx = false;
        const request = context;
        context = null;
        if (request) { clearTimeout(request.timer); request.controller.abort(); }
        for (const c of cells) { c.ctxLoad = false; c.ctx = []; c.ctxError = false; }
      }
      async function toggleRecords() {
        if (withAlb) { resetRecords(); paintAlb(); return; }
        const photos = good().filter(c => c.alb);
        if (!photos.length || !isHere()) return;
        withAlb = true;
        const controller = new AbortController(), group = new Map();
        const request = context = { controller };
        for (const c of photos) {
          c.ctxLoad = true;
          if (!group.has(c.lookup)) group.set(c.lookup, []);
          group.get(c.lookup).push(c);
        }
        paintAlb();
        // A change of mind, new selection or dismissal invalidates every late
        // result, including responses from the local bridge that ignore abort.
        function finish(selected, lines) {
          if (request !== context || !withAlb || !isHere()) return;
          for (const c of selected) {
            if (c.gone || !c.ctxLoad) continue;
            c.ctxLoad = false;
            c.ctxError = !Array.isArray(lines);
            c.ctx = c.ctxError ? [] : lines;
          }
          if (!photos.some(c => c.ctxLoad && !c.gone)) {
            clearTimeout(request.timer);
            context = null;
          }
          paintAlb();
        }
        const valid = await validSelection(photos);
        if (request !== context) return;
        if (!valid || !isHere()) { resetRecords(); paintAlb(); return; }
        request.timer = setTimeout(() => { controller.abort(); finish(photos); }, 6500);
        for (const [url,selected] of group) {
          W.api(url, { signal:controller.signal }).then(
            result => finish(selected, result?.lines), () => finish(selected));
        }
      }
      function enabled() {
        const list = good();
        sendB.disabled = busy || !list.length || cells.some(c => c.st === 'wait' || (withAlb && c.ctxLoad));
        sendB.textContent = busy ? '核對中…' : list.length > 1 ? '傳送 ' + list.length + ' 個' : '傳送';
      }
      function paintAlb() {
        if (el.__closing) return;
        const a = good().filter(c => c.alb);
        if (!a.length && withAlb) resetRecords();
        enabled();
        albBox.hidden = !a.length;
        if (!a.length) { albBox.replaceChildren(); return; }
        // Keep the switch and preview trigger mounted across async reads.
        if (!albBox.firstElementChild) {
          albBox.innerHTML = '<button type="button" class="pk-sw" role="switch" data-x="alb"><span><b>一起帶上照片的紀錄</b><small aria-live="polite"></small></span><i aria-hidden="true"></i></button>' +
            '<button type="button" class="pk-more" data-x="ctx" hidden>看看會帶上什麼</button>';
        }
        const sw = albBox.querySelector('.pk-sw'), more = albBox.querySelector('.pk-more');
        const lines = a.reduce((n, c) => n + c.ctx.length, 0), load = a.some(c => c.ctxLoad);
        const fields = ['時間'];
        if (a.some(c => c.alb.name)) fields.push('名字');
        if (a.some(c => c.alb.note)) fields.push('備註');
        if (a.some(c => c.alb.place)) fields.push('地點');
        sw.setAttribute('aria-checked', String(withAlb));
        sw.querySelector('small').textContent = !withAlb ? '目前只分享影像。開啟後會查找當時的對話。'
          : load ? '正在找當時的對話…' : fields.join('、') +
            (lines ? '，還有 ' + lines + ' 句當時的對話' : a.some(c => c.ctxError) ? '' : '；這段聊天裡找不到當時的對話') +
            (a.some(c => c.ctxError) ? '。未能讀取的對話不會附上。' : '');
        more.hidden = !withAlb || load;
        more.setAttribute('aria-expanded', String(showCtx));
        more.textContent = showCtx ? '收起' : '看看會帶上什麼';
        albBox.querySelector('.pk-ctx')?.remove();
        if (withAlb && showCtx && !load) albBox.insertAdjacentHTML('beforeend','<ul class="pk-ctx">' + a.map(function (c) {
            var b = c.alb; return '<li><b>' + esc([b.name, b.at ? day(b.at) : '', b.place].filter(Boolean).join('・') || '照片') + '</b>' + (b.note ? '<p>' + esc(b.note) + '</p>' : '') + c.ctx.map(function (l) { return '<p>' + (l.me ? '你' : esc(nm)) + '：' + esc(l.t) + '</p>'; }).join('') + '</li>';
        }).join('') + '</ul>');
      }
      function dropCell(c) { if (c.url) URL.revokeObjectURL(c.url); c.gone = true; }
      function addFiles(files, extra) {
        if (busy || el.__closing) return;
        var list = Array.from(files || []), room = MAX - cells.length, over = list.length - room;
        list = list.slice(0, Math.max(0, room));
        if (over > 0) flash('一次最多 ' + MAX + ' 個，後面 ' + over + ' 個沒有加進來');
        list.forEach(function (f, i) {
          var c = Object.assign({ id: 'c' + (++seq), st: 'wait', kind: isVideo(f) ? 'vid' : 'pic', file: f, ctx: [] }, extra ? extra[i] : null);
          cells.push(c);
          // 一張一張轉（長邊 2400 的 JPEG、拿掉定位資訊）：手機同時解好幾張大圖會被系統關掉
          chain = chain.then(function () { return c.gone || el.__closing ? null : ready(c); }).then(function () { if (c.url && (c.gone || el.__closing && !el.__sent)) URL.revokeObjectURL(c.url); paint(); });
        });
        paint();
      }
      function ready(c) {
        if (c.kind === 'vid') return grab(c.file).then(function (r) { c.vid = r; c.url = URL.createObjectURL(r.frames[0]); c.st = 'ok'; }, function () { c.st = 'bad'; c.text = '這台裝置讀不出這段影片（可能是編碼不支援），取不到畫面給 TA 看。先轉成一般的 MP4 再傳。'; });
        return K.prepPic(c.file, 'doc').then(function (r) {
          if (!r || !r.ok) { c.st = 'bad'; c.text = r && r.text || '這張圖讀不出來'; return; }
          c.doc = r.blob; c.url = URL.createObjectURL(r.blob); c.st = 'ok';
          if (!/gif/i.test(c.file.type || '')) c.file = null;   // 動圖留著原檔，送出時才不會變成不會動的
        }, function () { c.st = 'bad'; c.text = '這張圖讀不出來'; });
      }
      function fromLib(ps) {
        if (!isHere() || busy) return;
        const conv = K.convOf(who);
        if (!conv) { flash('這段聊天還沒有接上'); return; }
        resetRecords();
        const ex = ps.map(({p, verify}) => {
          const r = record(p, [nm, conv.title].filter(Boolean), conv.members?.[0]);
          const org = String(p.origin || '').replace(/^chat:/, '');
          return {
            verify, photoId:p.id,
            lookup:'/api/conversations/' + encodeURIComponent(conv.id) + '/photo-context?at=' + (+p.at || 0) +
              (/^\/uploads\//.test(org) ? '&image=' + encodeURIComponent(org) : ''),
            alb:{ name:r.name, at:p.at, added:p.added, place:String(p.place || '').slice(0, 60), note:r.note }
          };
        });
        if (!offSelected) offSelected = window.WarmthAlbum.on(selectionChanged);
        addFiles(ps.map(x => x.blob), ex);
      }
      function pick(kind) { var inp = q('[data-in="' + kind + '"]'); if (cells.length >= MAX) { flash('已經 ' + MAX + ' 個了，先拿掉幾個'); return; } inp.value = ''; inp.click(); }
      el.querySelectorAll('input[type=file]').forEach(function (inp) { inp.addEventListener('change', function () { addFiles(inp.files); }); });
      cap.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!sendB.disabled) sendB.click(); } });
      async function validSelection(batch) {
        try {
          await verifyAlbum(batch);
          return !el.__closing && batch.every(c => !c.gone);
        } catch (error) {
          // The user may still be composing while another tab locks the
          // album or edits a file. Preserve captions and unaffected files.
          for (const c of batch) {
            if (el.__closing || el.__sent) return false;
            if (!c.verify || c.gone) continue;
            try { await c.verify(c.photoId); }
            catch {
              if (el.__closing || el.__sent) return false;
              if (c.gone) continue;
              dropCell(c);
              cells.splice(cells.indexOf(c), 1);
            }
          }
          if (el.__closing || el.__sent) return false;
          resetRecords();
          paint();
          flash(error?.message || '相簿已變更，請重新選取照片');
          return false;
        }
      }
      function selectionChanged(what) {
        if (el.__closing || el.__sent || !['photos','lock','external','external-lock','external-pin'].includes(what)) return;
        const selected = cells.filter(c => c.verify && !c.gone);
        if (selected.length) validSelection(selected);
      }
      function closeSheet() {
        if (el.__closing) return;
        offOwner?.();
        offSelected?.();
        resetRecords();
        K.closeOv(el, () => { if (!el.__sent) cells.forEach(dropCell); });
      }
      el.__esc = closeSheet;
      offOwner = W.onOwnerChange(closeSheet);
      async function submit() {
        if (el.__closing || busy || el.__sent || sendB.disabled) return;
        if (!room || !isHere()) { flash('聊天已切換，照片未送出'); return; }
        const batch = good();
        busy = true;
        if (batch.some(c => c.verify)) {
          enabled();
          if (!await validSelection(batch)) { busy = false; enabled(); return; }
        }
        if (!isHere()) {
          busy = false;
          if (!el.__closing) { enabled(); flash('聊天已切換，照片未送出'); }
          return;
        }
        el.__sent = true;
        cells.filter(c => c.st !== 'ok').forEach(dropCell);
        send(who, batch, cap.value.trim(), withAlb);
        closeSheet();
      }
      el.addEventListener('click', function (e) {
        if (el.__closing || el.__sent) return;
        var b = e.target.closest('[data-x]'); if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') el.__esc();
        else if (busy) return;
        else if (x === 'album' || x === 'camera') pick(x);
        else if (x === 'lib') { if (cells.length >= MAX) flash('已經 ' + MAX + ' 個了，先拿掉幾個'); else openLib(MAX - cells.length, fromLib); }
        else if (x === 'del') { var i = cells.findIndex(function (c) { return c.id === b.getAttribute('data-id'); }); if (i >= 0) { dropCell(cells[i]); cells.splice(i, 1); paint(); } }
        else if (x === 'alb') toggleRecords();
        else if (x === 'ctx' && withAlb && !b.hidden) { showCtx = !showCtx; paintAlb(); }
        else if (x === 'send') submit();
      });
      paintNote(); paint();
      if (image) addFiles(Array.isArray(image) ? image : [image]);
      if (src === 'camera') pick('camera');
    }

    // ============================================================
    // 從餘溫相簿挑
    // ============================================================
    function openLib(room, done) {
      var el = K.overlay('xp-sheet pk-lib', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div><h3>餘溫相簿</h3><div class="pk-lg" data-grid><p class="pk-em" role="status">讀取相簿…</p></div><p class="xp-note" data-note></p>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="close">取消</button><button type="button" class="xp-go" data-x="ok" disabled>加入</button></div></div>', '從餘溫相簿挑');
      var grid = el.querySelector('[data-grid]'), okB = el.querySelector('[data-x="ok"]'), note = el.querySelector('[data-note]'), A = null, list = [], sel = [], shown = 0, io = null, busy = false;
      let offOwner, offLibrary;
      function close() {
        if (el.__closing) return;
        io?.disconnect();
        offOwner?.();
        offLibrary?.();
        K.closeOv(el);
      }
      el.__esc = close;
      offOwner = W.onOwnerChange(close);
      W.loadScript('album-store.js').then(function () {
        A = window.WarmthAlbum;
        if (!A) throw new Error('相簿沒有載入，等一下再試');
        return A.all();
      }).then(function (all) {
        if (el.__closing) return;
        offLibrary = A.on(what => {
          if (['lock','external','external-lock','external-pin'].includes(what)) {
            close();
            flash('相簿已變更，請重新開啟');
          }
        });
        var priv = all.filter(function (p) { return p.priv && !p.del; }).length;
        list = all.filter(function (p) { return !p.del && !p.priv && !p.raw; }).sort(function (a, b) { return b.at - a.at; });
        note.textContent = priv ? priv + ' 張私密照片沒有列出來；要傳的話，請到相簿解鎖後再分享。' : '';
        if (!list.length) { grid.innerHTML = '<p class="pk-em">' + (priv ? '沒有可以直接傳的照片' : '相簿裡還沒有照片') + '</p>'; return; }
        grid.innerHTML = ''; more();
      }).catch(function (e) { grid.innerHTML = '<p class="pk-em" role="alert">' + esc(e && e.message || '讀不到相簿') + '</p>'; });
      function more() {
        var frag = document.createDocumentFragment();
        list.slice(shown, shown + 60).forEach(function (p) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'pk-li'; b.setAttribute('data-id', p.id); b.setAttribute('aria-pressed', 'false');
          b.setAttribute('aria-label', (p.video ? '影片 ' : '照片 ') + [p.name, day(p.at)].filter(Boolean).join('，'));
          b.innerHTML = (p.video ? '<span class="pk-vid" aria-hidden="true"><i></i><b>影片</b></span>' : '') + '<em aria-hidden="true"></em>';
          frag.appendChild(b);
          if (!p.video) thumb(b, p.id);
        });
        shown += 60; grid.appendChild(frag);
        if (io) io.disconnect();
        if (shown < list.length && window.IntersectionObserver) { io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) more(); }, { root: grid, rootMargin: '400px' }); io.observe(grid.lastElementChild); }
      }
      function thumb(b, id) { A.url(id, 't').then(function (u) { if (u && !el.__closing) { b.style.backgroundImage = K.cssURL(u); } }, function () { b.classList.add('pk-no'); }); }
      function paint() {
        grid.querySelectorAll('.pk-li').forEach(function (b) { var i = sel.indexOf(b.getAttribute('data-id')); b.setAttribute('aria-pressed', String(i >= 0)); b.querySelector('em').textContent = i >= 0 ? i + 1 : ''; });
        okB.disabled = !sel.length || busy; okB.textContent = busy ? '拿照片…' : sel.length ? '加入 ' + sel.length + ' 個' : '加入';
      }
      el.addEventListener('click', function (e) {
        var li = e.target.closest('.pk-li'), b = e.target.closest('[data-x]');
        if (li && !busy) {
          var id = li.getAttribute('data-id'), i = sel.indexOf(id);
          if (i >= 0) sel.splice(i, 1); else if (sel.length >= room) { flash('這次還能再選 ' + room + ' 個'); return; } else sel.push(id);
          paint(); return;
        }
        if (!b) return;
        if (b.getAttribute('data-x') === 'close') close();
        else if (sel.length && !busy) {
          busy = true; paint();
          var verify = A.permission(sel), out = [];
          sel.reduce((pr, id) => pr.then(async () => {
            if (el.__closing) return;
            await verify(id);
            const blob = await A.fullBlob(id);
            if (!blob) throw new Error('有一張照片的檔案不在這台裝置');
            out.push({ p:A.byId(id), blob, verify });
          }), Promise.resolve()).then(() => verify()).then(() => {
            if (!el.__closing) { close(); done(out); }
          }).catch(er => {
            if (el.__closing) return;
            busy = false;
            paint();
            flash(er?.message || '照片拿不出來，再試一次');
          });
        }
      });
    }

    // ============================================================
    // 送出：整批一個請求。沒送出去的留在畫面上，長按可以重送
    // ============================================================
    var jobs = {};
    function patch(who, ids, f) {
      var th = Object.assign({}, inst.state.threads);
      th[who] = (th[who] || []).map(function (m) { return ids.indexOf(m.id) >= 0 ? Object.assign({}, m, typeof f === 'function' ? f(m, ids.indexOf(m.id)) : f) : m; });
      inst.setState({ threads: th });
    }
    function send(who, cells, caption, withAlb) {
      var conv = K.convOf(who), n = cells.length;
      if (!conv) { flash('這段聊天還沒有接上'); return; }
      var job = { id: rid('L'), op: rid('p_'), who: who, conv: conv.id, owner: W.draftOwner && W.draftOwner(), caption: caption, cells: cells };
      cells.forEach(function (c) {
        pendingPreviews.set(c.url, { views:0, done:false });
        if (c.vid) { c.key = rid('v_'); live[c.key] = c.file; }
        c.send = withAlb && c.alb ? Object.assign({}, c.alb, { ctx: c.ctx.map(function (l) { return l.id; }) }) : null;
      });
      var add = inst.push(who, cells.map(function (c, i) {
        return { from: 'me', pic: c.url, upl: true, text: i === n - 1 ? caption : '', grp: n > 1 ? { id: job.id, i: i + 1, n: n } : null,
          vid: c.vid ? { dur: c.vid.dur, w: c.vid.w, h: c.vid.h, key: c.key } : null, alb: c.send };
      }));
      job.ids = add.map(function (m) { return m.id; });
      jobs[job.id] = job;
      run(job);
    }
    // The picker creates one temporary object URL per file. Only a confirmed
    // batch may switch to durable upload paths. A viewer keeps its original
    // selection (including adjacent photos) until its closing animation ends.
    const pendingPreviews = new Map();
    function dropPreview(url) {
      if (pendingPreviews.delete(url)) URL.revokeObjectURL(url);
    }
    function holdPreviews(urls) {
      const held = urls.filter(url => pendingPreviews.has(url));
      if (!held.length) return;
      for (const url of held) pendingPreviews.get(url).views++;
      return () => {
        for (const url of held) {
          const record = pendingPreviews.get(url);
          if (record && --record.views === 0 && record.done) dropPreview(url);
        }
      };
    }
    function disposePreviews() {
      for (const url of pendingPreviews.keys()) dropPreview(url);
      jobs = {};
      live = Object.create(null);
    }
    window.addEventListener('wos:discard', disposePreviews);
    W.onOwnerChange(disposePreviews);
    function release(job) {
      delete jobs[job.id];
      const finished = [];
      for (const c of job.cells) {
        if (c.key) delete live[c.key];
        if (/^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(c.done?.url)) finished.push(c.url);
      }
      if (!finished.length || !belongsTo(job.owner)) return;
      patch(job.who, job.ids, (m, i) => {
        const cell = job.cells[i];
        return cell.url === m.pic && finished.includes(m.pic)
          ? { pic:cell.done.url, picSrv:cell.done.url, upl:false } : {};
      });
      // Allow the outgoing picker and the current render to finish first.
      setTimeout(() => {
        for (const url of finished) {
          const record = pendingPreviews.get(url);
          if (record) {
            record.done = true;
            if (!record.views) dropPreview(url);
          }
        }
      }, 450);
    }
    function run(job) {
      var cells = job.cells, pics = cells.filter(function (c) { return !c.vid; }), vids = cells.length - pics.length;
      var small = pics.length > 4 ? { maxSide: 1280, quality: 0.82 } : null, per = vids > 4 ? 2 : FRAMES;
      return Promise.resolve().then(function () {
        return cells.reduce(function (pr, c) {
          return pr.then(function () { return c.done ? null : one(c); });
        }, Promise.resolve());
        async function upload(blob, c) {
          if (c.verify) await c.verify(c.photoId);
          if (!belongsTo(job.owner)) throw new Error('已經換了身分');
          return K.upload(blob);
        }
        async function one(c) {
          if (!belongsTo(job.owner)) throw new Error('已經換了身分');
          if (c.vid) {
            const v = c.vid;
            const frames = v.frames.length > per ? [v.frames[0], v.frames[v.frames.length - 1]] : v.frames;
            if (!c.kept) {
              try {
                await VID.put(c.key, c.file, c.file.name);
                c.kept = true;
                delete live[c.key];
              } catch (error) {
                if (!belongsTo(job.owner)) throw error;
                const why = error.name === 'QuotaExceededError' ? '這台裝置的空間不夠' : '瀏覽器無法保存這段影片';
                flash(why + '，之後在這裡不能重播；TA 還是看得到畫面');
              }
            }
            // 重試從上次未完成的畫面開始，不重寫已保存的影片或重傳已確認的畫面。
            const urls = c.uploaded || (c.uploaded = []);
            while (urls.length < frames.length) urls.push(await upload(frames[urls.length], c));
            c.done = { url: urls[0], video: { dur: v.dur, w: v.w, h: v.h, frames: urls, name: c.alb ? (c.send?.name || '') : (c.file.name || ''), size: c.file.size || 0 } };
            if (c.kept) c.done.video.key = c.key;
            v.frames = null;
          } else {
            const r = await K.prepPic(c.file || c.doc, 'chat', small);
            c.done = { url: await upload(r?.ok ? r.blob : c.doc, c) };
          }
          // 有上傳結果即可以原本的 operationId 重送，不必把整段影片留在工作佇列。
          c.file = c.doc = null;
        }
      }).then(async function () {
        if (cells.some(c => c.verify)) await verifyAlbum(cells);
        if (!belongsTo(job.owner)) throw new Error('已經換了身分');
        patch(job.who, job.ids, function (m, i) { return { upUrl: cells[i].done.url }; });
        var body = { images: cells.map(function (c) { var o = Object.assign({}, c.done); if (c.send) o.album = c.send; return o; }),
          text: job.caption, operationId: job.op };
        return W.api('/api/conversations/' + encodeURIComponent(job.conv) + '/messages', { body: body }).then(function (msg) {
          if (!msg || !msg.id) throw new Error('沒有確認送達');
          release(job);
          return msg;
        });
      }).catch(function (e) {
        if (!belongsTo(job.owner)) { release(job); return; }
        // 儲存事件有時比 HTTP 回執先到。整批都有正式編號就不必保留重送工作。
        const sent = new Set(threadOf(job.who).filter(m => m.srv).map(m => m.id));
        if (job.ids.every(id => sent.has(id))) { release(job); return; }
        patch(job.who, job.ids, function (m) { return m.srv ? {} : { failed: true, upl: false, failBody: { pics: job.id }, failOwner: job.owner }; });
        inst.push(job.who, [{ from: 'sys', text: (cells.length > 1 ? '這 ' + cells.length + ' 個' : cells[0].vid ? '影片' : '照片') + '沒有送出：' + (e && e.message ? e.message : '連線失敗') }]);
        throw e;
      }).catch(function (e) { job.err = e; });
    }
    function resend(who, m) {
      var job = jobs[m.failBody.pics];
      if (!job || job.busy) return Promise.reject(new Error(job ? '正在重送' : '照片已經不在這裡，請重新選一次'));
      if (job.who !== who || !belongsTo(job.owner)) return Promise.reject(new Error('已經換了身分'));
      job.busy = true; job.err = null;
      patch(who, job.ids, function (x) { return x.srv ? {} : { failed: false, upl: true, failBody: null }; });
      return run(job).then(function () { job.busy = false; if (job.err) throw job.err; });
    }
    // 後端的事件比回應先到：用上傳好的網址對到畫面上那一則
    function match(th, mm) {
      for (var i = th.length - 1; i >= 0; i--) { var x = th[i]; if (x.from === 'me' && !x.srv && x.upUrl && x.upUrl === mm.pic) return x; }
      return null;
    }

    // ============================================================
    // 疊成一疊
    // ============================================================
    var live = Object.create(null), view = {}, rowMap = {};
    function runs(list, vms) {
      var out = [], a = -1;
      function plain(m) { return !!m && (m.from === 'me' || m.from === 'npc') && !!m.pic && !m.recalled && !m.xk; }
      function close(b) { if (a >= 0 && b > a) out.push([a, b]); a = -1; }
      for (var i = 0; i < list.length; i++) {
        var m = list[i], p = list[i - 1];
        if (!plain(m)) { close(i - 1); continue; }
        var join = a >= 0 && p.from === m.from && !(vms[i] && vms[i].divider) && (m.grp || p.grp ? !!m.grp && !!p.grp && m.grp.id === p.grp.id
          : !String(p.text || '').trim() && !p.quote && !m.quote && Math.abs(m.ts - p.ts) <= 60000 && i - a < MAX && !p.failed && !m.failed);
        if (!join) { close(i - 1); a = i; }
      }
      close(list.length - 1);
      return out;
    }
    function keyOf(m) { return m.grp ? 'g' + m.grp.id : 'l' + (m.sid || m.id); }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = threadOf(who), vms = v && v.msgs, map = {};
        if (Array.isArray(vms) && inst.state.view === 'chat') {
          vms.forEach(function (vm, i) {
            var m = list[i];
            if (!vm || !m || !m.pic) return;
            if (m.vid) { vm.xVid = true; vm.xVidT = (m.vid.ai ? 'AI 生成　' : '') + mmss(m.vid.dur); vm.xPicAria = (m.from === 'me' ? '我' : K.nameOf(who)) + '傳的影片，' + (m.vid.ai ? 'AI 生成，' : '') + mmss(m.vid.dur) + '，點開播放'; }
            if (m.alb) albMeta(vm, [m]);
          });
          runs(list, vms).forEach(function (r) { stackVM(list, vms, r[0], r[1], who, map); });
        }
        rowMap = map;
      } catch (e) { console.warn('[chat-pics]', e); }
      return v;
    };
    // 泡泡下面的小字（chat-menu.js 會跟「已編輯」那些排在一起）：附上的紀錄；疊在裡面的那幾張的表情和標記也算進來
    function albMeta(vm, ms) {
      var a = ms.filter(function (m) { return m.alb; }).map(function (m) { return m.alb; }), n = a.reduce(function (s, b) { return s + (b.ctx || []).length; }, 0), bits = [];
      ms.slice(0, -1).forEach(function (m) {
        if (m.reacts) Object.keys(m.reacts).forEach(function (k) { if (m.reacts[k] && bits.indexOf(m.reacts[k]) < 0) bits.push(m.reacts[k]); });
        if (m.memId && !ms[ms.length - 1].memId && bits.indexOf('已記住') < 0) bits.push('已記住');
      });
      if (a.length) bits.push('附上' + (a.some(function (b) { return b.name; }) ? '名字、' : '') + '時間' + (n ? '和 ' + n + ' 句當時的對話' : ''));
      vm.pkMeta = bits.join(' · ');
    }
    function stackVM(list, vms, a, b, who, map) {
      var n = b - a + 1, last = vms[b], first = vms[a], key = keyOf(list[a]), S = view[key] || (view[key] = { cur: 0, open: false }), open = S.open || multiOn();
      if (S.cur >= n) S.cur = 0;
      var mine = list[b].from === 'me', nm = mine ? '我' : K.nameOf(who), ms = list.slice(a, b + 1), vids = ms.filter(function (m) { return m.vid; }).length;
      var items = ms.map(function (m, i) {
        var d = (i - S.cur + n) % n, near = open || d < 3 || d === n - 1, vm = vms[a + i];
        map[String(m.id)] = String(list[b].id);
        return { xid: String(m.id), cls: open ? '' : 'pk-p' + Math.min(d, 3), tab: open || d === 0 ? '0' : '-1', bg: near ? vm.xPicBg : 'none', vid: !!m.vid, dur: m.vid ? mmss(m.vid.dur) : '',
          aria: '第 ' + (i + 1) + ' 個，共 ' + n + ' 個，' + (m.vid ? '影片 ' + mmss(m.vid.dur) + '，點開播放' : '照片，點開看大圖') };
      });
      for (var i = a; i < b; i++) Object.assign(vms[i], { mine: false, theirs: false, xPic: false, bub: false });
      Object.assign(last, { xPic: false, pkOn: true, pkG: key, pkCls: (open ? 'pk-open' : '') + (mine ? ' pk-me' : '') + (ms.some(function (m) { return m.upl && !m.srv; }) ? ' pk-up' : ''), pkItems: items, pkNav: !open,
        pkN: (S.cur + 1) + '／' + n, pkT: open ? '收起' : '展開 ' + n, pkOpenA: String(open), pkAria: nm + '傳的 ' + n + ' 個' + (vids === n ? '影片' : vids ? '照片和影片' : '照片') + (open ? '' : '，疊成一疊，可以左右撥'),
        mt: first.mt, csG: (/g-first/.test(first.csG) ? 'g-first ' : '') + (/g-last/.test(last.csG) ? 'g-last' : '') });
      albMeta(last, ms);
    }
    function turn(key, by) {
      var el = root.querySelector('[data-pk-g="' + key + '"]'), n = el ? el.querySelectorAll('.pk-card').length : 0, S = view[key];
      if (!S || n < 2) return;
      S.cur = (S.cur + by + n) % n; K.refresh();
    }
    root.addEventListener('click', function (e) {
      if (eat > Date.now() && e.target.closest('.pk-deck')) { e.preventDefault(); e.stopPropagation(); return; }
      var b = e.target.closest && e.target.closest('[data-pk]');
      if (!b || !root.contains(b)) return;
      e.stopPropagation();
      var key = b.closest('[data-pk-g]').getAttribute('data-pk-g'), x = b.getAttribute('data-pk');
      if (x === 'toggle') { if (view[key]) { view[key].open = !view[key].open; K.refresh(); } } else turn(key, x === 'prev' ? -1 : 1);
    }, true);
    // 左右撥：跟著手指走，放開夠遠或夠快就換一張；上下滑還是捲聊天
    var dr = null, eat = 0;
    function scale() { try { return inst.scale ? inst.scale() || 1 : 1; } catch (e) { return 1; } }
    root.addEventListener('pointerdown', function (e) {
      var d = e.target.closest && e.target.closest('.pk-stack:not(.pk-open) .pk-deck');
      if (!d || multiOn() || e.isPrimary === false || e.button || window.WarmthMotion?.gestures()===false) return;
      dr = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), top: d.querySelector('.pk-p0'), key: d.parentElement.getAttribute('data-pk-g'), on: false, dx: 0 };
    }, true);
    root.addEventListener('pointermove', function (e) {
      if (!dr || e.pointerId !== dr.id) return;
      var k = scale(), dx = (e.clientX - dr.x) / k, dy = (e.clientY - dr.y) / k;
      if (!dr.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { dr = null; return; }
        if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy)) return;
        dr.on = true; dr.top && dr.top.classList.add('pk-drag');
      }
      inst.sg = null;   // 聊天室自己的左滑面板這一次不動
      dr.dx = dx;
      if (dr.top) dr.top.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,0,0) rotate(' + Math.max(-9, Math.min(9, dx / 16)).toFixed(2) + 'deg)';
    }, true);
    function dragEnd(e) {
      if (!dr || e.pointerId !== dr.id) return;
      var d = dr; dr = null;
      if (!d.on) return;
      eat = Date.now() + 350;
      if (d.top) { d.top.classList.remove('pk-drag'); d.top.style.transform = ''; }
      var fast = Math.abs(d.dx) / Math.max(1, Date.now() - d.t) > 0.45 && Math.abs(d.dx) > 18;
      if (e.type === 'pointerup' && (fast || Math.abs(d.dx) > 46)) turn(d.key, d.dx < 0 ? 1 : -1);
    }
    root.addEventListener('pointerup', dragEnd, true);
    root.addEventListener('pointercancel', dragEnd, true);

    // ============================================================
    // 看大圖：一疊裡可以左右換；影片可以播放
    // ============================================================
    function siblings(m, who) {
      var list = threadOf(who), i = list.indexOf(m), vms = [], r = i < 0 ? null : runs(list, vms).find(function (x) { return x[0] <= i && i <= x[1]; });
      return r ? list.slice(r[0], r[1] + 1) : [m];
    }
    function tap(m, who, source) {
      if (!m.pic) return false;
      var all = siblings(m, who);
      if (all.length < 2 && !m.vid && !m.alb) return false;
      gallery(all, all.indexOf(m), who, source);
      return true;
    }
    function gallery(ms, idx, who, source) {
      var n = ms.length, el = K.overlay('xp-view pk-view', '<div class="xp-view-bd" aria-hidden="true"></div><div class="xp-view-in"></div><p class="xp-view-cap" aria-live="polite"></p><div class="xp-view-bar">' +
        (n > 1 ? '<button type="button" data-x="prev" aria-label="上一個">' + svgI(ICON.prev, 20) + '</button><span class="pk-vn"></span><button type="button" data-x="next" aria-label="下一個">' + svgI(ICON.next, 20) + '</button>' : '') +
        '<a class="xp-view-save" aria-label="存到裝置" hidden>' + svgI(ICON.save, 20) + '</a><button type="button" data-x="close" data-focus aria-label="關閉">' + svgI(ICON.x, 20) + '</button></div>', '看照片和影片');
      var stage = el.querySelector('.xp-view-in'), cap = el.querySelector('.xp-view-cap'), save = el.querySelector('.xp-view-save'), gest = null, url = '', turnId = 0, down = null;
      const release = holdPreviews(ms.map(m => m.pic));
      let shown = true;
      const pending = new Set();
      function watch(source, apply) {
        const id = turnId;
        const stop = K.watchMedia(source, value => {
          if (id === turnId && !el.__closing) apply(value);
        });
        if (stop) pending.add(stop);
      }
      const off = W.onVisibility(on => {
        shown = on;
        if (!on) stage.querySelector('video')?.pause();
      });
      let offOwner;
      window.addEventListener('wos:discard', shut);
      offOwner = W.onOwnerChange(shut);
      function clear() {
        for (const cancel of pending) cancel();
        pending.clear();
        save.removeAttribute('href');
        if (gest) { gest.destroy(); gest = null; }
        const v = stage.querySelector('video');
        if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
        if (url) { URL.revokeObjectURL(url); url = ''; }
        stage.style.touchAction = '';
      }
      function shut() {
        if (el.__closing) return;
        ++turnId;
        clear();
        off();
        offOwner?.();
        document.removeEventListener('keydown', keys);
        window.removeEventListener('wos:discard', shut);
        K.closeOv(el, release);
      }
      function keys(e) { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); }
      function go(by) { if (n > 1 && !el.__closing) { idx = (idx + by + n) % n; show(); } }
      function show() {
        if (el.__closing) return;
        clear();stage.classList.remove('wm-linked');
        var m = ms[idx], my = ++turnId, b = m.alb || {}, src = '';
        cap.textContent = [m.text || m.vid && m.picCap, [b.name, b.at ? day(b.at) : ''].filter(Boolean).join('・')].filter(Boolean).join('　');
        cap.hidden = !cap.textContent; save.hidden = true;
        var vn = el.querySelector('.pk-vn'); if (vn) vn.textContent = (idx + 1) + '／' + n;
        stage.innerHTML = '<span class="xp-pv-spin" role="status" aria-label="讀取中"></span>';
        if (!m.vid) {
          function fail() {
            if (el.__closing || my !== turnId) return;
            if (gest) { gest.destroy(); gest = null; }
            save.hidden = true;
            save.removeAttribute('href');
            stage.innerHTML = '<div class="pk-gone" role="status"><b>照片讀取失敗</b><button type="button" data-x="retry">重新載入</button></div>';
          }
          watch(m.pic, src => {
            if (!src) { fail(); return; }
            stage.innerHTML = '<img alt="' + esc(m.text || '第 ' + (idx + 1) + ' 張照片') + '" src="' + esc(src) + '">';
            stage.firstElementChild.onerror = fail;
            save.href = src; save.download = 'warmth-photo.jpg'; save.hidden = false;
            if (source && my===1) window.WarmthMotion?.expandImage(stage.firstElementChild,source);
            if (window.YWPinch) gest = window.YWPinch.attach(stage, stage.firstElementChild, { zoom: true, backdrop: el.querySelector('.xp-view-bd'), fade: [cap, el.querySelector('.xp-view-bar')], onTap: function () { if (eat < Date.now()) shut(); }, onClose: shut });
          });
          return;
        }
        watch(m.pic, value => {
          src = value;
          const v = stage.querySelector('video');
          if (v && src) v.poster = src;
        });
        var body = live[m.vid.key];
        (body ? Promise.resolve(body) : VID.get(m.vid.key)).then(function (f) {
          if (my !== turnId || el.__closing) return;
          if (!f) { gone(m, src); return; }
          K.stopVoice();
          url = URL.createObjectURL(f);
          stage.innerHTML = '<video controls playsinline preload="metadata"' + (src ? ' poster="' + esc(src) + '"' : '') + '></video>';
          var v = stage.firstElementChild; v.src = url;
          v.addEventListener('error', function () { if (my === turnId && url) gone(m, src, '這台裝置播不出這段影片的格式，可以存下來用別的 App 看。'); });
          if (shown) v.play().catch(function () { /* 等使用者自己按 */ });
          save.href = url; save.download = (f.name || 'warmth-video').replace(/[\\/:*?"<>|]/g, '_'); save.hidden = false;
        });
      }
      function gone(m, src, why) {
        const frames = m.vid.frames?.length ? m.vid.frames : [m.pic];
        stage.innerHTML = '<div class="pk-gone"><b>' + (why ? '播不出來' : '影片檔不在這台裝置') + '</b><p>' + esc(why || '影片本體只留在當初傳送的裝置（清過瀏覽資料也會不見）。這裡只剩當時給 TA 看的畫面。') + '</p><div></div></div>';
        const strip = stage.querySelector('.pk-gone > div');
        frames.forEach((path, i) => {
          const im = new Image();
          im.alt = '第 ' + (i + 1) + ' 格畫面';
          im.hidden = true;
          strip.appendChild(im);
          watch(path, value => {
            const frame = value || (i === 0 ? src : '');
            if (!frame) { im.remove(); return; }
            im.src = frame;
            im.hidden = false;
          });
        });
      }
      el.__esc = shut;
      document.addEventListener('keydown', keys);
      stage.addEventListener('pointerdown', function (e) { var t = stage.firstElementChild; down = e.isPrimary && t && t.tagName === 'IMG' && !t.style.transform ? { x: e.clientX, y: e.clientY } : null; }, true);
      stage.addEventListener('pointerup', function (e) {
        if (!down || n < 2) return;
        var dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 2) { eat = Date.now() + 350; setTimeout(function () { go(dx < 0 ? 1 : -1); }, 0); }
      }, true);
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (b) { var x = b.getAttribute('data-x'); if (x === 'close') shut(); else if (x === 'retry') show(); else go(x === 'prev' ? -1 : 1); return; }
        if (e.target === stage && !gest) shut();
      });
      show();
    }

    inst.__pics = { open: openSheet, holdPreviews: holdPreviews, redraw: function () { K.refresh(); }, resend: resend, match: match, tap: tap, rowOf: function (who, id) { return who === inst.state.who && rowMap[String(id)] || String(id); } };
    scheduleVideoSweep();
    K.refresh();
  });
})();
