/* 聊天室：請 TA 唱你選的歌（WARMTH OS · 一對一聊天，2026-12-12）
   歌由玩家自己架的唱歌服務（tools/sing-server）做：人聲分離 → RVC 換成 TA 的聲音 → 混回伴奏。連線在 sing-client.js（YWSingSvc）。
   - ＋ 面板的「請 TA 唱歌」：先問要「唱你選的歌」（這裡）還是「幫你寫一首新歌」（外殼的 YWSing，原本的那個）。
   - 唱歌的面板：從手機選一首歌、調音高、整首歌／清唱 → 送出，看進度、可以取消；關掉面板也會在背景等，輸入框上方有一顆藥丸。
     送出去還沒唱完的歌記在 warmth.sing.pending，聊天室重新打開會接著等。
   - 唱好了：把成品傳到 /api/upload/audio，再呼叫 /api/characters/:id/cover-msg（yw-cover-api.js），TA 在聊天裡傳一則「歌」。
   - 「歌」的訊息（adapters.js mapMsg 的 xk:'song'）畫在 Main.dc.html 的 m.xSong：播放鍵、波形、秒數、「這是 TA 唱的」、收藏。
   歌名、檔名、服務回來的訊息一律當純文字（textContent／esc）。服務密碼不經過這裡以外的任何地方，也不印在 console。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__ysgChat) return;
  window.__ysgChat = true;

  W.adapt('Main', function (inst) {
    var S = window.YWSingSvc;
    if (!S || !inst || typeof inst.renderVals !== 'function' || inst.__ysg) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__ysg = true;

    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function whoOfId(id) { var L = live(), k = null; if (L && L.charOf) Object.keys(L.charOf).forEach(function (x) { if (L.charOf[x] && L.charOf[x].id === id) k = x; }); return k; }
    function nameOf(cid) { var k = whoOfId(cid), c = k ? chOf(k) : null; return (c && c.name) || 'TA'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function svg(d, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
    var IC = { mic: 'M12 4a2.8 2.8 0 0 1 2.8 2.8v4.4a2.8 2.8 0 0 1-5.6 0V6.8A2.8 2.8 0 0 1 12 4zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20', pen: 'M5 19l1-4L15.5 5.5a2 2 0 0 1 3 3L9 18zM13.5 7.5l3 3', x: 'M6 6l12 12M18 6L6 18', up: 'M12 16V4M7 9l5-5 5 5M5 20h14', note: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' };

    // ================= 送出去的歌：在背景等它唱完 =================
    var tracks = {};   // 工作 id → { jid, cid, title, pitch, job, err, st:'up'|'wait'|'deliver'|'done'|'fail', ctl }
    function trackOf(cid) { for (var k in tracks) if (tracks[k].cid === cid && tracks[k].st !== 'done') return tracks[k]; return null; }   // 沒唱成的留著，等你按「知道了」
    function track(jid, p) {
      if (tracks[jid]) return tracks[jid];
      var t = tracks[jid] = { jid: jid, cid: p.cid, title: p.title || '一首歌', pitch: +p.pitch || 0, job: null, err: '', st: 'wait', ctl: new AbortController() };
      S.wait(jid, function (j, e) {
        if (e) { t.net = e.message; paintAll(); return; }
        t.net = ''; t.job = j; paintAll();
      }, t.ctl.signal, function () { return document.hidden ? 15000 : (sheet && sheet.cid === t.cid ? 1500 : 4000); }).then(function (j) {
        t.job = j;
        if (j.state === 'done') return deliver(t);
        S.setPending(jid, null);
        if (j.state === 'canceled') { t.st = 'fail'; t.err = ''; delete tracks[jid]; if (!(sheet && sheet.cid === t.cid)) flash('取消了〈' + t.title + '〉'); }
        else { t.st = 'fail'; t.err = j.error || '唱歌服務沒有說原因'; if (!(sheet && sheet.cid === t.cid)) flash(nameOf(t.cid) + ' 沒唱成：' + t.err); }
        paintAll();
      }, function (e) {
        if (e.code === 'abort') return;
        // 服務上找不到這件工作（重裝、清掉了）：不再等；其他錯誤（一直連不上）先留著，下次打開聊天室再等
        if (e.code === 'notfound') S.setPending(jid, null);
        t.st = 'fail'; t.err = e.message; paintAll();
        if (!(sheet && sheet.cid === t.cid)) flash(nameOf(t.cid) + ' 的歌暫時拿不到：' + e.message);
      });
      return t;
    }
    // 唱好了：拿成品 → 算波形 → 傳到這台的上傳區 → TA 傳一則「歌」
    function deliver(t) {
      t.st = 'deliver'; paintAll();
      return S.result(t.jid).then(function (r) {
        var mime = /wav/i.test(r.mime) ? 'audio/wav' : /mp4|m4a|aac/i.test(r.mime) ? 'audio/mp4' : 'audio/mpeg';
        return shape(r.blob).then(function (sh) {
          var ext = mime === 'audio/wav' ? 'wav' : mime === 'audio/mp4' ? 'm4a' : 'mp3';
          var fd = new FormData(); fd.append('file', new File([r.blob], 'song.' + ext, { type: mime }));
          return Promise.resolve(W.host.fetch('/api/upload/audio', { method: 'POST', body: fd })).then(function (res) {
            return res.json().catch(function () { return null; }).then(function (d) { if (!res.ok || !d || !d.url) throw new Error((d && d.error) || '歌沒有存進手機'); return d.url; });
          }).then(function (url) {
            return W.api('/api/characters/' + encodeURIComponent(t.cid) + '/cover-msg', { body: { url: url, title: t.title, sec: sh.sec || r.sec, peaks: sh.peaks, pitch: t.pitch } });
          });
        });
      }).then(function () {
        S.setPending(t.jid, null); S.forget(t.jid);
        t.st = 'done'; delete tracks[t.jid];
        if (sheet && sheet.cid === t.cid) closeSheet();
        flash(nameOf(t.cid) + ' 唱好了〈' + t.title + '〉');
        paintAll();
      }, function (e) {
        t.st = 'fail'; t.err = '唱好了，但沒有放進聊天：' + (e && e.message ? e.message : '請再試一次');
        paintAll();
      });
    }
    // 波形（48 格，0～1）和秒數：解不開（格式不支援）就用平均的高度
    function shape(blob) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var flat = function () { var a = []; for (var i = 0; i < 48; i++) a.push(0.5); return { peaks: a, sec: 0 }; };
      if (!AC) return Promise.resolve(flat());
      return blob.arrayBuffer().then(function (buf) {
        var ac = new AC();
        return new Promise(function (res, rej) { var p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }).then(function (ab) {
          var ch = ab.getChannelData(0), n = 48, step = Math.max(1, Math.floor(ch.length / n)), out = [], mx = 0;
          for (var i = 0; i < n; i++) { var s = 0, c = 0; for (var j = i * step; j < Math.min(ch.length, (i + 1) * step); j += 64) { s += ch[j] * ch[j]; c++; } var v = c ? Math.sqrt(s / c) : 0; out.push(v); if (v > mx) mx = v; }
          try { ac.close(); } catch (e) { /* 略過 */ }
          return { peaks: out.map(function (v) { return mx ? Math.round(v / mx * 100) / 100 : 0.5; }), sec: Math.round(ab.duration * 10) / 10 };
        }, function () { try { ac.close(); } catch (e) { /* 略過 */ } return flat(); });
      }, flat);
    }
    // 開聊天室時：接著等之前送出去的歌
    function resume() {
      var P = S.pending();
      Object.keys(P).forEach(function (jid) {
        if (!P[jid] || !P[jid].cid || !S.configured()) return;
        // 上次是連不上、或放進聊天時出錯（還記在 pending）：重新等一次
        if (tracks[jid] && tracks[jid].st === 'fail') delete tracks[jid];
        track(jid, P[jid]);
      });
    }

    // ================= 「歌」的訊息 =================
    var playing = null, audio = null, blobs = {}, raf = 0;
    function bars(peaks, seed) {
      var a = Array.isArray(peaks) && peaks.length ? peaks : [], out = [], n = 32;
      for (var i = 0; i < n; i++) {
        var v;
        if (a.length) { var k = Math.floor(i * a.length / n); v = +a[k] || 0; }
        else { var h = 0, s = String(seed) + i; for (var j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) >>> 0; v = 0.3 + (h % 70) / 100; }
        out.push({ h: Math.round(16 + Math.max(0, Math.min(1, v)) * 84) + '%' });
      }
      return out;
    }
    function favText(m, who) { var s = m.sng || {}; return '［' + ((chOf(who) || {}).name || 'TA') + ' 唱給你聽的歌］〈' + (s.title || '一首歌') + '〉（' + S.fmtSec(s.sec) + '）'; }
    function isFav(m, who) {
      var F = window.WarmthFavorites, c = chOf(who); if (!F || !F.list || !c) return false;
      var t = favText(m, who);
      try { return F.list({ charId: c.id }).some(function (x) { return x.text === t && +x.at === +m.ts; }); } catch (e) { return false; }
    }
    function paint(vm, m, who) {
      var s = m.sng || {}, on = !!(playing && playing.id === String(m.id)), name = (chOf(who) || {}).name || 'TA', title = s.title || '一首歌', fav = isFav(m, who);
      Object.assign(vm, { xSong: true, bub: false, xVoice: false, xPic: false, xCard: false, isStk: false, yvOn: false, xid: String(m.id),
        ysgTitle: title, ysgSec: S.fmtSec(s.sec), ysgBars: bars(s.peaks, m.id),
        ysgCls: on ? (playing.st === 'load' ? 'ysg-on ysg-load' : 'ysg-on') : '',
        ysgPlayA: (on ? '停止播放' : '播放') + name + '唱的〈' + title + '〉',
        ysgAria: name + ' 唱給你聽的歌〈' + title + '〉，' + S.fmtSec(s.sec),
        ysgFavCls: fav ? 'on' : '', ysgFavA: fav ? '已經收藏了' : '收藏這首歌', ysgFavP: fav ? 'true' : 'false' });
    }
    function cardOf(id) { var q = String(id).replace(/["\\]/g, '\\$&'); return root.querySelector('.ysg[data-xmid="' + q + '"]'); }
    function stopSong() {
      if (audio) { try { audio.pause(); } catch (e) { /* 略過 */ } }
      if (playing) { var el = cardOf(playing.id); if (el) { el.style.setProperty('--p', '0%'); var n = el.querySelector('.ysg-now'); if (n) n.textContent = ''; } }
      playing = null; cancelAnimationFrame(raf); refresh();
    }
    function tick() {
      cancelAnimationFrame(raf);
      if (!playing || !audio) return;
      var el = cardOf(playing.id), d = audio.duration || 0, t = audio.currentTime || 0;
      if (el) { el.style.setProperty('--p', (d ? Math.min(100, t / d * 100) : 0).toFixed(1) + '%'); var n = el.querySelector('.ysg-now'); if (n) n.textContent = S.fmtSec(t) + ' / '; }
      raf = requestAnimationFrame(tick);
    }
    function play(m) {
      var id = String(m.id), s = m.sng || {};
      if (playing && playing.id === id) { stopSong(); return; }
      stopSong();
      if (!/^\/uploads\/[\w.-]+$/.test(String(s.url || ''))) { flash('找不到這首歌的檔案了'); return; }
      try { document.querySelectorAll('audio').forEach(function (a) { if (a !== audio) a.pause(); }); } catch (e) { /* 略過 */ }
      var me = playing = { id: id, st: 'load' }; refresh();
      var get = blobs[s.url] ? Promise.resolve(blobs[s.url]) : Promise.resolve(W.host.fetch(s.url)).then(function (r) { if (!r || !r.ok) throw new Error('gone'); return r.blob(); }).then(function (b) { return (blobs[s.url] = URL.createObjectURL(b)); });
      get.then(function (u) {
        if (playing !== me) return;
        if (!audio) { audio = new Audio(); audio.addEventListener('ended', stopSong); }
        audio.src = u;
        return audio.play().then(function () { if (playing !== me) return; me.st = 'play'; refresh(); tick(); });
      }).catch(function (e) {
        if (playing !== me) return;
        flash(e && e.message === 'gone' ? '找不到這首歌的檔案了（可能換了裝置，或清掉了資料）' : '播放不了：再點一次試試');
        stopSong();
      });
    }
    function fav(m, who) {
      var F = window.WarmthFavorites, c = chOf(who);
      if (!F || !c) { flash('收藏夾還沒載入，再試一次'); return; }
      if (isFav(m, who)) { flash('已經收藏了，在「收藏夾」可以看到'); return; }
      var ok = F.add({ messageId:m.sid, text: favText(m, who), from: 'char', charId: c.id, charName: c.name, at: m.ts, note: '這是 TA 唱的' });
      if (m.sid) W.api('/api/messages/' + encodeURIComponent(m.sid) + '/keep', { body: {} }).catch(function () {});
      flash(ok ? '收藏了，在「收藏夾」可以看到' : F.lastError || '已經收藏了');
      refresh();
    }
    function msgOf(xid) { var who = inst.state.who; return thread(who).filter(function (m) { return String(m.id) === String(xid); })[0] || null; }
    root.addEventListener('click', function (e) {
      var card = e.target.closest && e.target.closest('.ysg[data-xmid]');
      if (!card || !root.contains(card)) return;
      var m = msgOf(card.getAttribute('data-xmid'));
      if (!m || m.xk !== 'song') return;
      e.preventDefault(); e.stopPropagation();
      if (e.target.closest('[data-ysg="fav"]')) fav(m, inst.state.who);
      else play(m);
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden && playing) stopSong(); });

    // ================= ＋ 面板 =================
    function tools(list, who) {
      var c = chOf(who); if (!c) return list;
      var at = list.findIndex(function (o) { return o && o.n === '請 TA 唱歌'; });
      var mine = function (orig) {
        return { n: '請 TA 唱歌', icon: IC.mic, bg: 'rgba(255,196,110,.18)', ic: '#FFD58A', btn: true, link: false, href: '',
          run: function () { inst.setState({ sheet: '' }); if (orig) choose(who, orig); else openSheet(who); } };
      };
      if (at >= 0) { var o = list[at]; list = list.slice(); list[at] = Object.assign({}, o, { run: mine(o.run).run }); }
      else list = list.concat([mine(null)]);
      return list;
    }
    // 兩種唱歌：這裡的「唱你選的歌」、外殼的「寫一首新歌」（原本的那個）
    function choose(who, orig) {
      var c = chOf(who), name = (c && c.name) || 'TA';
      var box = layer('ysg-choose', '請 ' + name + ' 唱歌');
      box.body.innerHTML =
        '<button type="button" class="ysg-opt" data-o="pick"><span class="ysg-oi">' + svg(IC.note) + '</span><span class="t"><b>唱你選的歌</b><small>從手機選一首歌，用 ' + esc(name) + ' 的聲音重新唱（你自己架的唱歌服務）</small></span></button>' +
        '<button type="button" class="ysg-opt" data-o="new"><span class="ysg-oi">' + svg(IC.pen) + '</span><span class="t"><b>幫你寫一首新歌</b><small>' + esc(name) + ' 自己作詞作曲唱給你聽</small></span></button>';
      box.body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-o]'); if (!b) return;
        box.close();
        if (b.getAttribute('data-o') === 'pick') openSheet(who);
        else { try { orig(); } catch (er) { flash('打不開：' + (er && er.message ? er.message : '請再試一次')); } }
      });
    }

    // ================= 面板（對話框） =================
    function layer(cls, title) {
      var wrap = document.createElement('div');
      wrap.className = 'ysg-layer ' + cls;
      wrap.innerHTML = '<div class="ysg-dim"></div><section class="ysg-card" role="dialog" aria-modal="true"><header class="ysg-hd"><b class="ysg-ht"></b><button type="button" class="ysg-close" aria-label="關閉">' + svg(IC.x) + '</button></header><div class="ysg-body"></div></section>';
      wrap.querySelector('.ysg-ht').textContent = title;
      var card = wrap.querySelector('.ysg-card'), tid = 'ysgT' + Math.random().toString(36).slice(2, 7);
      wrap.querySelector('.ysg-ht').id = tid; card.setAttribute('aria-labelledby', tid);
      root.appendChild(wrap);
      requestAnimationFrame(function () { wrap.classList.add('in'); });
      var o = { el: wrap, body: wrap.querySelector('.ysg-body'), close: function () {
        if (o.closed) return; o.closed = true;
        wrap.classList.remove('in'); wrap.classList.add('out');
        setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 260);
        if (o.onClose) o.onClose();
      } };
      wrap.querySelector('.ysg-dim').addEventListener('click', o.close);
      wrap.querySelector('.ysg-close').addEventListener('click', o.close);
      wrap.addEventListener('keydown', function (e) { if (e.key === 'Escape') o.close(); });
      setTimeout(function () { var f = wrap.querySelector('.ysg-close'); if (f) f.focus(); }, 60);
      return o;
    }

    var sheet = null;   // { cid, who, box, file, title, pitch, mode, err, up, busy, hErr, ctl }
    function openSheet(who) {
      var c = chOf(who); if (!c) return;
      if (sheet) sheet.box.close();
      var box = layer('ysg-sing', '請 ' + c.name + ' 唱歌');
      sheet = { cid: c.id, who: who, name: c.name, box: box, file: null, title: '', pitch: 0, mode: 'song', err: '', up: -1, busy: false, hErr: '' };
      var me = sheet;
      box.onClose = function () { if (sheet === me) { if (me.ctl) me.ctl.abort(); sheet = null; } paintPill(); };
      drawSheet();
      // 先問一下服務在不在（不擋：連不到也讓你選歌，送出時再說一次）
      if (S.configured() && S.voiceOf(c.id) && S.voiceOf(c.id).state === 'ready' && !trackOf(c.id)) {
        S.health().then(function (h) { if (sheet !== me) return; me.h = h; if (!h.can_sing) { me.hErr = '唱歌服務的模型還沒裝好，現在不能唱。'; drawSheet(); } }, function (e) { if (sheet !== me) return; me.hErr = e.message; drawSheet(); });
      }
      box.body.addEventListener('click', onSheetClick);
      box.body.addEventListener('change', onSheetChange);
      box.body.addEventListener('input', onSheetInput);
      paintPill();
    }
    function closeSheet() { if (sheet) sheet.box.close(); }
    function drawSheet() {
      if (!sheet) return;
      var s = sheet, b = s.box.body, v = S.voiceOf(s.cid), t = trackOf(s.cid), name = esc(s.name), h = '';
      if (!S.configured()) {
        h = '<p class="ysg-p">還沒有設定<b>唱歌服務</b>。唱歌要靠你自己架在電腦上的小服務（有 NVIDIA 顯示卡的電腦最好），App 會把歌傳過去，用 ' + name + ' 的聲音重新唱。</p>' +
          '<div class="ysg-acts"><button type="button" class="ysg-btn p" data-a="go-svc">去設定唱歌服務</button></div>';
      } else if (t) {
        var j = t.job, pct = t.st === 'deliver' ? 100 : j ? Math.max(1, Math.round(j.pct || 0)) : 0;
        var line = t.st === 'fail' ? t.err : t.st === 'deliver' ? '唱好了，正在放進聊天裡…' : t.net ? t.net : j ? S.jobLine(j) : '送出了，等唱歌服務開始…';
        h = '<div class="ysg-run"><div class="ysg-rt"><b>〈' + esc(t.title) + '〉</b><span id="ysgPct">' + (t.st === 'fail' ? '' : pct + '%') + '</span></div>' +
          '<div class="ysg-bar' + (t.st === 'fail' ? ' bad' : '') + '" role="progressbar" aria-label="唱歌進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i id="ysgBar" style="width:' + pct + '%"></i></div>' +
          '<p class="ysg-line' + (t.st === 'fail' ? ' bad' : '') + '" id="ysgLine" role="' + (t.st === 'fail' ? 'alert' : 'status') + '">' + esc(line) + '</p></div>';
        if (t.st === 'fail') h += '<div class="ysg-acts"><button type="button" class="ysg-btn" data-a="dismiss">知道了</button>' + (t.job && t.job.state === 'done' ? '<button type="button" class="ysg-btn p" data-a="retry-deliver">再放一次</button>' : '') + '</div>';
        else h += '<p class="ysg-hint">可以先關掉這個視窗，唱好了 ' + name + ' 會在聊天裡傳給你。</p><div class="ysg-acts"><button type="button" class="ysg-btn bad" data-a="cancel"' + (t.st === 'deliver' ? ' disabled' : '') + '>取消</button><button type="button" class="ysg-btn" data-a="hide">先關掉</button></div>';
      } else if (!v || v.state !== 'ready') {
        h = '<p class="ysg-p">' + (v && v.state === 'training' ? name + ' 的聲音還在練，練好才能唱。' : name + ' 還沒有<b>唱歌的聲音</b>：先幫 TA 練一個（或匯入現成的模型）。') + '</p>' +
          '<div class="ysg-acts"><button type="button" class="ysg-btn p" data-a="go-voice">' + (v && v.state === 'training' ? '看練習進度' : '去設定 TA 唱歌的聲音') + '</button></div>';
      } else {
        h += s.hErr && !s.err ? '<div class="ysg-err" role="alert">' + esc(s.hErr) + '</div>' : '';   // 送出後有新的錯誤，就只顯示那一個
        h += '<label class="ysg-file"><input type="file" id="ysgFile" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac" hidden>' + svg(IC.up) +
          '<span class="t"><b>' + (s.file ? esc(s.file.name) : '從手機選一首歌') + '</b><small>' + (s.file ? Math.max(1, Math.round(s.file.size / 1048576 * 10) / 10) + ' MB · 點一下換一首' : 'mp3、m4a、wav 都可以，最多 ' + ((s.h && s.h.max_mb) || 60) + ' MB、15 分鐘') + '</small></span></label>';
        h += '<label class="ysg-fld"><span>歌名</span><input type="text" id="ysgTitle" maxlength="40" placeholder="會顯示在聊天裡" value="' + esc(s.title) + '"></label>';
        h += '<div class="ysg-fld"><span>這首歌是</span><div class="ysg-seg" role="radiogroup" aria-label="這首歌是">' +
          '<button type="button" role="radio" data-a="mode" data-v="song" aria-checked="' + (s.mode === 'song') + '" class="' + (s.mode === 'song' ? 'on' : '') + '">整首歌（有伴奏）</button>' +
          '<button type="button" role="radio" data-a="mode" data-v="vocals" aria-checked="' + (s.mode === 'vocals') + '" class="' + (s.mode === 'vocals' ? 'on' : '') + '">只有清唱人聲</button></div></div>';
        h += '<label class="ysg-fld"><span>音高 <b id="ysgPv">' + (s.pitch > 0 ? '+' : '') + s.pitch + '</b></span><input type="range" id="ysgPitch" min="-12" max="12" step="1" value="' + s.pitch + '" aria-valuetext="' + (s.pitch > 0 ? '升 ' : s.pitch < 0 ? '降 ' : '') + Math.abs(s.pitch) + ' 個半音"></label>';
        h += '<p class="ysg-hint">原唱跟 ' + name + ' 的聲音高低差很多時再調：女生的歌給男聲唱，調低 4～6；男生的歌給女聲唱，調高 4～6。一格是一個半音。</p>';
        if (s.up >= 0) h += '<div class="ysg-run"><p class="ysg-line" id="ysgUp">上傳歌曲 ' + Math.round(s.up * 100) + '%</p><div class="ysg-bar"><i id="ysgUpBar" style="width:' + Math.round(s.up * 100) + '%"></i></div></div>';
        if (s.err) h += '<div class="ysg-err" role="alert">' + esc(s.err) + '</div>';
        h += '<div class="ysg-acts">' + (s.busy ? '<button type="button" class="ysg-btn" data-a="abort-up">取消</button>' : '') + '<button type="button" class="ysg-btn p" data-a="send"' + (!s.file || s.busy ? ' disabled' : '') + '>請 ' + name + ' 唱</button></div>';
        h += '<p class="ysg-note">只用你有權使用的聲音和歌；成品只在你和 TA 的聊天裡。</p>';
      }
      b.innerHTML = h;
    }
    function paintAll() {
      paintPill();
      if (!sheet) return;
      var t = trackOf(sheet.cid);
      // 進度只改數字和長條，不整個重畫（按鈕不會跳）
      var l = sheet.box.body.querySelector('#ysgLine'), bar = sheet.box.body.querySelector('#ysgBar'), p = sheet.box.body.querySelector('#ysgPct');
      if (t && t.st === 'wait' && l && bar) {
        var j = t.job, pct = j ? Math.max(1, Math.round(j.pct || 0)) : 0;
        l.textContent = t.net || (j ? S.jobLine(j) : '送出了，等唱歌服務開始…'); bar.style.width = pct + '%'; if (p) p.textContent = pct + '%';
        if (bar.parentNode) bar.parentNode.setAttribute('aria-valuenow', String(pct));
        return;
      }
      drawSheet();
    }
    function onSheetInput(e) {
      if (!sheet) return;
      if (e.target.id === 'ysgTitle') sheet.title = e.target.value;
      if (e.target.id === 'ysgPitch') {
        sheet.pitch = Math.max(-12, Math.min(12, parseInt(e.target.value, 10) || 0));
        var pv = sheet.box.body.querySelector('#ysgPv'); if (pv) pv.textContent = (sheet.pitch > 0 ? '+' : '') + sheet.pitch;
        e.target.setAttribute('aria-valuetext', (sheet.pitch > 0 ? '升 ' : sheet.pitch < 0 ? '降 ' : '') + Math.abs(sheet.pitch) + ' 個半音');
      }
    }
    function onSheetChange(e) {
      if (!sheet || e.target.id !== 'ysgFile') return;
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      var max = ((sheet.h && sheet.h.max_mb) || 60) * 1048576;
      if (f.size > max) { sheet.err = '這首歌的檔案太大了（最多 ' + Math.round(max / 1048576) + ' MB）。'; drawSheet(); return; }
      if (f.type && !/^audio\//.test(f.type) && !/\.(mp3|m4a|wav|flac|ogg|aac|opus)$/i.test(f.name)) { sheet.err = '這個看起來不是音樂檔。'; drawSheet(); return; }
      sheet.file = f; sheet.err = '';
      if (!sheet.title) sheet.title = Array.from(f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()).slice(0, 40).join('');
      drawSheet();
    }
    function onSheetClick(e) {
      var b = e.target.closest && e.target.closest('[data-a]');
      if (!b || !sheet || b.disabled) return;
      var a = b.getAttribute('data-a'), s = sheet;
      if (a === 'go-svc') { closeSheet(); W.go('Sing.html'); return; }
      if (a === 'go-voice') { var id = s.cid; closeSheet(); W.go('Sing.html#c=' + encodeURIComponent(id)); return; }
      if (a === 'mode') { s.mode = b.getAttribute('data-v') === 'vocals' ? 'vocals' : 'song'; drawSheet(); return; }
      if (a === 'send') { send(); return; }
      if (a === 'abort-up') { if (s.ctl) s.ctl.abort(); return; }
      if (a === 'hide') { closeSheet(); return; }
      if (a === 'cancel') {
        var t = trackOf(s.cid); if (!t) return;
        b.disabled = true;
        S.cancel(t.jid).then(function () { /* 等工作回報「取消了」 */ }, function (er) {
          if (er.code === 'notfound') { S.setPending(t.jid, null); t.ctl.abort(); delete tracks[t.jid]; drawSheet(); paintPill(); return; }
          b.disabled = false; flash(er.message);
        });
        return;
      }
      if (a === 'dismiss') { var t2 = trackOf(s.cid); if (t2) { t2.ctl.abort(); S.setPending(t2.jid, null); delete tracks[t2.jid]; } drawSheet(); paintPill(); return; }
      if (a === 'retry-deliver') { var t3 = trackOf(s.cid); if (t3) deliver(t3); }
    }
    function send() {
      var s = sheet; if (!s || !s.file || s.busy) return;
      var v = S.voiceOf(s.cid); if (!v) { drawSheet(); return; }
      var ti = s.box.body.querySelector('#ysgTitle'); if (ti) s.title = ti.value;
      var title = Array.from(String(s.title || '').replace(/\s+/g, ' ').trim()).slice(0, 40).join('') || '一首歌';
      var fd = new FormData();
      fd.append('song', s.file, s.file.name);
      fd.append('voice_id', v.id);
      fd.append('pitch', String(s.pitch));
      fd.append('mode', s.mode);
      fd.append('format', 'mp3');
      fd.append('title', title);
      s.busy = true; s.err = ''; s.up = 0; s.ctl = new AbortController(); drawSheet();
      S.req('/sing', { body: fd, signal: s.ctl.signal, onUp: function (p) { s.up = p; var l = s.box.body.querySelector('#ysgUp'), bb = s.box.body.querySelector('#ysgUpBar'); if (l) l.textContent = '上傳歌曲 ' + Math.round(p * 100) + '%'; if (bb) bb.style.width = Math.round(p * 100) + '%'; } }).then(function (r) {
        s.busy = false; s.up = -1; s.ctl = null;
        if (!r || !r.job_id) throw new Error('唱歌服務沒有回傳工作編號');
        var p = { cid: s.cid, title: title, pitch: s.pitch, mode: s.mode, at: Date.now() };
        S.setPending(r.job_id, p);
        var t = track(r.job_id, p); t.job = r.job || null;
        if (sheet === s) drawSheet();
        paintPill();
      }).catch(function (e) {
        s.busy = false; s.up = -1; s.ctl = null;
        if (e && e.code === 'abort') { s.err = ''; if (sheet === s) drawSheet(); return; }
        s.err = e && e.code === 'notfound' ? '唱歌服務上找不到 TA 的聲音（可能換了服務、或服務重裝過）。到「角色設定 → 唱歌的聲音」重新練或匯入。' : (e && e.message) || '沒有送出去，請再試一次';
        if (sheet === s) drawSheet();
      });
    }

    // ================= 輸入框上方的藥丸（面板關著、TA 還在唱的時候） =================
    var pill = null;
    function paintPill() {
      var foot = root.querySelector('.cr-foot'), c = chOf(inst.state.who), t = c ? trackOf(c.id) : null;
      var show = !!(foot && inst.state.view === 'chat' && t && !(sheet && sheet.cid === c.id));
      root.classList.toggle('ysg-pon', show);
      if (!show) { if (pill) pill.classList.remove('on'); return; }
      if (!pill) {
        pill = document.createElement('div');
        pill.className = 'ysg-pill'; pill.setAttribute('role', 'status');
        pill.innerHTML = '<i class="ysg-pd" aria-hidden="true"><b></b><b></b><b></b></i><span class="ysg-pt"></span><button type="button" class="ysg-pgo">看看</button>';
        pill.querySelector('.ysg-pgo').addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openSheet(inst.state.who); });
      }
      if (pill.parentNode !== foot) foot.appendChild(pill);
      var j = t.job, pct = j ? Math.round(j.pct || 0) : 0;
      pill.querySelector('.ysg-pt').textContent = t.st === 'fail' ? '〈' + t.title + '〉沒唱成' : t.st === 'deliver' ? c.name + ' 唱好了，正在放進聊天…' : c.name + ' 正在練唱〈' + t.title + '〉' + (pct ? ' ' + pct + '%' : '');
      pill.classList.toggle('bad', t.st === 'fail');
      requestAnimationFrame(function () { pill.classList.add('on'); });
    }
    var pillRaf = 0;
    function schedulePill() { if (pillRaf) return; pillRaf = requestAnimationFrame(function () { pillRaf = 0; paintPill(); }); }

    // ================= 接上聊天室 =================
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (vm && m && m.xk === 'song') paint(vm, m, who);
          else if (vm && vm.xSong) vm.xSong = false;
        });
        if (v && Array.isArray(v.tools)) v.tools = tools(v.tools, who);
      } catch (e) { console.warn('[chat-sing]', e && e.message); }
      schedulePill();
      return v;
    };
    document.addEventListener('warmth:favorites', function () { refresh(); });
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.sing.pending') resume(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });
    resume();
    refresh();
  });
})();
