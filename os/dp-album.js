/* 傳話遊戲・畫冊回放（os/dp-album.js）
 * DP.albumFrom(o)：一局傳話結束後，把畫冊整理成可以存檔的格式（JSON 安全）。
 * DP.SCREENS.album：
 *   剛玩完（fresh）：一頁一頁揭曉，畫的頁面照原本的筆順重播；房主（本機就是你）控制自動播放和速度，也可以一頁一頁按。
 *   從作品集打開：全部攤開，任何一張畫都可以再重播。
 *   每一頁都可以按表情、留言；看完之後可以投「最佳畫作」「最好笑的傳話」（可以不投，不排名次，只顯示票數）。
 *   動畫接龍：每本畫冊是一段動畫，有播放器（2～24 FPS、循環、倒著播、洋蔥皮、時間軸）可以存成 GIF。
 *   漫畫接龍：長圖排成兩欄的漫畫頁。
 *   匯出：長圖 PNG、GIF（每頁一格；動畫照 FPS）、發到 ANGEL.NET（最多 9 張）、收藏。
 * 畫冊格式：{ v, id, mode, t, title, online, fps, seats:[{ name, avatar, ai, me, pid, persona }],
 *   books:[{ owner, title, pages:[{ seat, kind, step, text?, draw?, auto? }] }],
 *   fx:{ reacts:{ 'b.p':{ emoji:[座位] } }, comments:{ 'b.p':[{ seat, text, at, demo? }] }, votes:{ best:{ 座位:'b.p' }, fun:{ 座位:b } } }, seen }
 * 存進作品集時畫作用 DPCanvas.pack 壓縮（kind:'album'，album 欄位）。
 */
