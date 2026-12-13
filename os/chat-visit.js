/* 聊天室：串門（WARMTH OS · 一對一聊天，2026-12-12）
   角色去找另一個角色聊天。後端在 index.app.js 的 ywVisit*：兩位輪流、各自用平常回你的那套流程說一句，
   整段（開頭、每一句、結尾）同時寫進兩位跟你的聊天（訊息的 meta.visit；adapters.js 的 mapMsg 變成 xk:'visit'）。
   - 這裡把它畫成同一段框起來的區塊：開頭有兩個疊在一起的頭像和「A 去找了 B 聊天」，中間是兩人的對話，最後一行是怎麼結束的。
   - 串門進行中：兩邊的聊天都有「叫停」（區塊開頭、輸入框上方的藥丸）。按了馬上生效：正在寫的那句可以寫完，但不會再接下去。
   - 進行中的那一場從 GET /api/visits/now 和即時事件 { type:'visit', st:'run'|'stopping'|'end' } 知道。
   模板欄位在 Main.dc.html 的 m.xVisit 區塊，樣式在 chat-visit.css。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xvChat) return;
  window.__xvChat = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xv) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xv = true;

    var run = null, stopBusy = false;
    function live() { return inst.__live || null; }
    function chars() { var L = live(), o = {}; if (L && L.charOf) Object.keys(L.charOf).forEach(function (k) { var c = L.charOf[k]; if (c && c.id) o[c.id] = c; }); return o; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function hm(ts) { var d = new Date(ts || Date.now()); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    function lastChar(n) { var a = Array.from(String(n || '？')); return a[a.length - 1] || '？'; }
    function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
    function cssURL(u) { return 'url("' + String(u || '').replace(/["\\\n\r;()]/g, function (c) { return encodeURIComponent(c); }) + '")'; }

    // ---------- 頭像：/uploads 的、data: 的先換成 blob 網址（行內樣式裡不能有分號） ----------
    var avs = {};
    function avatarURL(src) {
      src = String(src || '').trim();
      if (!src) return '';
      if (avs[src] !== undefined) return avs[src];
      if (/^\/uploads\//.test(src) || /^data:image\//i.test(src)) {
        avs[src] = '';
        var host = W.host, get = /^\/uploads\//.test(src) && host && host.fetch ? host.fetch(src) : fetch(src);
        Promise.resolve(get).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
          .then(function (b) { avs[src] = URL.createObjectURL(b); refresh(); }, function () { avs[src] = ''; });
        return '';
      }
      if (/^(https?:|blob:)/i.test(src)) return (avs[src] = src);
      if (src.charAt(0) === '/') return (avs[src] = '..' + src);
      return (avs[src] = /^[\w.\/-]+$/.test(src) ? src : '');
    }
    // 跟聊天室頂端同一套：有頭像用頭像（adapters 已經換好的 pic 優先），沒有就用同一個底色＋名字最後一個字
    function whoOf(id) { var L = live(), k = null; if (L && L.charOf) Object.keys(L.charOf).forEach(function (x) { if (L.charOf[x] && L.charOf[x].id === id) k = x; }); return k && inst.WHO ? inst.WHO[k] || null : null; }
    function face(id, name) {
      var c = chars()[id], w = whoOf(id), pic = w && typeof w.pic === 'string' && /^(blob:|https?:|data:image\/)/.test(w.pic) ? w.pic : '';
      var u = pic && !/^data:/.test(pic) ? pic : c ? avatarURL(c.avatar) : '', h = hue(id || name);
      var bg = w && w.color ? String(w.color) : 'linear-gradient(135deg, hsl(' + h + ' 62% 70%), hsl(' + ((h + 40) % 360) + ' 58% 58%))';
      return { bg: u ? 'center / cover no-repeat ' + cssURL(u) + ', ' + bg : bg, mk: u ? '' : lastChar((c && c.name) || name) };
    }

    // ---------- 進行中的那一場 ----------
    function sync() { W.api('/api/visits/now').then(function (r) { run = r && r.running ? r.running : null; refresh(); paintPill(); }, function () { /* 舊版後端 */ }); }
    sync();
    W.on(function (ev) {
      if (!ev || ev.type !== 'visit') return;
      if (ev.st === 'end') { if (!run || run.id === ev.id) run = null; stopBusy = false; }
      else run = { id: ev.id, host: ev.host, guest: ev.guest, hn: ev.hn, gn: ev.gn, stopping: ev.st === 'stopping' || !!ev.stopping };
      refresh(); paintPill();
    });
    function involves(who) { var c = chOf(who); return !!(run && c && (c.id === run.host || c.id === run.guest)); }
    function stop() {
      if (!run || run.stopping || stopBusy) return;
      stopBusy = true; run.stopping = true; refresh(); paintPill();
      W.api('/api/visits/stop', { body: { id: run.id } }).then(function (r) {
        stopBusy = false;
        flash(r && r.ok ? '叫停了：正在說的這句說完就結束' : '這次串門已經結束了');
        if (!(r && r.ok)) { run = null; refresh(); paintPill(); }
      }, function (e) { stopBusy = false; if (run) run.stopping = false; refresh(); paintPill(); flash('沒有叫停成功：' + (e && e.message ? e.message : '連線失敗')); });
    }

    // ---------- 畫面欄位 ----------
    function kindOf(V) { return V.head ? 'head' : V.end ? 'end' : 'line'; }
    function same(x, V) { return !!(x && x.xk === 'visit' && x.visit && x.visit.id === V.id); }
    function paint(vm, m, list, i) {
      var V = m.visit || {}, k = kindOf(V), now = !!(run && run.id === V.id), prev = same(list[i - 1], V), next = same(list[i + 1], V);
      var hn = String(V.hn || 'TA'), gn = String(V.gn || 'TA');
      Object.assign(vm, { isSys: false, theirs: false, mine: false, isInv: false, xErr: false, xThink: false, xSearch: false, xChoice: false, xVisit: true,
        xvHead: k === 'head', xvLine: k === 'line', xvEnd: k === 'end', xid: String(m.id),
        xvCls: ['xv-' + k, prev ? 'xv-cont' : '', next ? 'xv-more' : '', now ? 'xv-live' : '', vm.xlCls || ''].join(' ').replace(/\s+/g, ' ').trim() });
      if (prev) vm.mt = '0px';
      if (k === 'head') {
        var a = face(V.host, hn), b = face(V.guest, gn), st = V.st, n = +V.n || 0;
        var sub = hm(m.ts) + (now ? (run.stopping ? ' · 叫停了，說完這句就結束' : ' · 正在聊…') : st === 'stop' ? ' · 你叫停了' : n ? ' · 聊了 ' + n + ' 句' : '');
        Object.assign(vm, { xvBgA: a.bg, xvMkA: a.mk, xvBgB: b.bg, xvMkB: b.mk, xvLabel: hn + ' 去找了 ' + gn + ' 聊天', xvSub: sub,
          xvStopOn: now, xvStopT: run && run.stopping ? '叫停中…' : '叫停', xvStopAria: '叫停 ' + hn + ' 和 ' + gn + ' 的串門',
          xvAria: hn + ' 去找了 ' + gn + ' 聊天（串門，不是跟你聊的）' });
      } else if (k === 'line') {
        var isHost = m.vSender ? m.vSender === V.host : V.who === V.host, who = isHost ? hn : gn, f = face(isHost ? V.host : V.guest, who);
        // 跟上一句是同一個人說的：不再重複頭像和名字，像一般聊天那樣疊在一起
        var pm = list[i - 1], pv = pm && pm.visit, sameSp = !!(prev && pv && !pv.head && !pv.end && (pm.vSender || pv.who) === (m.vSender || V.who));
        Object.assign(vm, { xvWho: who, xvText: String(m.text || '').trim(), xvDotBg: f.bg, xvDotMk: f.mk, xvSide: (isHost ? 'xv-h' : 'xv-g') + (sameSp ? ' xv-same' : ''),
          xvAria: who + ' 對 ' + (isHost ? gn : hn) + ' 說：' + String(m.text || '').trim() });
      } else {
        var t = String(m.text || '').trim().replace(/^（/, '').replace(/）$/, '');
        var ea = face(V.host, hn), eb = face(V.guest, gn);
        Object.assign(vm, { xvEndT: t || '聊完了', xvAria: '串門結束：' + (t || '聊完了'), xvBgA: ea.bg, xvMkA: ea.mk, xvBgB: eb.bg, xvMkB: eb.mk });
      }
    }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (vm && m && m.xk === 'visit') paint(vm, m, list, i);
          else if (vm && vm.xVisit) vm.xVisit = false;
        });
      } catch (e) { console.warn('[chat-visit]', e); }
      schedulePill();
      return v;
    };

    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xv]');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      if (b.getAttribute('data-xv') === 'stop') stop();
    }, true);

    // ---------- 輸入框上方的「叫停」藥丸（區塊開頭捲出畫面時也按得到） ----------
    var pill = null, pillTx = null, pillBtn = null, raf = 0;
    function schedulePill() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paintPill(); }); }
    function paintPill() {
      var foot = root.querySelector('.cr-foot'), show = !!(foot && inst.state.view === 'chat' && involves(inst.state.who));
      root.classList.toggle('xv-pon', show);
      if (!show) { if (pill) pill.classList.remove('on'); return; }
      if (!pill) {
        pill = document.createElement('div');
        pill.className = 'xv-pill'; pill.setAttribute('role', 'status');
        pill.innerHTML = '<i class="xv-pd" aria-hidden="true"><b></b><b></b><b></b></i><span class="xv-pt"></span><button type="button" class="xv-pgo">叫停</button>';
        pillTx = pill.querySelector('.xv-pt'); pillBtn = pill.querySelector('.xv-pgo');
        pillBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); stop(); });
      }
      if (pill.parentNode !== foot) foot.appendChild(pill);
      pillTx.textContent = run.stopping ? '叫停了，這句說完就結束' : (run.hn || 'TA') + ' 正在找 ' + (run.gn || '朋友') + ' 串門';
      pillBtn.hidden = !!run.stopping;
      pillBtn.setAttribute('aria-label', '叫停 ' + (run.hn || 'TA') + ' 和 ' + (run.gn || '朋友') + ' 的串門');
      requestAnimationFrame(function () { pill.classList.add('on'); });
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sync(); });
  });
})();