(function () {
  'use strict';
  var DP = window.DP; if (!DP) return;
  var E = DP.E, C = DP.C, AI = DP.AI, esc = DP.esc, $ = DP.$, $$ = DP.$$, ic = DP.ic;
  // 和 DPAI.EMOJI、伺服器的白名單同一份：角色按的表情一定在這裡面
  var EMOJI = (AI && AI.EMOJI) || ['😂', '😍', '👏', '😳', '🤯', '❤️'];
  var FONT = '"PingFang TC","Noto Sans TC","Hiragino Sans","Microsoft JhengHei","Heiti TC",sans-serif';
  var INK = '#2B2340', PAPER = '#FFF7EE', SPEED = { slow: { k: 1, hold: 3400 }, mid: { k: 1.7, hold: 2300 }, fast: { k: 3, hold: 1400 } };

  // ───────── 格式 ─────────
  function albumFrom(o) {
    var m = E.mode(o.mode) || E.mode('classic');
    var books = (o.books || []).map(function (b) {
      return { owner: b.owner, title: DP.clip(b.title || '', 60), pages: (b.pages || []).filter(Boolean).map(function (p) {
        var q = { seat: p.seat, kind: p.kind, step: p.step };
        if (p.text != null) q.text = String(p.text);
        if (p.draw) q.draw = C.unpack(p.draw);
        if (p.auto) q.auto = true;
        return q;
      }) };
    });
    var A = {
      v: 1, id: 'a' + DP.uid(), mode: m.id, t: Date.now(), online: !!o.online, fps: (o.cfg && o.cfg.fps) || 8,
      seats: (o.seats || []).map(function (s) { return { name: s.name, avatar: s.avatar || (s.person && s.person.avatar) || '', ai: !!s.ai, me: !!s.me, pid: s.person ? s.person.id : (s.id || ''), persona: s.persona ? s.persona.id : '' }; }),
      books: books, fx: { reacts: {}, comments: {}, votes: { best: {}, fun: {} } }, seen: false
    };
    A.title = titleOf(A);
    Object.defineProperty(A, '_live', { value: o.seats || [], enumerable: false, writable: true });
    return A;
  }
  function titleOf(A) {
    var m = E.mode(A.mode), t = A.books[0] && A.books[0].title;
    return t ? '「' + DP.clip(t, 14) + '」' + (A.books.length > 1 ? '等 ' + A.books.length + ' 本' : '') : (m ? m.zh : '') + '畫冊';
  }
  function packAlbum(A) {
    return { v: 1, id: A.id, mode: A.mode, t: A.t, title: A.title, online: A.online, fps: A.fps, seats: A.seats, fx: A.fx, seen: A.seen,
      books: A.books.map(function (b) { return { owner: b.owner, title: b.title, pages: b.pages.map(function (p) { var q = Object.assign({}, p); if (q.draw) q.draw = C.pack(q.draw); return q; }) }; }) };
  }
  function unpackAlbum(a) {
    var A = JSON.parse(JSON.stringify(a || {}));
    A.books = (A.books || []).map(function (b) { b.pages = (b.pages || []).map(function (p) { if (p.draw) p.draw = C.unpack(p.draw); return p; }); return b; });
    A.fx = A.fx || {}; A.fx.reacts = A.fx.reacts || {}; A.fx.comments = A.fx.comments || {}; A.fx.votes = A.fx.votes || { best: {}, fun: {} };
    A.fx.votes.best = A.fx.votes.best || {}; A.fx.votes.fun = A.fx.votes.fun || {};
    A.seats = A.seats || []; A.fps = A.fps || 8;
    return A;
  }
  function isDraw(p) { return !!(p && p.draw && (p.kind === 'draw' || p.kind === 'copy' || p.kind === 'frame' || p.kind === 'panel')); }
  function verb(p) {
    return { write: '出了題目', draw: '把它畫成', guess: '覺得這是', copy: p.step === 0 ? '照題目畫了' : '憑記憶重畫', frame: '畫了第 ' + (p.step + 1) + ' 幀', story: '接著寫', panel: '畫了第 ' + (p.step + 1) + ' 格' }[p.kind] || '';
  }

  // ───────── 畫成圖片（匯出用） ─────────
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function wrap(x, text, maxW) {
    var out = [], line = '';
    Array.from(String(text || '')).forEach(function (ch) {
      if (ch === '\n') { out.push(line); line = ''; return; }
      if (x.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
    });
    if (line) out.push(line);
    return out.length ? out : [''];
  }
  function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  function dotPaper(x, W, H) {
    x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(43,35,64,.09)';
    for (var yy = 18; yy < H; yy += 26) for (var xx = 18; xx < W; xx += 26) { x.beginPath(); x.arc(xx, yy, 1.3, 0, 7); x.fill(); }
  }
  function faceDot(x, seat, cx, cy, r, col) {
    var h = hue(seat && seat.name);
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = col ? '#FFFFFF' : 'hsl(' + h + ',62%,86%)'; x.fill();
    x.lineWidth = Math.max(2, r * 0.16); x.strokeStyle = col || 'hsl(' + h + ',40%,55%)'; x.stroke();
    x.fillStyle = col ? INK : 'hsl(' + h + ',35%,32%)'; x.font = '600 ' + Math.round(r * 1.05) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(Array.from(String((seat && seat.name) || '?'))[0] || '?', cx, cy + r * 0.04); x.restore();
  }
  /** 一頁的高度（寬 w） */
  function pageH(x, p, w) {
    var head = 44;
    if (isDraw(p)) return head + w * 0.75 + (p.kind === 'panel' && p.text ? 54 : 0) + 12;
    x.font = '600 30px ' + FONT;
    return head + Math.max(110, wrap(x, '「' + (p.text || '') + '」', w - 60).length * 42 + 50) + 12;
  }
  function drawPage(x, A, p, X, Y, w) {
    var s = A.seats[p.seat] || { name: '?' };
    var col = DP.pc ? DP.pc(p.seat) : '';
    if (col) { x.save(); x.fillStyle = col; rr(x, X, Y + 2, 5, 32, 2.5); x.fill(); x.restore(); X += 10; w -= 10; }
    faceDot(x, s, X + 16, Y + 18, 15, col);
    x.fillStyle = INK; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.font = '700 19px ' + FONT; var nm = (s.name || '?') + (s.ai ? '・AI 角色' : ''); x.fillText(nm, X + 40, Y + 19);
    var nw = x.measureText(nm).width; x.font = '400 17px ' + FONT; x.fillStyle = 'rgba(43,35,64,.62)'; x.fillText(verb(p) + (p.auto ? '（時間到）' : ''), X + 48 + nw, Y + 19);
    if (p.step != null) { x.save(); x.font = '800 15px ' + FONT; x.textAlign = 'right'; x.fillStyle = col || 'rgba(43,35,64,.5)'; x.fillText('P.' + (p.step + 1), X + w, Y + 19); x.restore(); }
    var y = Y + 44;
    if (isDraw(p)) {
      var h = w * 0.75, img = C.render(p.draw, w, h);
      x.save(); rr(x, X, y, w, h, 14); x.clip(); x.drawImage(img, X, y, w, h); x.restore();
      x.save(); rr(x, X + 0.5, y + 0.5, w - 1, h - 1, 14); x.strokeStyle = 'rgba(43,35,64,.18)'; x.lineWidth = 1.5; x.stroke(); x.restore();
      y += h;
      if (p.kind === 'panel' && p.text) {
        x.font = '600 22px ' + FONT; x.fillStyle = '#fff'; rr(x, X + 10, y + 8, w - 20, 40, 12); x.fill(); x.strokeStyle = INK; x.lineWidth = 2; x.stroke();
        x.fillStyle = INK; x.textAlign = 'center'; x.fillText(DP.clip(p.text, 40), X + w / 2, y + 29, w - 40); x.textAlign = 'left'; y += 54;
      }
    } else {
      x.font = '600 30px ' + FONT;
      var lines = wrap(x, '「' + (p.text || '') + '」', w - 60), bh = Math.max(110, lines.length * 42 + 50);
      x.fillStyle = '#FFFFFF'; rr(x, X, y, w, bh, 16); x.fill();
      if (col) { x.save(); x.globalAlpha = 0.07; x.fillStyle = col; x.fill(); x.restore(); }
      x.save(); x.globalAlpha = col ? 0.45 : 1; x.strokeStyle = col || 'rgba(43,35,64,.2)'; x.lineWidth = 1.5; x.stroke(); x.restore();
      x.fillStyle = INK; x.textAlign = 'center';
      lines.forEach(function (l, i) { x.fillText(l, X + w / 2, y + bh / 2 - (lines.length - 1) * 21 + i * 42); });
      x.textAlign = 'left';
    }
  }
  /** 整本畫冊的長圖（頁數多時排成兩欄、三欄，控制在手機 Safari 畫得出來的大小） */
  function stripOf(A, b) {
    var book = A.books[b], P = book.pages, m = E.mode(A.mode), comic = m && m.flow === 'panels';
    var cols = comic ? 2 : P.length <= 12 ? 1 : P.length <= 40 ? 2 : 3, cw = cols === 1 ? 640 : cols === 2 ? 480 : 360, gap = 28, M = 40;
    var probe = canvas(10, 10).getContext('2d'), rows = [];
    for (var i = 0; i < P.length; i += cols) { var hs = P.slice(i, i + cols).map(function (p) { return pageH(probe, p, cw); }); rows.push(Math.max.apply(null, hs)); }
    var W = M * 2 + cols * cw + (cols - 1) * gap, headH = 136, footH = 64, H = headH + rows.reduce(function (a, r) { return a + r + gap; }, 0) + footH;
    var c = canvas(W, H), x = c.getContext('2d');
    dotPaper(x, W, H);
    // 紙膠帶＋標題
    x.save(); var g = x.createLinearGradient(W / 2 - 110, 0, W / 2 + 110, 0); g.addColorStop(0, '#FF5D5D'); g.addColorStop(0.5, '#FF8A3D'); g.addColorStop(1, '#FFB020');
    x.fillStyle = g; rr(x, W / 2 - 110, 10, 220, 28, 14); x.fill();
    x.fillStyle = '#FFFFFF'; x.font = '800 14px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DRAW PARTY ・ 傳話畫冊', W / 2, 25); x.restore();
    x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 32px ' + FONT; x.fillText(DP.clip(book.title || (m ? m.zh : '畫冊'), 22), W / 2, 76, W - 60);
    x.font = '400 17px ' + FONT; x.fillStyle = 'rgba(43,35,64,.6)';
    x.fillText((m ? m.zh : '') + ' ・ ' + ((A.seats[book.owner] || {}).name || '') + ' 的畫冊 ・ ' + P.length + ' 頁', W / 2, 108);
    var y = headH;
    rows.forEach(function (rh, r) {
      for (var k = 0; k < cols; k++) { var p = P[r * cols + k]; if (p) drawPage(x, A, p, M + k * (cw + gap), y, cw); }
      y += rh + gap;
    });
    x.textAlign = 'center'; x.font = '500 16px ' + FONT; x.fillStyle = 'rgba(43,35,64,.5)';
    var hasAI = aiIn(A, P);
    x.fillText('傳話遊戲 ・ 餘溫 WARMTH ・ ' + DP.fmtDate(A.t), W / 2, H - footH / 2 - (hasAI ? 10 : 0));
    if (hasAI) { x.font = '600 15px ' + FONT; x.fillStyle = 'rgba(43,35,64,.62)'; x.fillText('含 AI 角色的作品', W / 2, H - footH / 2 + 14); }
    return c;
  }
  /** 這些頁面裡有沒有 AI 角色畫的、寫的 */
  function aiIn(A, pages) { return (pages || []).some(function (p) { return p && A.seats[p.seat] && A.seats[p.seat].ai; }); }
  /** 一頁一張的卡片（GIF、ANGEL.NET 用；大小一樣） */
  function cardOf(A, b, p, W) {
    W = W || 640;
    var book = A.books[b], pg = book.pages[p], H = Math.round(W * 0.75) + 104, c = canvas(W, H), x = c.getContext('2d'), k = W / 640;
    dotPaper(x, W, H);
    x.save(); x.scale(k, k);
    var inner = 600, probe = pageH(x, pg, inner), y0 = Math.max(10, ((H / k - 34) - probe) / 2);
    drawPage(x, A, pg, 20, y0, inner);
    x.fillStyle = 'rgba(43,35,64,.5)'; x.font = '500 14px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(DP.clip(book.title || '', 20) + ' ・ ' + (p + 1) + ' / ' + book.pages.length + (aiIn(A, [pg]) ? ' ・ 含 AI 角色的作品' : ''), 320, H / k - 16);
    x.restore();
    return c;
  }
  function frameCanvases(A, b, W) { W = W || 640; return A.books[b].pages.filter(isDraw).map(function (p) { return C.render(p.draw, W, W * 0.75); }); }

  // ───────── 本機的畫冊控制（聯機時由 dp-online.js 換成同步的版本） ─────────
  function localCtl(A, me) {
    var L = [];
    function emit(ev) { L.slice().forEach(function (f) { try { f(ev); } catch (e) { /* 略過 */ } }); }
    return {
      host: true, me: me,
      react: function (key, emo, seat) {
        seat = seat == null ? me : seat;
        var r = A.fx.reacts[key] || (A.fx.reacts[key] = {}), arr = r[emo] || (r[emo] = []), i = arr.indexOf(seat);
        if (i >= 0) arr.splice(i, 1); else arr.push(seat);
        emit({ type: 'react', key: key, emo: emo, seat: seat, on: i < 0 });
      },
      comment: function (key, text, seat, demo) {
        var t = DP.clip(text, 80); if (!t) return false;
        (A.fx.comments[key] || (A.fx.comments[key] = [])).push({ seat: seat == null ? me : seat, text: t, at: Date.now(), demo: !!demo });
        emit({ type: 'comment', key: key }); return true;
      },
      vote: function (cat, val, seat) {
        seat = seat == null ? me : seat;
        var v = A.fx.votes[cat];
        if (v[seat] === val) delete v[seat]; else v[seat] = val;
        emit({ type: 'vote', cat: cat });
      },
      turn: function (pos) { emit({ type: 'turn', pos: pos }); },
      on: function (f) { L.push(f); return function () { L = L.filter(function (x) { return x !== f; }); }; },
      stop: function () { L = []; }
    };
  }

  // ───────── 畫面 ─────────
  DP.SCREENS.album = function (p) {
    var A = p.work ? unpackAlbum(p.work.album) : p.album;
    if (!A || !A.books || !A.books.length) { DP.toast('這份畫冊是空的'); setTimeout(function () { DP.back(); }, 0); return {}; }
    var m = E.mode(A.mode) || E.mode('classic'), anim = m.flow === 'frames';
    var meSeat = Math.max(0, A.seats.findIndex(function (s) { return s.me; }));
    var live = A._live || [], workId = p.work ? p.work.id : A.id, pin = p.work ? !!p.work.pin : false;
    var ctl = p.drv && p.drv.album ? p.drv.album : localCtl(A, meSeat);
    if (ctl.bind) ctl.bind(A);
    if (ctl.online && ctl.me != null) meSeat = ctl.me;
    var fresh = !!p.fresh && !A.seen, rv = fresh ? { b: 0, p: 0 } : null;
    var ended = {}, tab = 0, auto = fresh, speed = DP.ls('warmth.drawparty.albumSpeed') || 'mid', autoT = 0, livePad = null, liveKey = '', imgs = {}, flip = null, saveT = 0, recorded = false, spoke = 0, openCmt = '';
    var token = DP.BG && DP.BG.token ? DP.BG.token() : { cancel: function () {} };
    var budget = DP.BG && DP.BG.budget ? DP.BG.budget(4) : null;
    if (!SPEED[speed]) speed = 'mid';
    var scr = document.createElement('div'); scr.className = 'dp-scr dp-album'; DP.view().appendChild(scr);

    function shown(b, pg) { return !rv || b < rv.b || (b === rv.b && pg <= rv.p); }
    function bookOpen(b) { return !rv || b <= rv.b; }
    function key(b, pg) { return b + '.' + pg; }
    function imgOf(b, pg) { var k = key(b, pg); if (!imgs[k]) imgs[k] = C.image(A.books[b].pages[pg].draw, { max: 640, type: 'image/webp', quality: 0.86 }); return imgs[k]; }
    function name(i) { return (A.seats[i] || {}).name || (ctl.nameOf && ctl.nameOf(i)) || '?'; }
    function seatOf(i) { return A.seats[i] || { name: name(i) }; }
    function muted(i) { var s = A.seats[i]; return !!(s && s.pid && DP.SET.mute && DP.SET.mute[s.pid]); }

    // 存檔：剛玩完的畫冊馬上存一份，之後有表情、留言、投票再更新
    function save(now) {
      clearTimeout(saveT);
      var run = function () {
        A.title = titleOf(A);
        var thumbPage = null, tb = 0;
        A.books.some(function (bk, b) { var pg = bk.pages.filter(isDraw)[0]; if (pg) { thumbPage = pg; tb = b; return true; } return false; });
        void tb;
        var w = { id: workId, kind: 'album', title: A.title, mode: A.mode, t: A.t, pin: pin, thumb: thumbPage ? C.image(thumbPage.draw, { max: 360, type: 'image/webp', quality: 0.8 }) : '', album: packAlbum(A), books: A.books.length };
        DP.Works.put(w).then(null, function (e) { DP.toast((e && e.message) || '畫冊存不進作品集'); });
      };
      if (now) run(); else saveT = setTimeout(run, 900);
    }
    function record() {
      if (recorded || !p.fresh) return; recorded = true;
      var pages = A.books.reduce(function (a, b) { return a + b.pages.length; }, 0);
      DP.record({ mode: A.mode, people: A.seats.map(function (s) { return { id: s.me ? 'me' : s.pid || s.name, name: s.name, avatar: s.avatar, ai: s.ai, points: 0 }; }), books: A.books.length, pages: pages, text: A.books.length + ' 本畫冊 ・ ' + pages + ' 頁', workId: workId });
    }

    // ── 版面 ──
    scr.innerHTML = '<header class="dp-head"><button type="button" class="dp-ib dp-back" data-a="back" aria-label="返回">' + ic('back') + '</button>' +
      '<div class="dp-ttl"><small>' + esc(m.zh) + ' ・ ' + A.books.length + ' 本畫冊</small><h1>畫冊</h1></div>' +
      '<div class="dp-hbtns"><button type="button" class="dp-ib" data-a="pin" aria-label="收藏">' + ic(pin ? 'starf' : 'star') + '</button><button type="button" class="dp-ib" data-a="share" aria-label="存檔與分享">' + ic('share') + '</button></div></header>' +
      '<nav class="dp-btabs" data-k="tabs" role="tablist"></nav><div class="dp-abody" data-k="body"></div><footer class="dp-afoot" data-k="foot"></footer>';
    var body = $('[data-k=body]', scr);

    function tabsHTML() {
      return A.books.map(function (bk, b) {
        var open = bookOpen(b), o = A.seats[bk.owner] || {};
        var lbl = (o.name || '?') + ' 的畫冊' + (open ? (bk.title ? '：' + bk.title : '') : '（還沒翻到）');
        return '<button type="button" role="tab" class="dp-btab' + (b === tab ? ' on' : '') + (open ? '' : ' locked') + '" data-a="tab" data-b="' + b + '" aria-selected="' + (b === tab) + '" aria-label="' + esc(lbl) + '" title="' + esc(lbl) + '" style="' + DP.pcs(bk.owner) + '"' + (open ? '' : ' disabled') + '>' +
          DP.face(o, 34) + '<span>' + esc(DP.clip(o.name || '?', 6)) + '</span>' + (open ? '' : '<i class="dp-btlock">' + ic('lock') + '</i>') + '</button>';
      }).join('');
    }
    function reactsHTML(k) {
      var r = A.fx.reacts[k] || {};
      return EMOJI.map(function (e) {
        var arr = r[e] || [], mine = arr.indexOf(meSeat) >= 0;
        return '<button type="button" class="dp-rx' + (mine ? ' on' : '') + (arr.length ? ' has' : '') + '" data-a="rx" data-e="' + e + '" aria-label="' + e + (arr.length ? ' ' + arr.length : '') + '" aria-pressed="' + mine + '"><span>' + e + '</span>' + (arr.length ? '<b>' + arr.length + '</b>' : '') + '</button>';
      }).join('');
    }
    function cmtsHTML(k) {
      var cs = (A.fx.comments[k] || []).filter(function (c) { return !muted(c.seat); });
      return cs.map(function (c) { return '<p class="dp-cmt">' + DP.face(seatOf(c.seat), 22, c.seat) + '<b>' + esc(name(c.seat)) + '</b>' + (seatOf(c.seat).ai ? '<em class="dp-tag ai">AI</em>' : '') + '<span>' + esc(c.text) + '</span>' + (c.demo ? '<small class="dp-demo">示範</small>' : '') + '</p>'; }).join('') +
        '<form class="dp-cform" data-k="cform"><input class="dp-in" maxlength="80" placeholder="留言…" data-k="ctext" enterkeyhint="send"><button type="submit" class="dp-ib sm" aria-label="送出留言">' + ic('send') + '</button></form>';
    }
    function pageHTML(b, pg) {
      var P = A.books[b].pages[pg], k = key(b, pg), s = A.seats[P.seat] || {}, nc = (A.fx.comments[k] || []).filter(function (c) { return !muted(c.seat); }).length;
      var bodyH = isDraw(P)
        ? '<div class="dp-pgart" data-k="art"><img alt="' + esc(name(P.seat)) + ' 的畫" src="' + imgOf(b, pg) + '"></div><button type="button" class="dp-ib sm dp-replay" data-a="replay" aria-label="重播筆畫">' + ic('play') + '</button>' + (P.kind === 'panel' && P.text ? '<p class="dp-cap">' + esc(P.text) + '</p>' : '')
        : '<p class="dp-pgtext"><span>' + esc(P.text || '') + '</span></p>';
      // 後面還有幾頁：揭曉時（舞台模式）畫成疊在後面的紙，加一顆「還有 N 頁」
      var left = A.books[b].pages.length - pg - 1;
      return '<li class="dp-pg k-' + P.kind + (left >= 2 ? ' stk2' : left === 1 ? ' stk1' : '') + '" data-k="' + k + '" style="' + DP.pcs(P.seat) + '">' + (left > 0 ? '<span class="dp-pgleft">還有 ' + left + ' 頁</span>' : '') + '<div class="dp-pgh"><span class="dp-pgno">' + (pg + 1) + '</span>' + DP.face(s, 30) + '<b>' + esc(s.name || '?') + '</b>' + (s.ai ? '<em class="dp-tag ai" title="AI 角色畫的、寫的">AI</em>' : '') + '<span>' + esc(verb(P)) + '</span>' + (P.auto ? '<em class="dp-tag">時間到</em>' : '') + '</div>' +
        '<div class="dp-pgbody">' + bodyH + '</div>' +
        '<div class="dp-pgfx"><div class="dp-rxs" data-k="rxs">' + reactsHTML(k) + '</div><button type="button" class="dp-cbtn" data-a="cmt">' + ic('chat') + '<b>' + (nc || '') + '</b></button></div>' +
        '<div class="dp-cmts" data-k="cmts"' + (openCmt === k ? '' : ' hidden') + '>' + (openCmt === k ? cmtsHTML(k) : '') + '</div></li>';
    }
    function flipHTML(b) {
      var n = A.books[b].pages.filter(isDraw).length;
      return '<div class="dp-flip" data-k="flip"><div class="dp-flipcv"><canvas data-k="fcv" width="640" height="480"></canvas><span class="dp-fno" data-k="fno"></span></div>' +
        '<div class="dp-flipbar"><button type="button" class="dp-ib" data-a="fplay" aria-label="播放">' + ic('pause') + '</button>' +
        '<label class="dp-fps"><span>FPS</span><input type="range" min="2" max="24" value="' + A.fps + '" data-a="ffps"><b data-k="fpsv">' + A.fps + '</b></label>' +
        '<button type="button" class="dp-ib on" data-a="floop" aria-label="循環" aria-pressed="true">' + ic('loop') + '</button>' +
        '<button type="button" class="dp-ib" data-a="frev" aria-label="倒著播" aria-pressed="false">' + ic('rev') + '</button>' +
        '<button type="button" class="dp-ib" data-a="fonion" aria-label="洋蔥皮" aria-pressed="false">' + ic('layers') + '</button>' +
        '<button type="button" class="dp-btn sm" data-a="fgif">' + ic('film') + 'GIF</button></div>' +
        '<div class="dp-fliptl" data-k="ftl">' + A.books[b].pages.filter(isDraw).map(function (pg, i) { return '<button type="button" data-a="fseek" data-i="' + i + '" aria-label="第 ' + (i + 1) + ' 幀"><img alt="" src="' + imgOf(b, A.books[b].pages.indexOf(pg)) + '"></button>'; }).join('') + '</div>' +
        '<p class="dp-note">' + n + ' 幀 ・ 每一幀是不同的人接著畫的</p></div>';
    }
    function bookHTML(b) {
      var bk = A.books[b], o = A.seats[bk.owner] || {}, all = !rv || b < rv.b || (b === rv.b && !!ended[b]);
      var secret = (m.flow === 'copy' || m.flow === 'frames' || m.flow === 'panels') && bk.title ? '<p class="dp-secret">' + (all ? '一開始的題目：「' + esc(bk.title) + '」' : '題目先保密，翻到最後再公布') + '</p>' : '';
      var list = bk.pages.map(function (_, pg) { return shown(b, pg) ? pageHTML(b, pg) : ''; }).join('');
      var cmp = all ? endHTML(b) : '', top = cmp.indexOf('dp-compare') >= 0;
      return '<section class="dp-book" data-b="' + b + '"><div class="dp-bookh" style="' + DP.pcs(bk.owner) + '">' + DP.face(o, 44) + '<div><small>' + esc(o.name || '') + ' 的畫冊 ・ 第 ' + (b + 1) + ' / ' + A.books.length + ' 本</small><h2>' + esc(all || m.flow === 'alt' || m.flow === 'story' ? (bk.title || '（沒有題目）') : '？？？') + '</h2>' +
        '<div class="dp-trail" data-k="trail">' + trailHTML(b) + '</div></div><span class="dp-pgn"><b>' + bk.pages.length + '</b>頁</span></div>' + secret +
        (top ? cmp : '') + (anim && all ? flipHTML(b) : '') + '<ol class="dp-pages' + (m.flow === 'panels' ? ' comic' : '') + '" data-k="pages">' + list + '</ol>' +
        (top ? '<div class="dp-bookend sm">' + DP.art('book', 'sm') + '<span>這本畫冊翻完了</span></div>' : cmp) + '</section>' + (!rv && b === tab ? votesHTML() : '');
    }
    /** 進度：每一頁一顆點，用那一頁作者的代表色；翻過的實心、正在看的放大 */
    function trailHTML(b) {
      var bk = A.books[b], cur = rv && rv.b === b && !ended[b] ? rv.p : -1;
      return bk.pages.map(function (P, i) { return '<i class="' + (shown(b, i) ? 'on' : '') + (i === cur ? ' cur' : '') + '" style="' + DP.pcs(P.seat) + '"></i>'; }).join('') +
        (cur >= 0 ? '<small>第 ' + (cur + 1) + ' / ' + bk.pages.length + ' 頁</small>' : '');
    }
    function syncTrail() { var t = $('[data-k=trail]', body), bb = $('.dp-book', body); if (t && bb) t.innerHTML = trailHTML(Number(bb.dataset.b)); }
    /** 這一本翻完：「原本是…／最後變成…」的大對照 */
    function endHTML(b) {
      var bk = A.books[b], first = bk.pages[0], last = bk.pages[bk.pages.length - 1];
      if (!first || !last || first === last || m.flow !== 'alt') return '<div class="dp-bookend">' + DP.art('book', 'sm') + '<span>這本畫冊翻完了</span></div>';
      var li = bk.pages.length - 1;
      function side(P, i, cls, label) {
        var s = seatOf(P.seat);
        return '<div class="dp-cmp ' + cls + '" style="' + DP.pcs(P.seat) + '"><small>' + label + '</small>' +
          (isDraw(P) ? '<div class="dp-cmpart"><img alt="' + esc(name(P.seat)) + ' 的畫" src="' + imgOf(b, i) + '"></div>' : '<b>' + esc(P.text || bk.title || '…') + '</b>') +
          '<span class="dp-cmpby">' + DP.face(s, 22, P.seat) + esc(name(P.seat)) + (s.ai ? '<em class="dp-tag ai">AI</em>' : '') + '</span></div>';
      }
      return '<div class="dp-bookend dp-compare" role="group" aria-label="從頭到尾的對照">' + side(first, 0, 'a', '原本是…') +
        '<div class="dp-cmpmid" aria-hidden="true"><svg viewBox="0 0 24 24" class="dp-i"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><small>傳了 ' + li + ' 手</small></div>' +
        side(last, li, 'b', '最後變成…') + '</div>';
    }
    // ── 投票 ──
    function tally(cat) { var t = {}; Object.keys(A.fx.votes[cat] || {}).forEach(function (s) { var v = String(A.fx.votes[cat][s]); (t[v] || (t[v] = [])).push(Number(s)); }); return t; }
    function votesHTML() {
      var draws = [], tb = tally('best'), tf = tally('fun');
      A.books.forEach(function (bk, b) { bk.pages.forEach(function (pg, i) { if (isDraw(pg) && !C.isEmpty(pg.draw)) draws.push({ k: key(b, i), pg: pg, b: b, i: i }); }); });
      var maxB = Math.max.apply(null, [0].concat(Object.keys(tb).map(function (k) { return tb[k].length; }))), maxF = Math.max.apply(null, [0].concat(Object.keys(tf).map(function (k) { return tf[k].length; })));
      // 最多票的只有一個才叫「大家最喜歡」；好幾個一樣多就標「並列」
      var tieB = Object.keys(tb).filter(function (k) { return tb[k].length === maxB; }).length > 1, tieF = Object.keys(tf).filter(function (k) { return tf[k].length === maxF; }).length > 1;
      function voters(arr) { return (arr || []).slice(0, 6).map(function (s) { return DP.face(seatOf(s), 18, s); }).join(''); }
      var mineB = A.fx.votes.best[meSeat], mineF = A.fx.votes.fun[meSeat];
      return '<section class="dp-votes" data-k="votes"><div class="dp-card-h"><b>投票</b><small>可以不投，也可以改票；不排名次，只看大家喜歡哪一個' + (A.seats.some(function (q) { return q.ai; }) ? '。AI 角色也會投票' : '') + '</small></div>' +
        (draws.length ? '<h4>最佳畫作</h4><div class="dp-vgrid">' + draws.slice(0, 48).map(function (d) {
          var arr = tb[d.k] || [], top = arr.length && arr.length === maxB, pv = A.books[d.b].pages[d.i - 1], badge = top ? (tieB ? '<em class="tie">並列</em>' : '<em>大家最喜歡</em>') : '';
          var aim = pv && !isDraw(pv) && pv.text ? pv.text : (m.flow !== 'alt' && m.flow !== 'story' ? A.books[d.b].title || '' : '');
          return '<button type="button" class="dp-vcard' + (String(mineB) === d.k ? ' on' : '') + (top ? ' top' : '') + '" data-a="vote" data-c="best" data-v="' + d.k + '"><img alt="" src="' + imgOf(d.b, d.i) + '"><span><b>' + esc(name(d.pg.seat)) + '</b>' + (seatOf(d.pg.seat).ai ? ' <small class="dp-tag ai">AI</small>' : '') + (aim ? ' 畫「' + esc(DP.clip(aim, 14)) + '」' : '') + '</span>' + (arr.length ? '<i class="dp-vn">' + voters(arr) + '<b>' + arr.length + '</b></i>' : '') + badge + '</button>';
        }).join('') + '</div>' : '') +
        (A.books.length > 1 ? '<h4>' + (m.flow === 'alt' ? '最好笑的傳話' : '最喜歡的一本') + '</h4><div class="dp-vlist">' + A.books.map(function (bk, b) {
          var arr = tf[String(b)] || [], top = arr.length && arr.length === maxF, last = bk.pages[bk.pages.length - 1], badge = top ? (tieF ? '<em class="tie">並列</em>' : '<em>大家最喜歡</em>') : '', withAI = aiIn(A, bk.pages);
          return '<button type="button" class="dp-vrow' + (String(mineF) === String(b) ? ' on' : '') + (top ? ' top' : '') + '" data-a="vote" data-c="fun" data-v="' + b + '">' + DP.face(A.seats[bk.owner], 30) +
            '<span><b>' + esc(DP.clip(bk.title || name(bk.owner) + ' 的畫冊', 16)) + (withAI ? ' <small class="dp-tag ai">有 AI</small>' : '') + '</b><small>' + (last && last.text != null && m.flow === 'alt' ? '→ ' + esc(DP.clip(last.text, 16)) : bk.pages.length + ' 頁') + '</small></span>' +
            (arr.length ? '<i class="dp-vn">' + voters(arr) + '<b>' + arr.length + '</b></i>' : '') + badge + '</button>';
        }).join('') + '</div>' : '') + '</section>';
    }
    function aiVotes() {
      if (!live.length || A.fx._aiVoted || !ctl.host) return;
      A.fx._aiVoted = true;
      var draws = [], chains = [];
      A.books.forEach(function (bk, b) {
        bk.pages.forEach(function (pg, i) { if (isDraw(pg) && !C.isEmpty(pg.draw)) draws.push({ kind: 'draw', draw: pg.draw, seat: pg.seat, k: key(b, i) }); });
        var f = bk.pages[0], l = bk.pages[bk.pages.length - 1];
        chains.push({ kind: 'chain', first: (f && f.text) || bk.title || '', last: (l && l.text) || '', seat: bk.owner, b: b });
      });
      live.forEach(function (s, i) {
        if (!s.ai) return;
        if (draws.length > 1 && A.fx.votes.best[i] == null) { var k = AI.vote(s, draws, { mySeat: i, salt: A.id + 'b' }); if (k >= 0) { if (ctl.online) ctl.vote('best', draws[k].k, i); else A.fx.votes.best[i] = draws[k].k; } }
        if (chains.length > 1 && A.fx.votes.fun[i] == null) { var k2 = AI.vote(s, chains, { mySeat: i, salt: A.id + 'f' }); if (k2 >= 0) { if (ctl.online) ctl.vote('fun', chains[k2].b, i); else A.fx.votes.fun[i] = chains[k2].b; } }
      });
    }

    function footHTML() {
      if (!rv && ctl.online) return '<div class="dp-row center"><button type="button" class="dp-btn" data-a="again">' + ic('refresh') + '從頭再播一次</button>' +
        (ctl.host ? '<button type="button" class="dp-btn pri" data-a="oagain">' + ic('users') + '再來一局</button>' : '<button type="button" class="dp-btn pri" data-a="oroom">' + ic('users') + '回房間</button>') + '</div>' +
        (ctl.host ? '<p class="dp-note dp-center">按「再來一局」大家會一起回到房間；畫冊已經存在每個人的作品集。</p>' : '<p class="dp-note dp-center">房主按「再來一局」之後，大家會一起回到房間。畫冊已經存在你的作品集。</p>');
      if (!rv) return '<div class="dp-row center"><button type="button" class="dp-btn" data-a="again">' + ic('refresh') + '從頭再播一次</button><button type="button" class="dp-btn ghost" data-a="lobby">回大廳</button></div>';
      var bk = A.books[rv.b], lastPage = rv.p >= bk.pages.length - 1, lastBook = rv.b >= A.books.length - 1;
      var nextLabel = !lastPage ? '下一頁' : !ended[rv.b] ? (anim ? '播成動畫' : m.flow === 'alt' ? '看結果' : '翻完這本') : !lastBook ? '下一本' : '看完了，去投票';
      return '<div class="dp-revmeta"><span class="dp-revpos"><b>' + (rv.b + 1) + '</b> / ' + A.books.length + ' 本 ・ <b>' + (rv.p + 1) + '</b> / ' + bk.pages.length + ' 頁</span>' +
        (ctl.host ? '<button type="button" class="dp-link" data-a="skip">全部打開</button>' : '<span class="dp-note">房主在翻頁</span>') + '</div>' +
        (ctl.host ? '<div class="dp-revbar"><button type="button" class="dp-ib dp-autob' + (auto ? ' on' : '') + '" data-a="auto" aria-pressed="' + auto + '" aria-label="' + (auto ? '暫停自動播放' : '自動播放') + '">' + ic(auto ? 'pause' : 'play') + '</button>' +
        '<div class="dp-seg sm" data-a="speed" role="group" aria-label="翻頁速度">' + [['slow', '慢'], ['mid', '中'], ['fast', '快']].map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (speed === x[0] ? ' class="on"' : '') + ' aria-pressed="' + (speed === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<button type="button" class="dp-btn pri dp-nextb" data-a="next">' + esc(nextLabel) + ic('next') + '</button></div>' : '');
    }

    function paint() {
      stopFlip(); dropLive();
      var tabs = $('[data-k=tabs]', scr);
      tabs.innerHTML = tabsHTML(); DP.hscroll(tabs);
      var on = $('.dp-btab.on', tabs); if (on) setTimeout(function () { DP.intoView(on); }, 30);
      body.innerHTML = bookHTML(tab);
      body.classList.toggle('has-votes', !!$('[data-k=votes]', body));
      $('[data-k=foot]', scr).innerHTML = footHTML(); syncLive();
      DP.hydrate(scr);
      if (anim && $('[data-k=flip]', body)) startFlip(tab);
    }
    function paintFoot() { $('[data-k=foot]', scr).innerHTML = footHTML(); syncLive(); }
    /** 正在揭曉、這一本還沒翻完：舞台模式（一次一頁、放大）；翻完或全部打開就攤開整本 */
    function syncLive() { var on = !!(rv && tab === rv.b && !ended[rv.b]); scr.classList.toggle('is-live', on); scr.classList.toggle('is-show', !!rv); syncTrail(); }
    /** 別人按的表情、留言、投票到了：只換那幾塊，打到一半的留言不會不見 */
    function refreshFx() {
      $$('.dp-pg[data-k]', body).forEach(function (li) {
        var k = li.dataset.k, rx = $('[data-k=rxs]', li); if (rx) rx.innerHTML = reactsHTML(k);
        var cb = $('.dp-cbtn b', li); if (cb) { var n = (A.fx.comments[k] || []).filter(function (c) { return !muted(c.seat); }).length; cb.textContent = n || ''; }
        if (openCmt === k) {
          var box = $('[data-k=cmts]', li), inp = box && $('[data-k=ctext]', box), typed = inp ? inp.value : '', focused = inp && document.activeElement === inp;
          if (box) { box.innerHTML = cmtsHTML(k); DP.hydrate(box); var ni = $('[data-k=ctext]', box); if (ni) { ni.value = typed; if (focused) try { ni.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } } }
        }
      });
      var vs = $('[data-k=votes]', body); if (vs) { var tmp = document.createElement('div'); tmp.innerHTML = votesHTML(); vs.replaceWith(tmp.firstChild); DP.hydrate(body); }
      save();
    }

    // ── 揭曉 ──
    function dropLive() {
      if (!livePad) return;
      try { livePad.destroy(); } catch (e) { /* 略過 */ }
      livePad = null;
      var li = liveKey && $('.dp-pg[data-k="' + liveKey + '"] [data-k=art]', body);
      if (li) { var parts = liveKey.split('.'); li.innerHTML = '<img alt="" src="' + imgOf(+parts[0], +parts[1]) + '">'; }
      liveKey = '';
    }
    function replay(b, pg, then) {
      var li = $('.dp-pg[data-k="' + key(b, pg) + '"] [data-k=art]', body); if (!li) { if (then) then(); return; }
      dropLive();
      li.innerHTML = '';
      livePad = C.mount(li, { readonly: true, ui: false, paper: A.books[b].pages[pg].draw.bg });
      liveKey = key(b, pg);
      var pad = livePad;
      pad.play(A.books[b].pages[pg].draw, { speed: SPEED[speed].k, onSound: function () { DP.sfx('draw', { v: 0.45, gain: 0.45 }); }, onDone: function () { if (pad === livePad && then) then(); } });
    }
    function revealCurrent() {
      var b = rv.b, pg = rv.p, list = $('[data-k=pages]', body); if (!list || tab !== b) return;
      var tmp = document.createElement('div'); tmp.innerHTML = pageHTML(b, pg);
      var li = tmp.firstChild; li.classList.add('in'); $$('.dp-pg.in', list).forEach(function (x) { x.classList.remove('in'); }); list.appendChild(li); DP.hydrate(li); syncTrail();
      // 正在前面某一頁打留言：不把畫面拉走（新的一頁就在下面，進度點也會亮）
      if (!typing()) { try { li.scrollIntoView({ behavior: DP.reduce ? 'auto' : 'smooth', block: 'center' }); } catch (e) { li.scrollIntoView(); } }
      playPage(b, pg);
    }
    /** 剛翻開的這一頁：音效、角色的表情、畫的頁面重播筆畫；播完（或文字頁停一下）再決定下一步 */
    function playPage(b, pg) {
      DP.sfx('page'); aiReact(b, pg);
      var P = A.books[b].pages[pg];
      if (isDraw(P) && !C.isEmpty(P.draw)) replay(b, pg, function () { played(b, pg); }); else played(b, pg);
    }
    function played(b, pg) {
      if (!rv || rv.b !== b || rv.p !== pg) return;
      var P = A.books[b].pages[pg], last = pg >= A.books[b].pages.length - 1;
      if (last && !ended[b]) { if (auto) { clearTimeout(autoT); autoT = setTimeout(function () { endBook(b); schedule(anim ? 5200 : 3600); }, isDraw(P) ? 900 : SPEED[speed].hold); } }
      else schedule(isDraw(P) ? 900 : SPEED[speed].hold);
    }
    function schedule(ms) { clearTimeout(autoT); if (!auto || !rv || !ctl.host) return; autoT = setTimeout(next, ms / (speed === 'fast' ? 1.4 : 1)); }
    /** 這一本翻完：公布題目、從頭到尾的對照（動畫接龍放播放器），角色說一句 */
    function endBook(b) {
      if (!rv || ended[b]) return;
      ended[b] = true; dropLive();
      if (ctl.host && !replaying) ctl.turn({ b: b, p: A.books[b].pages.length });
      bookEnd(b);
      if (tab === b) {
        refreshBook(b);
        var endEl = $('.dp-bookend', body) || $('[data-k=flip]', body);
        // 正在打留言就停在那個留言框（整本攤開後位置會變），不然捲到「這本翻完了」
        if (endEl) setTimeout(function () { var ci = typing() && $('.dp-pg[data-k="' + openCmt + '"] [data-k=cmts]', body); try { (ci || (anim ? $('[data-k=flip]', body) || endEl : endEl)).scrollIntoView({ behavior: DP.reduce || ci ? 'auto' : 'smooth', block: 'center' }); } catch (e) { /* 略過 */ } }, 60);
      }
      DP.sfx('reveal');
      paintFoot();
    }
    function next() {
      clearTimeout(autoT); if (!rv) return;
      var bk = A.books[rv.b];
      if (rv.p < bk.pages.length - 1) {
        rv.p++; if (!replaying) ctl.turn({ b: rv.b, p: rv.p });
        if (tab !== rv.b) { tab = rv.b; paint(); revealCurrentAfterPaint(); } else { dropLive(); revealCurrent(); }
        paintFoot(); return;
      }
      if (!ended[rv.b]) { if (tab !== rv.b) { tab = rv.b; paint(); } endBook(rv.b); schedule(anim ? 5200 : 3600); return; }
      if (rv.b < A.books.length - 1) { rv.b++; rv.p = 0; if (!replaying) ctl.turn({ b: rv.b, p: rv.p }); tab = rv.b; paint(); body.scrollTop = 0; revealCurrentAfterPaint(); return; }
      finish();
    }
    var replaying = false;
    function revealCurrentAfterPaint() {
      // paint() 已經把 rv.p 這一頁畫進去了：把它當成「剛翻開」來播
      var li = $('.dp-pg[data-k="' + key(rv.b, rv.p) + '"]', body); if (li) li.classList.add('in');
      playPage(rv.b, rv.p);
    }
    /** 留言框裡有沒有打到一半的字、或游標正在裡面 */
    function typing() { var i = openCmt && $('.dp-pg[data-k="' + openCmt + '"] [data-k=ctext]', body); return !!(i && (i.value || document.activeElement === i)); }
    function refreshBook(b) {
      if (tab !== b) return;
      var keep = body.scrollTop, pgs = $('[data-k=pages]', body), keepP = pgs ? pgs.scrollTop : 0;
      var ci = openCmt && $('.dp-pg[data-k="' + openCmt + '"] [data-k=ctext]', body), typed = ci ? ci.value : '', focused = !!(ci && document.activeElement === ci);
      stopFlip();
      body.innerHTML = bookHTML(b); DP.hydrate(body); body.scrollTop = keep;
      pgs = $('[data-k=pages]', body); if (pgs) pgs.scrollTop = keepP;
      // 翻完這本整本重畫：打到一半的留言、游標都留著
      var ni = openCmt && $('.dp-pg[data-k="' + openCmt + '"] [data-k=ctext]', body);
      if (ni) { ni.value = typed; if (focused) try { ni.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
      if (anim && $('[data-k=flip]', body)) startFlip(b);
    }
    function finish() {
      clearTimeout(autoT); dropLive();
      if (rv && !ended[rv.b]) bookEnd(rv.b);
      if (ctl.host && !replaying) ctl.turn(null);
      rv = null; A.seen = true; auto = false; replaying = false;
      aiVotes(); save(); DP.sfx('win');
      paint();
      var v = $('[data-k=votes]', body); if (v) setTimeout(function () { try { v.scrollIntoView({ behavior: DP.reduce ? 'auto' : 'smooth', block: 'start' }); } catch (e) { /* 略過 */ } }, 250);
    }
    function bookEnd(b) {
      // 角色看完一本畫冊說一句（示範模式是固定台詞，會標「示範」）；聯機時由房主的裝置替角色說
      if (!live.length || !DP.SET.lines || !ctl.host || replaying) return;
      var ai = live.map(function (s, i) { return s.ai && !muted(i) ? i : -1; }).filter(function (i) { return i >= 0; });
      if (!ai.length) return;
      var who = ai[Math.floor(Math.random() * ai.length)], lastIdx = A.books[b].pages.length - 1, k = key(b, lastIdx);
      var useLLM = spoke < 2 && DP.aiState() === 'ai'; if (useLLM) spoke++;
      var bk = A.books[b], first = bk.pages[0], last = bk.pages[lastIdx];
      AI.say(live[who], 'reveal', { llm: useLLM, token: token, budget: budget, situation: first && last && first.text && last.text ? '這本畫冊一開始是「' + first.text + '」，最後變成「' + last.text + '」' : '' }).then(function (r) {
        if (!r || !r.text) return;
        ctl.comment(k, r.text, who, r.demo);
        var li = $('.dp-pg[data-k="' + k + '"]', body); if (li) { var cb = $('.dp-cbtn b', li); if (cb) cb.textContent = (A.fx.comments[k] || []).length; bubble(li, A.seats[who], r.text); }
        save();
      });
    }
    function bubble(li, seat, text) {
      var d = document.createElement('div'); d.className = 'dp-abub'; d.style.setProperty('--pc', DP.pc(live.indexOf(seat) >= 0 ? live.indexOf(seat) : A.seats.indexOf(seat))); d.innerHTML = DP.face(seat, 22) + '<b>' + esc((seat && seat.name) || '') + '</b>' + (seat && seat.ai ? '<em class="dp-tag ai">AI</em>' : '') + '<span>' + esc(text) + '</span>';
      li.appendChild(d); DP.hydrate(d); setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 3800);
    }
    function aiReact(b, pg) {
      if (!live.length || !ctl.host || replaying) return;
      var P = A.books[b].pages[pg], prevText = null;
      for (var i = pg - 1; i >= 0; i--) { var q = A.books[b].pages[i]; if (q.text != null && !isDraw(q)) { prevText = q.text; break; } }
      live.forEach(function (s, si) {
        if (!s.ai || si === P.seat) return;
        var r = AI.react(s, { kind: P.kind, text: isDraw(P) ? null : P.text, draw: isDraw(P) ? P.draw : null }, { prevText: isDraw(P) ? null : prevText, salt: A.id + key(b, pg) });
        if (!r || !r.emoji) return;
        setTimeout(function () {
          var k = key(b, pg), arr = (A.fx.reacts[k] || {})[r.emoji] || [];
          if (arr.indexOf(si) >= 0) return;
          ctl.react(k, r.emoji, si);
          var li = $('.dp-pg[data-k="' + k + '"]', body); if (!li) return;
          $('[data-k=rxs]', li).innerHTML = reactsHTML(k);
          floatEmoji(li, r.emoji);
        }, 600 + Math.random() * 2400);
      });
    }
    function floatEmoji(li, e) {
      if (DP.reduce) return;
      var f = document.createElement('span'); f.className = 'dp-float'; f.textContent = e; f.style.left = (20 + Math.random() * 60) + '%';
      li.appendChild(f); setTimeout(function () { f.remove(); }, 1600);
    }

    // ── 動畫播放器 ──
    function startFlip(b) {
      stopFlip();
      var box = $('[data-k=flip]', body); if (!box) return;
      var cvs = $('[data-k=fcv]', box), x = cvs.getContext('2d');
      flip = { b: b, i: 0, playing: true, loop: true, rev: false, onion: false, frames: frameCanvases(A, b, 640), ghost: null, t: 0, box: box };
      if (!flip.frames.length) return;
      function show(i) {
        flip.i = i; x.clearRect(0, 0, 640, 480); x.drawImage(flip.frames[i], 0, 0);
        if (flip.onion) {
          var pi = flip.rev ? i + 1 : i - 1;
          if (pi >= 0 && pi < flip.frames.length) {
            flip.ghost = flip.ghost || {};
            var gk = pi, g = flip.ghost[gk] || (flip.ghost[gk] = C.render(A.books[b].pages.filter(isDraw)[pi].draw, 640, 480, { paper: false }));
            x.save(); x.globalAlpha = 0.3; x.drawImage(g, 0, 0); x.restore();
          }
        }
        var no = $('[data-k=fno]', box); if (no) no.textContent = (i + 1) + ' / ' + flip.frames.length;
        $$('[data-k=ftl] button', box).forEach(function (bt, k) { bt.classList.toggle('on', k === i); });
      }
      function tick() {
        if (!flip || !flip.playing) return;
        var n = flip.frames.length, i = flip.i + (flip.rev ? -1 : 1);
        if (i >= n || i < 0) {
          if (!flip.loop) { flip.playing = false; syncBar(); return; }
          i = flip.rev ? n - 1 : 0;
        }
        show(i);
        flip.t = setTimeout(tick, 1000 / A.fps);
      }
      flip.show = show; flip.tick = tick;
      show(0); flip.t = setTimeout(tick, 1000 / A.fps); syncBar();
    }
    function syncBar() {
      if (!flip) return; var box = flip.box;
      var pl = $('[data-a=fplay]', box); if (pl) { pl.innerHTML = ic(flip.playing ? 'pause' : 'play'); pl.setAttribute('aria-label', flip.playing ? '暫停' : '播放'); }
      [['floop', flip.loop], ['frev', flip.rev], ['fonion', flip.onion]].forEach(function (x) { var bt = $('[data-a=' + x[0] + ']', box); if (bt) { bt.classList.toggle('on', x[1]); bt.setAttribute('aria-pressed', String(x[1])); } });
    }
    function stopFlip() { if (flip) { clearTimeout(flip.t); flip = null; } }
    function gifOfFlip() {
      if (!flip) return;
      var b = flip.b, fr = frameCanvases(A, b, 480), order = flip.rev ? fr.slice().reverse() : fr;
      makeGif(order, { delay: Math.round(1000 / A.fps), loop: flip.loop ? 0 : -1 }, 'anim');
    }
    function makeGif(frames, o, label) {
      if (!window.DPGif) { DP.toast('GIF 工具沒有載入'); return; }
      if (!frames.length) { DP.toast('沒有畫面可以做 GIF'); return; }
      DP.toast('正在做 GIF…', { ms: 60000 });
      window.DPGif.encode(frames, Object.assign({ onProgress: function (f) { DP.toast('正在做 GIF… ' + Math.round(f * 100) + '%', { ms: 60000 }); } }, o)).then(function (blob) {
        DP.toast('GIF 做好了', { ms: 1500 });
        DP.saveFile(blob, 'drawparty-' + label + '-' + DP.fileStamp() + '.gif');
      }, function (e) { DP.toast((e && e.message) || 'GIF 做不出來'); });
    }

    // ── 匯出 ──
    function shareSheet() {
      var b = tab, bk = A.books[b], nDraw = bk.pages.filter(isDraw).length;
      var s = DP.sheet('<p class="dp-p">「' + esc(DP.clip(bk.title || name(bk.owner) + ' 的畫冊', 20)) + '」' + bk.pages.length + ' 頁</p><div class="dp-acts">' +
        '<button type="button" class="dp-act" data-k="png">' + ic('image') + '<b>存成長圖</b><small>整本排成一張 PNG</small></button>' +
        '<button type="button" class="dp-act" data-k="gif">' + ic('film') + '<b>存成 GIF</b><small>' + (anim ? '照現在的 FPS 播成動畫' : '一頁一格，自動翻頁') + '</small></button>' +
        '<button type="button" class="dp-act" data-k="moments">' + ic('share') + '<b>發到 ANGEL.NET</b><small>' + (bk.pages.length > 9 ? '長圖一張' : '每頁一張，共 ' + bk.pages.length + ' 張') + '</small></button>' +
        (nDraw ? '<button type="button" class="dp-act" data-k="pngs">' + ic('down') + '<b>存下每一張畫</b><small>' + nDraw + ' 張 PNG</small></button>' : '') +
        '<button type="button" class="dp-act" data-k="all">' + ic('book') + '<b>全部畫冊存成長圖</b><small>' + A.books.length + ' 本，每本一張</small></button></div>', { title: '存檔與分享' });
      s.el.onclick = function (ev) {
        var k = ev.target.closest('[data-k]'); if (!k) return; var a = k.dataset.k; s.close();
        if (a === 'png') { DP.toast('正在排版…', { ms: 4000 }); setTimeout(function () { DP.canvasBlob(stripOf(A, b)).then(function (bl) { if (bl) DP.saveFile(bl, 'drawparty-book-' + DP.fileStamp() + '.png'); else DP.toast('圖片做不出來（畫冊太長）'); }); }, 30); }
        else if (a === 'gif') {
          if (anim) { var fr = frameCanvases(A, b, 480); makeGif(flip && flip.rev ? fr.reverse() : fr, { delay: Math.round(1000 / A.fps), loop: !flip || flip.loop ? 0 : -1 }, 'anim'); }
          else { var cards = bk.pages.map(function (_, i) { return cardOf(A, b, i, 560); }); makeGif(cards, { delays: bk.pages.map(function (pg) { return isDraw(pg) ? 2200 : 1800; }), loop: 0 }, 'book'); }
        }
        else if (a === 'moments') {
          setTimeout(function () { DP.toMoments(bk.pages.length > 9 ? [stripOf(A, b)] : bk.pages.map(function (_, i) { return cardOf(A, b, i, 900); })); }, 30);
        }
        else if (a === 'pngs') {
          var list = bk.pages.map(function (pg, i) { return { pg: pg, i: i }; }).filter(function (x) { return isDraw(x.pg); }), i = 0;
          (function one() { if (i >= list.length) return; var x = list[i++]; DP.canvasBlob(C.render(x.pg.draw, 1600, 1200)).then(function (bl) { if (bl) DP.saveFile(bl, 'drawparty-' + DP.fileStamp() + '-p' + (x.i + 1) + '.png'); setTimeout(one, 350); }); })();
        }
        else if (a === 'all') {
          var j = 0; DP.toast('正在排版 ' + A.books.length + ' 本…', { ms: 5000 });
          (function one() { if (j >= A.books.length) return; var bb = j++; DP.canvasBlob(stripOf(A, bb)).then(function (bl) { if (bl) DP.saveFile(bl, 'drawparty-book' + (bb + 1) + '-' + DP.fileStamp() + '.png'); setTimeout(one, 400); }); })();
        }
      };
    }

    // ── 事件 ──
    scr.addEventListener('submit', function (e) {
      var f = e.target.closest('[data-k=cform]'); if (!f) return;
      e.preventDefault();
      var li = f.closest('.dp-pg'), k = li && li.dataset.k, inp = $('[data-k=ctext]', f); if (!k || !inp.value.trim()) return;
      if (ctl.comment(k, inp.value)) { DP.sfx('submit'); $('[data-k=cmts]', li).innerHTML = cmtsHTML(k); DP.hydrate(li); var cb = $('.dp-cbtn b', li); if (cb) cb.textContent = (A.fx.comments[k] || []).length; var ni = $('[data-k=ctext]', li); if (ni) ni.focus(); save(); }
    });
    scr.addEventListener('input', function (e) {
      if (e.target.dataset.a === 'ffps') { A.fps = DP.clamp(Number(e.target.value) || 8, 2, 24); var v = $('[data-k=fpsv]', scr); if (v) v.textContent = A.fps; save(); }
    });
    scr.onclick = function (e) {
      var b = e.target.closest('[data-a],[data-v]'); if (!b) return;
      if (b.dataset.v && b.parentNode.dataset.a === 'speed') { speed = b.dataset.v; DP.ls('warmth.drawparty.albumSpeed', speed); DP.sfx('tap'); paintFoot(); return; }
      var a = b.dataset.a, li = b.closest('.dp-pg'), k = li && li.dataset.k;
      if (a === 'back') { DP.back(); return; }
      if (a === 'tab') { var nb = Number(b.dataset.b); if (!bookOpen(nb) || nb === tab) return; DP.sfx('page'); if (rv && auto) { auto = false; clearTimeout(autoT); DP.toast('自動播放先暫停了，按「下一頁」回到正在翻的畫冊'); } tab = nb; paint(); body.scrollTop = 0; return; }
      if (a === 'rx' && k) { ctl.react(k, b.dataset.e); DP.sfx('react'); DP.buzz(6); $('[data-k=rxs]', li).innerHTML = reactsHTML(k); if ((A.fx.reacts[k][b.dataset.e] || []).indexOf(meSeat) >= 0) floatEmoji(li, b.dataset.e); save(); return; }
      if (a === 'cmt' && k) { var box = $('[data-k=cmts]', li), open = box.hidden; $$('[data-k=cmts]', body).forEach(function (x) { x.hidden = true; x.innerHTML = ''; }); openCmt = open ? k : ''; if (open) { box.hidden = false; box.innerHTML = cmtsHTML(k); DP.hydrate(box); var ci = $('[data-k=ctext]', box); if (ci) ci.focus(); } return; }
      if (a === 'replay' && k) { var parts = k.split('.'); DP.sfx('tap'); replay(+parts[0], +parts[1]); return; }
      if (a === 'vote') { ctl.vote(b.dataset.c, b.dataset.c === 'fun' ? Number(b.dataset.v) : b.dataset.v); DP.sfx('choose'); var vs = $('[data-k=votes]', body); if (vs) { var tmp = document.createElement('div'); tmp.innerHTML = votesHTML(); vs.replaceWith(tmp.firstChild); DP.hydrate(body); } save(); return; }
      if (a === 'next') { DP.sfx('tap'); next(); return; }
      if (a === 'auto') { auto = !auto; paintFoot(); if (auto) { if (tab !== rv.b) next(); else schedule(600); } else clearTimeout(autoT); return; }
      if (a === 'skip') { DP.confirm('全部打開', '剩下的頁面會一次全部攤開，不再一頁一頁播。', '全部打開').then(function (ok) { if (ok) finish(); }); return; }
      if (a === 'again') { replaying = !!ctl.online; rv = { b: 0, p: 0 }; ended = {}; tab = 0; auto = true; paint(); body.scrollTop = 0; revealCurrentAfterPaint(); return; }
      if (a === 'oagain' || a === 'oroom') { if (p.drv && p.drv.again) p.drv.again(); return; }
      if (a === 'lobby') { DP.show('lobby', {}, { root: true }); return; }
      if (a === 'pin') { pin = !pin; b.innerHTML = ic(pin ? 'starf' : 'star'); DP.toast(pin ? '收藏了' : '取消收藏'); DP.sfx('tap'); save(true); return; }
      if (a === 'share') { shareSheet(); return; }
      if (a === 'fplay' && flip) { flip.playing = !flip.playing; if (flip.playing) { var n = flip.frames.length; if (!flip.loop && (flip.rev ? flip.i <= 0 : flip.i >= n - 1)) flip.show(flip.rev ? n - 1 : 0); clearTimeout(flip.t); flip.t = setTimeout(flip.tick, 1000 / A.fps); } else clearTimeout(flip.t); syncBar(); return; }
      if (a === 'floop' && flip) { flip.loop = !flip.loop; syncBar(); return; }
      if (a === 'frev' && flip) { flip.rev = !flip.rev; syncBar(); return; }
      if (a === 'fonion' && flip) { flip.onion = !flip.onion; flip.show(flip.i); syncBar(); return; }
      if (a === 'fseek' && flip) { flip.playing = false; clearTimeout(flip.t); flip.show(Number(b.dataset.i)); syncBar(); return; }
      if (a === 'fgif') { gifOfFlip(); return; }
    };

    // ── 開始 ──
    if (p.fresh && !p.work) { save(true); record(); }
    paint();
    if (rv) revealCurrentAfterPaint();
    var unsub = ctl.on(function (ev) {
      if (ev.type === 'fx') { refreshFx(); return; }
      if (ev.type !== 'turn' || (ctl.host && !ev.init)) return;
      // 聯機的觀眾：跟著房主翻頁（從頭再播一次的時候就不跟了）；剛打開畫冊（init）時房主自己也從伺服器記的地方接著翻
      if (!rv || replaying) return;
      if (!ev.pos) { finish(); return; }
      var b = DP.clamp(ev.pos.b | 0, 0, A.books.length - 1), n = A.books[b].pages.length;
      if (ev.pos.p >= n) {   // 房主翻完這一本：公布題目和結果
        var was = rv.b === b && rv.p === n - 1 && tab === b;
        rv = { b: b, p: n - 1 }; tab = b; ended[b] = true;
        if (was) { dropLive(); refreshBook(b); paintFoot(); } else paint();
        DP.sfx('reveal'); return;
      }
      if (rv.b === b && rv.p === ev.pos.p) return;
      var step = rv.b === b && ev.pos.p === rv.p + 1 && tab === b;
      rv = { b: b, p: DP.clamp(ev.pos.p | 0, 0, n - 1) };
      if (step) { dropLive(); revealCurrent(); paintFoot(); }
      else { tab = rv.b; paint(); revealCurrentAfterPaint(); }
    });
    return {
      leave: function () {
        clearTimeout(autoT); clearTimeout(saveT); stopFlip(); dropLive(); if (unsub) unsub();
        if (saveT || p.fresh) save(true);
        try { token.cancel(); } catch (e) { /* 略過 */ }
        if (p.drv && p.drv.online) { try { p.drv.stop(); } catch (e) { /* 略過 */ } }
      }
    };
  };

  DP.albumFrom = albumFrom;
  DP.album = { pack: packAlbum, unpack: unpackAlbum, strip: stripOf, card: cardOf, frames: frameCanvases, title: titleOf };
})();
