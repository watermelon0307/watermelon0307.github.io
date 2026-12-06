// 新霓市・烤吐司小遊戲（俯視角料理台）＋小遊戲共用工具（NeonMini._kit）＋「mini」模組
// 介面：NeonMini.toast.open({ H, where: 'home' | 店名, order, supply, min, onDone(res) })，說明見 docs/neon-city/minigames.md
// 規則：扣材料／付錢／拿成品都在最後「完成」那一步用一次 H.apply()；中途離開什麼都不扣。
// 玩家做過的料理存在 H.ext('mini')（每種最多 40 份，舊的淘汰），模組啟動和讀檔時重新 NeonCatalog.add()，重新整理後名字才不會不見。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {};

  // ===================== 共用工具（飲品調製也用） =====================
  var K = NM._kit;
  if (!K) {
    K = NM._kit = {};
    K.CAP = 40;
    K.clamp = function (v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; };
    // 短雜湊（FNV-1a → 36 進位 7 碼）：同樣的做法得到同一個成品代號
    K.hash = function (s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return ('0000000' + (h >>> 0).toString(36)).slice(-7); };
    K.rng = function (seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    K.hex = function (h) { h = String(h || '#000000').replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    K.mix = function (a, b, t) { var x = K.hex(a), y = K.hex(b); t = K.clamp(t, 0, 1); return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(x[i] + (y[i] - x[i]) * t).toString(16)).slice(-2); }).join(''); };
    K.reduced = function () { try { return !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
    // 吃喝效果只留合法的幾項（存檔被改過也不會變成加錢）
    K.cleanUse = function (u) {
      var o = {}; if (!u || typeof u !== 'object') return o;
      ['food', 'mood', 'en'].forEach(function (k) { var v = Math.round(Number(u[k]) || 0); if (v) o[k] = K.clamp(v, -40, 40); });
      var m = Math.round(Number(u.min) || 0); if (m > 0) o.min = Math.min(60, m);
      return o;
    };
    // —— 存檔裡的自訂料理：{ v:1, t:[吐司], d:[飲品] }；每份 { i 代號, n 名字, p 價格, u 效果, c 做法, a 第幾天, f 收藏食譜 } ——
    K.load = function (H) {
      var x = null; try { x = H && H.ext ? H.ext('mini') : null; } catch (e) {}
      if (!x || typeof x !== 'object') x = {};
      var ok = function (d) { return d && typeof d === 'object' && typeof d.i === 'string' && /^(toast|drink)\.[a-z0-9]{1,12}$/.test(d.i) && typeof d.n === 'string' && d.n; };
      return { v: 1, t: (Array.isArray(x.t) ? x.t : []).filter(ok).slice(-K.CAP), d: (Array.isArray(x.d) ? x.d : []).filter(ok).slice(-K.CAP) };
    };
    K.reg = function (def) {
      var C = W.NeonCatalog; if (!C || !def || !def.i) return false;
      if (C.get(def.i)) return true;
      var dk = def.i.indexOf('drink.') === 0;
      return C.add(def.i, { n: String(def.n).slice(0, 24), cat: dk ? '飲料' : '料理', p: Math.max(0, Math.round(def.p || 0)), keep: dk ? 1 : 2, use: K.cleanUse(def.u), desc: String(def.ds || '').slice(0, 140) });
    };
    K.restore = function (H) { var d = K.load(H); d.t.concat(d.d).forEach(K.reg); return d; };
    // 收藏的食譜／配方放在共用收藏 snap.items（recipe.toast.* / recipe.drink.*）；本體收藏全部最多 300 筆，
    // 所以 mini 自己限制吐司、飲品各最多 K.FAVCAP 份（比 K.CAP 少，淘汰時一定有沒收藏的可以淘汰）
    K.FAVCAP = 30;
    K.recPre = function (kind) { return kind === 't' ? 'recipe.toast.' : 'recipe.drink.'; };
    K.favItems = function (snap, kind) { var pre = K.recPre(kind); return ((snap && snap.items) || []).filter(function (x) { return x && typeof x.id === 'string' && x.id.indexOf(pre) === 0; }); };
    K.favFull = function (snap, kind) { return K.favItems(snap, kind).length >= K.FAVCAP; };
    K.FULLWHY = '收藏滿了（最多 ' + K.FAVCAP + ' 份），先在第 1 步刪掉一份';
    // 記住一份成品（已經有就更新日期、保留收藏）；超過上限淘汰：收藏過的不淘汰，先淘汰背包裡沒有、最舊的
    K.remember = function (H, kind, def) {
      var data = K.load(H), list = data[kind], inv = {}, fav = {};
      try { var sn = H.snap() || {}; inv = sn.inv || {}; K.favItems(sn, kind).forEach(function (x) { fav[x.id.slice(7)] = 1; }); } catch (e) {}
      var i = -1; list.forEach(function (d, j) { if (d.i === def.i) i = j; });
      if (i >= 0) { def.f = list[i].f || def.f ? 1 : 0; list.splice(i, 1); }
      list.push(def);
      while (list.length > K.CAP) {
        var best = -1, bs = Infinity, any = -1;
        list.forEach(function (d, j) {
          if (d.i === def.i) return;
          if (any < 0) any = j;
          if (fav[d.i]) return; // 收藏過的做法不淘汰，才能一直「照著再做」
          var s = ((inv[d.i] || 0) > 0 ? 1e6 : 0) + (Number(d.a) || 0) * 10 + j * 1e-3; if (s < bs) { bs = s; best = j; }
        });
        if (best < 0) best = any; // 只有存檔被竄改時才會走到這裡：保持在上限內
        if (best < 0) break; list.splice(best, 1);
      }
      data[kind] = list; H.setExt('mini', data);
      return data;
    };
    K.setFav = function (H, kind, id) { var data = K.load(H); data[kind].forEach(function (d) { if (d.i === id) d.f = 1; }); H.setExt('mini', data); };
    K.unFav = function (H, kind, id) { var data = K.load(H); data[kind].forEach(function (d) { if (d.i === id) d.f = 0; }); H.setExt('mini', data); };
    // 第 1 步的「收藏的食譜／配方」清單：照著做、刪掉（刪掉要按兩次確認；用 itemsDel 從收藏拿掉）
    // o：{ H, kind, snap, label, unit, useSub, onUse(c), say(t,tone), onChange() }
    K.favSection = function (o) {
      var UI = W.NeonUI, its = K.favItems(o.snap, o.kind).slice().reverse(), defs = {};
      K.load(o.H)[o.kind].forEach(function (d) { defs[d.i] = d; });
      var box = K.el('div', { class: 'nm-favs', 'data-favs': String(its.length) });
      if (!its.length) return box;
      box.appendChild(K.sec(o.label + '（' + its.length + '／' + K.FAVCAP + '）'));
      var more = null;
      its.forEach(function (x, n) {
        var d = defs[x.id.slice(7)], bt = K.el('div', { class: 'bt' });
        if (d && d.c) { var ub = UI.btn('照著做', function () { o.onUse(d.c); }, { once: false }); ub.setAttribute('data-use', x.id); bt.appendChild(ub); }
        var armed = false, db = UI.btn('刪掉', function () {
          if (!armed) { armed = true; db.textContent = '確定刪掉？'; db.disabled = false; return; }
          var r = o.H.apply({ itemsDel: [x.id] }, 'mini');
          if (!r.ok) { o.say(r.err || '沒辦法刪掉', 'bad'); db.disabled = false; return; }
          K.unFav(o.H, o.kind, x.id.slice(7));
          o.say('已經從收藏刪掉「' + (x.n || '') + '」。', 'ok'); o.onChange();
        });
        db.setAttribute('data-del', x.id);
        bt.appendChild(db);
        var row = K.el('div', { class: 'nm-fav', 'data-fav': x.id, style: n >= 5 ? { display: 'none' } : null }, [K.el('b', { text: String(x.n || (d && d.n) || '收藏') }), K.el('span', { class: 's', text: d && d.c ? o.useSub : '這份' + o.unit + '的做法已經找不到了，可以刪掉' }), bt]);
        box.appendChild(row);
      });
      if (its.length > 5) {
        more = UI.btn('顯示全部收藏（' + its.length + '）', function () { [].forEach.call(box.querySelectorAll('.nm-fav'), function (r) { r.style.display = ''; }); more.remove(); });
        more.setAttribute('data-more', '1'); box.appendChild(more);
      }
      if (its.length >= K.FAVCAP) box.appendChild(UI.note('收藏滿了（最多 ' + K.FAVCAP + ' 份），要收藏新的' + o.unit + '請先刪掉一份。'));
      return box;
    };
    K.find = function (H, kind, id) { var r = null; K.load(H)[kind].forEach(function (d) { if (d.i === id) r = d; }); return r; };

    // —— 介面（用 NeonUI；需要的額外樣式放在 <style id="nui-mini">）——
    var CSS = [
      '.nm-order{display:flex;gap:10px;align-items:flex-start;border-radius:16px;padding:10px 12px;margin:2px 0 10px;background:linear-gradient(110deg,rgba(65,232,255,.10),rgba(155,107,255,.08));box-shadow:inset 0 0 0 1px rgba(65,232,255,.28)}',
      '.nm-order .k{flex:none;font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;letter-spacing:.2em;color:#8FF6FF;padding-top:4px}',
      '.nm-order .w{font-size:14px;line-height:21px;color:#F2F4FF;font-weight:700;word-break:break-word}',
      '.nm-order .sp{font-size:12px;line-height:18px;color:#A9B3D8;margin-top:2px}',
      '.nm-steps{display:flex;align-items:center;gap:10px;margin:0 2px 10px}',
      '.nm-steps .lb{flex:none;font-size:13px;line-height:18px;color:#A9B3D8}.nm-steps .lb b{color:#F2F4FF;font-weight:800}',
      '.nm-dots{flex:1;display:flex;gap:4px;min-width:40px}.nm-dots i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.1)}.nm-dots i.on{background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
      '.nm-sheet .nui-x{width:44px;height:44px;border-radius:22px;line-height:44px}.nui-sh.nm-solid{background:#120E2C}',
      '.nm-stick{position:sticky;top:-4px;z-index:3;margin:0 -16px;padding:4px 16px 8px;background:linear-gradient(#110D2A 88%,rgba(17,13,42,0))}',
      '.nm-stick.small .nm-stage{max-width:250px}',
      '@media (max-height:640px){.nm-stick{position:static}}',
      '.nm-stage{position:relative;margin:0 auto;max-width:440px;border-radius:20px;overflow:hidden;background:#100E26;box-shadow:inset 0 0 0 1px rgba(190,200,255,.14),0 12px 30px -16px rgba(0,0,0,.7)}',
      '.nm-stage canvas,.nm-stage svg{display:block;width:100%;height:auto;aspect-ratio:360/280;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:default}',
      '.nm-stage.paint canvas{cursor:crosshair}.nm-stage.grab canvas{cursor:grab}',
      '.nm-cap{position:absolute;left:10px;right:10px;bottom:8px;text-align:center;font-size:12px;line-height:17px;color:#DDE2FF;text-shadow:0 1px 3px rgba(0,0,0,.8);pointer-events:none}',
      '.nm-under{margin:10px 2px 0}',
      '.nm-msg{min-height:19px;margin:6px 2px 0;font-size:13px;line-height:19px;color:#A9B3D8}.nm-msg:empty{min-height:0;margin:0}.nm-msg.bad{color:#FFB0A0}.nm-msg.ok{color:#9BE38B}',
      '.nm-sec{margin:14px 2px 6px;font-size:12px;line-height:16px;letter-spacing:.06em;color:#8F98BE;font-weight:700}',
      '.nm-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px}',
      '.nm-opt{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:2px;min-height:54px;min-width:0;padding:8px 22px 8px 12px;border:0;border-radius:14px;font:inherit;text-align:left;color:#E6E9FF;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer;transition:transform .15s}',
      '.nm-opt:not([disabled]):active{transform:scale(.97)}',
      '.nm-opt b{display:block;max-width:100%;font-size:14px;font-weight:800;line-height:19px;word-break:break-word}.nm-opt span{display:block;max-width:100%;font-size:11.5px;line-height:15px;color:#9AA3C6}',
      '.nm-opt .sw{position:absolute;right:8px;top:9px;width:11px;height:11px;border-radius:6px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}',
      '.nm-opt[aria-pressed="true"]{color:#fff;background:linear-gradient(120deg,rgba(255,79,216,.32),rgba(65,232,255,.2));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}.nm-opt[aria-pressed="true"] span{color:#E6E9FF}',
      '.nm-opt[disabled]{opacity:.42;cursor:default}.nm-opt[disabled] span{color:#FFB0A0}',
      '.nm-tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.nm-tools .nui-b{flex:1 1 110px;min-height:46px;font-size:14px;padding:0 10px}',
      '.nm-hold{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.nm-hold[aria-pressed="true"]{box-shadow:inset 0 0 0 2px #8FF6FF,0 0 18px -4px #41E8FF}',
      '.nm-gauge{position:relative;height:14px;border-radius:7px;margin:12px 0 6px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}',
      '.nm-gauge .tg{position:absolute;top:-5px;bottom:-5px;width:3px;margin-left:-1.5px;border-radius:2px;background:#fff;box-shadow:0 0 8px #8FF6FF}',
      '.nm-gauge .nd{position:absolute;top:-6px;width:14px;height:26px;margin-left:-7px;border-radius:7px;background:rgba(14,10,38,.85);box-shadow:inset 0 0 0 2px #FF4FD8,0 0 10px rgba(255,79,216,.6)}',
      '.nm-gauge.plain{background:rgba(255,255,255,.08);overflow:visible}.nm-gauge.plain .fl{position:absolute;left:0;top:0;bottom:0;border-radius:7px;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
      '.nm-read{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;line-height:18px;color:#A9B3D8}.nm-read b{color:#F2F4FF}',
      '.nm-big{font-size:21px;font-weight:900;line-height:28px;margin:6px 2px 2px;word-break:break-word}',
      '.nm-score{display:flex;align-items:baseline;gap:8px;margin:2px 2px 6px;color:#A9B3D8;font-size:13px}.nm-score b{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:26px;color:#8FF6FF}',
      '.nm-cmp{display:grid;grid-template-columns:auto 1fr 1fr auto;gap:6px 10px;align-items:center;margin:8px 2px;font-size:13px;line-height:18px}',
      '.nm-cmp .h{color:#8F98BE;font-size:11.5px}.nm-cmp .y{color:#9BE38B;font-weight:800}.nm-cmp .n{color:#FFB0A0;font-weight:800}',
      '.nm-acts{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
      '.nm-cmpl{margin:10px 2px 0;padding:8px 12px;border-radius:12px;font-size:13px;line-height:19px;font-weight:700}.nm-cmpl.y{color:#9BE38B;background:rgba(155,227,139,.1)}.nm-cmpl.n{color:#FFB0A0;background:rgba(255,140,140,.1)}',
      '.nm-acts .nui-b{width:100%}',
      '.nm-fav{margin:6px 0;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}.nm-fav b{display:block;color:#F2F4FF;font-size:14px;line-height:20px;word-break:break-word}.nm-fav .s{display:block;font-size:12px;line-height:18px;color:#A9B3D8}.nm-fav .bt{display:flex;gap:8px;margin-top:8px}.nm-fav .bt .nui-b{flex:1;min-width:0;min-height:44px}.nm-favs>.nui-b{width:100%;margin-top:4px}',
      '.nm-pill{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11.5px;background:rgba(255,255,255,.08);color:#C9CFEE;margin:2px 4px 2px 0}',
      '@media (prefers-reduced-motion:reduce){.nm-opt{transition:none}}'
    ].join('\n');
    K.css = function () { if (document.getElementById('nui-mini')) return; var s = document.createElement('style'); s.id = 'nui-mini'; s.textContent = CSS; document.head.appendChild(s); };
    K.el = function (t, a, k) { return W.NeonUI.el(t, a, k); };
    // 選項按鈕（≥54px 高）：{ title, sub, on, dis, why, sw 色塊, k 代號, run }
    K.opt = function (o) {
      var b = K.el('button', { class: 'nm-opt', type: 'button', 'aria-pressed': String(!!o.on), 'data-k': o.k || null }, [o.sw ? K.el('i', { class: 'sw', style: { background: o.sw }, 'aria-hidden': 'true' }) : null, K.el('b', { text: o.title }), (o.dis ? o.why : o.sub) ? K.el('span', { text: o.dis ? o.why : o.sub }) : null]);
      if (o.dis) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
      b.addEventListener('click', function () { if (b.disabled) return; o.run && o.run(b); });
      return b;
    };
    K.opts = function (list) { return K.el('div', { class: 'nm-opts' }, list); };
    K.cmpLine = function (m) { var n = m.rows.filter(function (r) { return r[3]; }).length; return K.el('div', { class: 'nm-cmpl ' + (m.match ? 'y' : 'n'), 'data-match': String(m.match) }, [m.match ? '✓ 完全照單（' + n + '／' + m.rows.length + ' 項）' : '✗ 和客人的單有 ' + (m.rows.length - n) + ' 項不一樣（' + m.rows.filter(function (r) { return !r[3]; }).map(function (r) { return r[0]; }).join('、') + '）']); };
    K.cmpTable = function (m) {
      var t = K.el('div', { class: 'nm-cmp', 'data-match': String(m.match) }, [K.el('span', { class: 'h', text: '項目' }), K.el('span', { class: 'h', text: '客人要' }), K.el('span', { class: 'h', text: '你做的' }), K.el('span', { class: 'h', text: '' })]);
      m.rows.forEach(function (r) { t.appendChild(K.el('span', { text: r[0] })); t.appendChild(K.el('span', { text: r[1] })); t.appendChild(K.el('span', { text: r[2] })); t.appendChild(K.el('span', { class: r[3] ? 'y' : 'n', text: r[3] ? '✓' : '✗', 'aria-label': r[3] ? '符合' : '不符合' })); });
      return t;
    };
    K.sec = function (t) { return K.el('div', { class: 'nm-sec', text: t }); };
    // 按住的按鈕（倒、搖）：滑鼠、觸控、鍵盤（空白鍵／Enter 按住）都可以；stop(按了幾毫秒)
    K.hold = function (btn, start, stop) {
      var on = false, t0 = 0;
      btn.classList.add('nm-hold');
      function up() { if (!on) return; on = false; btn.setAttribute('aria-pressed', 'false'); stop(Date.now() - t0); }
      btn.addEventListener('pointerdown', function (e) { if (btn.disabled || (e.button != null && e.button > 0) || on) return; e.preventDefault(); on = true; t0 = Date.now(); try { btn.setPointerCapture(e.pointerId); } catch (x) {} btn.setAttribute('aria-pressed', 'true'); start(); });
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !on && !btn.disabled) { e.preventDefault(); on = true; t0 = Date.now(); btn.setAttribute('aria-pressed', 'true'); start(); } });
      btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
      btn.addEventListener('blur', up);
      btn.addEventListener('click', function (e) { e.preventDefault(); });
      return { stop: up };
    };
    // 遊戲外框：NeonUI.open ＋ 客人的單 ＋ 步驟列 ＋ 畫布區 ＋ 訊息 ＋ 面板 ＋ 上一步／下一步
    K.shell = function (o) {
      var UI = W.NeonUI, el = K.el; K.css();
      var G = { done: false, asking: false, offs: [], rafs: {}, alive: true };
      var h = UI.open({
        kick: o.kick, title: o.title, sub: o.sub, tapOut: false, closeLabel: '離開',
        onClose: function (why) {
          G.alive = false;
          Object.keys(G.rafs).forEach(function (k) { cancelAnimationFrame(G.rafs[k]); }); G.rafs = {};
          G.offs.forEach(function (f) { try { f(); } catch (e) {} }); G.offs = [];
          if (o.onClose) try { o.onClose(why); } catch (e) { console.warn('[新霓市小遊戲]', e); }
        }
      });
      var close0 = h.close;
      // 右上角離開（含 Esc）：還沒完成就先確認
      h.close = function (why) {
        if (G.done || why === 'all') return close0.call(h, why);
        if (G.asking) return; G.asking = true;
        if (G.onPause) G.onPause();
        var ask = UI.choice({
          kick: 'LEAVE', title: '要離開嗎？', text: '離開不會扣任何東西，材料和霓幣都還在。\n做到一半的成品不會留下來。',
          choices: [{ n: '離開', hint: '什麼都不扣', run: function () { G.asking = false; close0.call(h, 'x'); } }, { n: '繼續做', hint: '回到剛剛的步驟', run: function () { G.asking = false; } }],
          onClose: function (w) { if (w !== 'pick') G.asking = false; }
        });
        if (ask && ask.el) { ask.el.classList.add('nm-solid'); ask.el.classList.add('nm-sheet'); }
      };
      G.h = h;
      if (o.order) h.body.appendChild(el('div', { class: 'nm-order', role: 'note' }, [el('div', { class: 'k', text: 'ORDER' }), el('div', { style: { minWidth: 0 } }, [el('div', { class: 'w', text: '客人的單：' + String(o.order.want || '照單製作').slice(0, 60) }), o.orderSpec ? el('div', { class: 'sp', text: o.orderSpec }) : null])]));
      var lb = el('div', { class: 'lb' }), dots = el('div', { class: 'nm-dots', 'aria-hidden': 'true' });
      G.stepsEl = el('div', { class: 'nm-steps' }, [lb, dots]); h.body.appendChild(G.stepsEl);
      G.stage = el('div', { class: 'nm-stage' }); G.stick = el('div', { class: 'nm-stick' }, [G.stage]); h.body.appendChild(G.stick);
      h.el.classList.add('nm-sheet');
      G.small = function (on) { G.stick.classList.toggle('small', !!on); };
      G.under = el('div', { class: 'nm-under' }); h.body.appendChild(G.under);
      G.msgEl = el('p', { class: 'nm-msg', role: 'status', 'aria-live': 'polite' }); h.body.appendChild(G.msgEl);
      G.panel = el('div', { class: 'nm-panel' }); h.body.appendChild(G.panel);
      G.back = UI.btn('‹ 上一步', function () { if (G.onBack) G.onBack(); }, { once: false }); G.back.setAttribute('data-nav', 'back');
      G.next = UI.btn('下一步 ›', function () { if (G.onNext) G.onNext(); }, { once: false, primary: true }); G.next.setAttribute('data-nav', 'next');
      h.foot([G.back, G.next]);
      G.step = function (i, n, name) {
        lb.textContent = ''; lb.appendChild(document.createTextNode('第 ')); lb.appendChild(el('b', { text: String(i + 1) })); lb.appendChild(document.createTextNode('／' + n + ' 步 · ' + name));
        dots.textContent = ''; for (var j = 0; j < n; j++) dots.appendChild(el('i', { class: j <= i ? 'on' : '' }));
        G.stepsEl.style.display = '';
      };
      G.say = function (t, tone) { G.msgEl.textContent = t || ''; G.msgEl.className = 'nm-msg' + (tone ? ' ' + tone : ''); };
      G.nav = function (backOn, nextOn, nextLabel) {
        G.back.style.display = backOn == null ? 'none' : ''; G.back.disabled = !backOn;
        G.next.style.display = nextOn == null ? 'none' : ''; G.next.disabled = !nextOn;
        if (nextLabel) G.next.textContent = nextLabel;
      };
      G.on = function (t, type, fn, opt) { t.addEventListener(type, fn, opt); G.offs.push(function () { t.removeEventListener(type, fn, opt); }); };
      G.raf = function (key, fn) { if (G.rafs[key] || !G.alive) return; G.rafs[key] = requestAnimationFrame(function (ts) { delete G.rafs[key]; if (G.alive) fn(ts); }); };
      G.close = function () { G.done = true; close0.call(h, 'done'); };
      G.scrollTop = function () { try { h.body.scrollTop = 0; } catch (e) {} };
      return G;
    };
    // 畫布：照容器寬度和裝置像素比調解析度（邏輯座標固定 360×280）
    K.canvas = function (G, label) {
      var cv = K.el('canvas', { class: 'nm-cv', role: 'img', 'aria-label': label, width: '720', height: '560' });
      var c = { el: cv, ctx: cv.getContext('2d'), sc: 2 };
      c.fit = function () {
        var w = cv.clientWidth || 358, dpr = Math.min(3, W.devicePixelRatio || 1), sc = Math.max(1, Math.min(3, (w / 360) * dpr));
        if (Math.abs(sc - c.sc) > 0.01 || cv.width !== Math.round(360 * sc)) { c.sc = sc; cv.width = Math.round(360 * sc); cv.height = Math.round(280 * sc); return true; }
        return false;
      };
      c.pt = function (e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * 360 / (r.width || 360), y: (e.clientY - r.top) * 280 / (r.height || 280) }; };
      return c;
    };
    // 料理台背景（深色台面、細格線、上方霓虹燈條）
    K.counter = function (g) {
      g.fillStyle = '#131129'; g.fillRect(0, 0, 360, 280);
      var gr = g.createRadialGradient(180, -40, 20, 180, 60, 300); gr.addColorStop(0, 'rgba(155,107,255,.20)'); gr.addColorStop(1, 'rgba(155,107,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 360, 280);
      g.strokeStyle = 'rgba(143,246,255,.05)'; g.lineWidth = 1; g.beginPath();
      for (var x = 0; x <= 360; x += 40) { g.moveTo(x + 0.5, 6); g.lineTo(x + 0.5, 280); }
      for (var y = 46; y <= 280; y += 40) { g.moveTo(0, y + 0.5); g.lineTo(360, y + 0.5); }
      g.stroke();
      var lg = g.createLinearGradient(0, 0, 360, 0); lg.addColorStop(0, 'rgba(255,79,216,.75)'); lg.addColorStop(0.5, 'rgba(155,107,255,.75)'); lg.addColorStop(1, 'rgba(65,232,255,.75)');
      g.fillStyle = lg; g.fillRect(0, 0, 360, 3);
      var sh = g.createLinearGradient(0, 3, 0, 40); sh.addColorStop(0, 'rgba(255,255,255,.07)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(0, 3, 360, 37);
    };
  }

  // 「mini」模組：讀檔、開新人生時重新註冊自訂料理（NeonHost 可能比這個檔案晚出現）
  if (!K.mod) {
    K.mod = {
      id: 'mini',
      init: function (H) { K.H = H; try { K.restore(H); } catch (e) { console.warn('[新霓市小遊戲]', e); } },
      on: function (type) { if ((type === 'load' || type === 'life') && K.H) { try { K.restore(K.H); } catch (e) {} } return false; }
    };
    (W.NeonMods = W.NeonMods || []).push(K.mod);
    if (W.NeonHost && W.NeonHost.register) W.NeonHost.register(K.mod);
  }

  // ===================== 烤吐司：資料與規則（純函式，Node 測試也能跑） =====================
  var BREADS = {
    white: { w: '白吐司', hw: 58, hh: 64, k: 0.9, raw: '#F5E7CB', crust: '#DDB27A' },
    wheat: { w: '全麥吐司', hw: 58, hh: 64, k: 0.9, raw: '#E2C89E', crust: '#B4834F', speck: 1 },
    brioche: { w: '布里歐', hw: 60, hh: 62, k: 0.9, raw: '#F8DC93', crust: '#D99B4A', round: 1 },
    thick: { w: '厚切吐司', hw: 61, hh: 66, k: 0.86, raw: '#F6E6C4', crust: '#D6A869', thick: 1 },
    croissant: { w: '可頌', hw: 76, hh: 54, k: 0.82, raw: '#F2CD86', crust: '#D08E3E', cres: 1 }
  };
  var BREAD_ORDER = ['white', 'wheat', 'brioche', 'thick', 'croissant'];
  var SPREADS = {
    butter: { w: '奶油', col: '#F7E08E', a: 0.82, food: 2, mood: 1 },
    strawberry: { w: '草莓果醬', col: '#D3364F', a: 0.92, food: 2, mood: 2, fruit: 'strawberry' },
    blueberry: { w: '藍莓果醬', col: '#4E3C8E', a: 0.92, food: 2, mood: 2, fruit: 'blueberry' },
    choco: { w: '巧克力醬', col: '#5A2F1D', a: 0.95, food: 2, mood: 3, fruit: 'choco' },
    honey: { w: '蜂蜜', col: '#EBA52B', a: 0.7, food: 1, mood: 3 },
    savory: { w: '鹹醬', col: '#C65F37', a: 0.9, food: 3, mood: 1 }
  };
  var SPREAD_ORDER = ['butter', 'strawberry', 'blueberry', 'choco', 'honey', 'savory'];
  var TOPS = {
    strawberry: { w: '草莓', r: 15, food: 3, mood: 2, fruit: 1 },
    blueberry: { w: '藍莓', r: 9, food: 1, mood: 1, fruit: 1 },
    banana: { w: '香蕉', r: 13, food: 3, mood: 1, fruit: 1 },
    cheese: { w: '芝士', r: 19, food: 4, mood: 1 },
    egg: { w: '太陽蛋', r: 22, food: 6, mood: 1 },
    tomato: { w: '番茄', r: 15, food: 2, mood: 1 },
    choco: { w: '巧克力', r: 11, food: 1, mood: 2 }
  };
  var TOP_ORDER = ['strawberry', 'blueberry', 'banana', 'cheese', 'egg', 'tomato', 'choco'];
  var MAX_PIECES = 10;
  var PLATES = [['board', '木砧板'], ['white', '白瓷圓盤'], ['neon', '霓虹藍釉盤'], ['pink', '粉色花邊盤']];
  var DECOS = [['', '不裝飾'], ['sugar', '糖粉'], ['mint', '薄荷葉'], ['syrup', '楓糖淋線']];
  var TIERS = [['raw', '生的', 0.25], ['light', '淺烤', 0.45], ['golden', '金黃', 0.7], ['dark', '深烤', 0.9], ['burnt', '烤焦', 99]];
  var TARGET = { light: 0.35, golden: 0.57, dark: 0.8 };
  var DONE_MAX = 1.12;
  var STAR = 88;
  var MAKE_MIN = 15;

  function tierOf(t) { t = Number(t) || 0; for (var i = 0; i < TIERS.length; i++) if (t < TIERS[i][2]) return TIERS[i][0]; return 'burnt'; }
  function tierName(k) { for (var i = 0; i < TIERS.length; i++) if (TIERS[i][0] === k) return TIERS[i][1]; return ''; }
  function topCounts(tp) { var c = {}; (tp || []).forEach(function (p) { if (TOPS[p.k]) c[p.k] = (c[p.k] || 0) + 1; }); return c; }
  function spreadUsed(c) { return !!(c.s && SPREADS[c.s] && (c.as || (Number(c.cv) || 0) > 0.02)); }
  function bakeScore(c) { var t = Number(c.t) || 0; if (t < 0.03) return 0; if (c.ab) return 34; var d = Math.abs(t - (TARGET[c.tg] || TARGET.golden)); return Math.round(40 * K.clamp(1 - d / 0.3, 0, 1)); }
  function spreadScore(c) { if (!spreadUsed(c)) return 16; if (c.as) return 21; return Math.round(25 * K.clamp(((Number(c.cv) || 0) - 0.1) / 0.65, 0, 1)); }
  function topScore(c) { var n = (c.tp || []).length; if (!n) return 10; var kinds = Object.keys(topCounts(c.tp)).length; return Math.min(20, 11 + 2 * Math.min(kinds, 3) + (n >= 3 && n <= 8 ? 3 : 0)); }
  function plateScore(c) { return (c.pl ? 9 : 0) + (c.dc ? 3 : 0) + (c.dr ? 3 : 0); }
  function toastScore(c) {
    var p = { bake: bakeScore(c), spread: spreadScore(c), top: topScore(c), plate: plateScore(c) };
    p.total = K.clamp(p.bake + p.spread + p.top + p.plate, 0, 100);
    p.star = p.total >= STAR && tierOf(c.t) !== 'burnt' && tierOf(c.t) !== 'raw';
    return p;
  }
  // 自動取名：例「草莓果醬厚切吐司」「香蕉鮮草莓果醬白吐司」「招牌太陽蛋芝士全麥吐司」
  function toastName(c, star) {
    var B = BREADS[c.b] || BREADS.white, tier = tierOf(c.t), cnt = topCounts(c.tp);
    var ks = TOP_ORDER.filter(function (k) { return cnt[k]; }).sort(function (a, b) { return cnt[b] - cnt[a] || TOP_ORDER.indexOf(a) - TOP_ORDER.indexOf(b); });
    var used = spreadUsed(c), sw = used ? SPREADS[c.s].w : '', fr = used ? SPREADS[c.s].fruit : '';
    if (fr && cnt[fr]) { ks = ks.filter(function (k) { return k !== fr; }); sw = (fr === 'choco' ? '雙倍' : '鮮') + sw; }
    var tw = ks.length >= 3 ? (ks.every(function (k) { return TOPS[k].fruit; }) ? '綜合水果' : '豐盛') : ks.map(function (k) { return TOPS[k].w; }).join('');
    var pre = { raw: '沒烤的', light: '淺烤', golden: '', dark: '深烤', burnt: '烤焦的' }[tier] || '';
    if (star && tier !== 'burnt' && tier !== 'raw') pre = '招牌' + pre;
    var core = tw + sw, name;
    if (core) name = pre + core + B.w;
    else name = (pre === '' ? '烤' : pre === '招牌' ? '招牌烤' : pre) + B.w;
    return name.slice(0, 22);
  }
  function toastId(c, star) {
    var cnt = topCounts(c.tp);
    return 'toast.' + K.hash(['t1', c.b, tierOf(c.t), spreadUsed(c) ? c.s : '', TOP_ORDER.map(function (k) { return cnt[k] || 0; }).join(','), star ? 1 : 0].join('|'));
  }
  // 成品吃下去的效果（符合 H.apply 的單次上限）：麵包＋醬料＋每塊配料；烤得剛好、拿到招牌，心情多一點
  function toastUse(c, star) {
    var C = W.NeonCatalog, Bi = C && C.get('bread.' + c.b), u = (Bi && Bi.use) || { food: 14 }, tier = tierOf(c.t);
    var food = u.food || 0, mood = u.mood || 0;
    if (spreadUsed(c)) { food += SPREADS[c.s].food; mood += SPREADS[c.s].mood; }
    (c.tp || []).forEach(function (p) { var T = TOPS[p.k]; if (T) { food += T.food; mood += T.mood; } });
    mood += { raw: 0, light: 1, golden: 2, dark: 1, burnt: -3 }[tier] || 0;
    if (tier === 'burnt') food *= 0.7;
    if (star) mood += 3;
    return { food: K.clamp(Math.round(food), 1, 40), mood: K.clamp(Math.round(mood), -10, 40), min: 5 };
  }
  function toastPrice(c, star) { var C = W.NeonCatalog, Bi = C && C.get('bread.' + c.b); return Math.round(((Bi && Bi.p) || 20) * 1.3 + (spreadUsed(c) ? 10 : 0) + (c.tp || []).length * 5 + (star ? 8 : 0)); }
  // 用掉的材料：[[代號, 數量]]
  function toastMats(c) {
    var out = [['bread.' + c.b, 1]], cnt = topCounts(c.tp);
    if (spreadUsed(c)) out.push(['spread.' + c.s, 1]);
    TOP_ORDER.forEach(function (k) { if (cnt[k]) out.push(['top.' + k, cnt[k]]); });
    return out;
  }
  // 最後一步交給 H.apply 的整筆變化（扣材料或付錢＋成品／吃掉＋收藏食譜＋花的時間）
  // o：{ supply:'self'|'pay'|'shop', act:'eat'|'bag'|'deliver', min, dist, fav, from, dr:{ id, use } 搭配的飲品 }
  function toastFx(c, o) {
    o = o || {};
    var sc = toastScore(c), star = sc.star, id = toastId(c, star), u = toastUse(c, star), mats = toastMats(c);
    var fx = { min: o.min != null ? o.min : MAKE_MIN }, iv = {};
    if (o.supply === 'self') mats.forEach(function (m) { iv[m[0]] = (iv[m[0]] || 0) - m[1]; });
    else if (o.supply === 'pay') { var cost = matsCost(mats, o.dist); if (cost) fx.coin = -cost; }
    if (o.act === 'bag') iv[id] = (iv[id] || 0) + 1;
    if (o.act === 'eat') {
      fx.food = u.food; fx.mood = u.mood; fx.min += u.min || 0;
      if (o.dr && o.dr.id) { var du = K.cleanUse(o.dr.use); iv[o.dr.id] = (iv[o.dr.id] || 0) - 1; ['food', 'mood', 'en'].forEach(function (k) { if (du[k]) fx[k] = K.clamp((fx[k] || 0) + du[k], -40, 40); }); fx.min += du.min || 0; }
    }
    if (o.fav) fx.items = [{ id: 'recipe.' + id, n: toastName(c, star), cat: '食譜', from: String(o.from || '自己的料理台').slice(0, 24), note: toastNote(c) }];
    if (Object.keys(iv).length) fx.inv = iv;
    if (!fx.min) delete fx.min;
    return fx;
  }
  function matsCost(mats, dist) { var C = W.NeonCatalog, s = 0; mats.forEach(function (m) { s += (C ? C.price(m[0], dist) : 0) * m[1]; }); return s; }
  function toastNote(c) {
    var C = W.NeonCatalog, cnt = topCounts(c.tp), parts = [(C && C.name('bread.' + c.b)) || c.b, tierName(tierOf(c.t))];
    if (spreadUsed(c)) parts.push((C && C.name('spread.' + c.s)) || c.s);
    TOP_ORDER.forEach(function (k) { if (cnt[k]) parts.push(((C && C.name('top.' + k)) || k) + '×' + cnt[k]); });
    var pl = PLATES.filter(function (p) { return p[0] === c.pl; })[0]; if (pl) parts.push(pl[1]);
    var dc = DECOS.filter(function (p) { return p[0] === c.dc && p[0]; })[0]; if (dc) parts.push(dc[1]);
    return parts.join('・').slice(0, 140);
  }
  // 對單：spec { bread, done:'light'|'golden'|'dark', spread（'' 代表不要醬）, tops:[…] }；代號可以有或沒有「bread.」前綴
  function norm(pfx, v) { v = String(v == null ? '' : v); return !v ? '' : v.indexOf(pfx + '.') === 0 ? v : pfx + '.' + v; }
  function toastMatch(c, spec) {
    if (!spec || typeof spec !== 'object') return null;
    var C = W.NeonCatalog, nm = function (id) { return id ? (C && C.name(id)) || id : '不要'; }, rows = [];
    if (spec.bread) { var wb = norm('bread', spec.bread), gb = 'bread.' + c.b; rows.push(['麵包', nm(wb), nm(gb), wb === gb]); }
    if (spec.done) { var gt = tierOf(c.t); rows.push(['烘烤', tierName(spec.done) || spec.done, tierName(gt), spec.done === gt]); }
    if (spec.spread !== undefined && spec.spread !== null) { var ws = norm('spread', spec.spread), gs = spreadUsed(c) ? 'spread.' + c.s : ''; rows.push(['醬料', nm(ws), nm(gs), ws === gs]); }
    if (Array.isArray(spec.tops) && spec.tops.length) {
      var cnt = topCounts(c.tp), want = spec.tops.map(function (x) { return norm('top', x); });
      var got = TOP_ORDER.filter(function (k) { return cnt[k]; }).map(function (k) { return 'top.' + k; });
      rows.push(['配料', want.map(nm).join('、'), got.length ? got.map(nm).join('、') : '沒有', want.every(function (w) { return got.indexOf(w) >= 0; })]);
    }
    var ok = rows.filter(function (r) { return r[3]; }).length;
    return { match: rows.length ? ok === rows.length : null, ratio: rows.length ? ok / rows.length : 1, rows: rows };
  }
  function orderSpecText(spec) {
    if (!spec) return '';
    var C = W.NeonCatalog, out = [];
    if (spec.bread) out.push(C.name(norm('bread', spec.bread)) || spec.bread);
    if (spec.done) out.push(tierName(spec.done));
    if (spec.spread !== undefined && spec.spread !== null) out.push(spec.spread ? C.name(norm('spread', spec.spread)) : '不抹醬');
    if (Array.isArray(spec.tops)) spec.tops.forEach(function (t) { out.push('加' + (C.name(norm('top', t)) || t)); });
    return out.join('・');
  }

  // ===================== 烤吐司：畫面 =====================
  var CX = 180, CY = 120;
  function bcy(kind) { return BREADS[kind] && BREADS[kind].cres ? CY + 14 : CY; }
  function breadPath(kind, cx, cy, s) {
    var B = BREADS[kind] || BREADS.white, hw = B.hw * s, hh = B.hh * s, P = new Path2D();
    if (B.cres) {
      var ty = cy + hh * 0.42;
      P.moveTo(cx - hw, ty);
      P.bezierCurveTo(cx - hw * 0.95, cy - hh * 1.3, cx + hw * 0.95, cy - hh * 1.3, cx + hw, ty);
      P.bezierCurveTo(cx + hw * 0.4, cy + hh * 0.08, cx - hw * 0.4, cy + hh * 0.08, cx - hw, ty);
      P.closePath(); return P;
    }
    var x0 = cx - hw, x1 = cx + hw, yt = cy - hh, yb = cy + hh;
    if (B.round) {
      var r = 20 * s;
      P.moveTo(x0 + r, yb); P.lineTo(x1 - r, yb); P.quadraticCurveTo(x1, yb, x1, yb - r); P.lineTo(x1, cy - hh * 0.1);
      P.bezierCurveTo(x1, yt + hh * 0.15, x1 - hw * 0.35, yt, cx, yt);
      P.bezierCurveTo(x0 + hw * 0.35, yt, x0, yt + hh * 0.15, x0, cy - hh * 0.1);
      P.lineTo(x0, yb - r); P.quadraticCurveTo(x0, yb, x0 + r, yb); P.closePath(); return P;
    }
    var r2 = 7 * s, o = hw * 0.13, cr = yt + hh * 0.58;
    P.moveTo(x0 + r2, yb); P.lineTo(x1 - r2, yb); P.quadraticCurveTo(x1, yb, x1, yb - r2); P.lineTo(x1, cr);
    P.bezierCurveTo(x1 + o, cr - hh * 0.06, x1 + o, yt + hh * 0.08, cx + hw * 0.48, yt + hh * 0.03);
    P.quadraticCurveTo(cx, yt - hh * 0.05, cx - hw * 0.48, yt + hh * 0.03);
    P.bezierCurveTo(x0 - o, yt + hh * 0.08, x0 - o, cr - hh * 0.06, x0, cr);
    P.lineTo(x0, yb - r2); P.quadraticCurveTo(x0, yb, x0 + r2, yb); P.closePath(); return P;
  }
  // 麵包心（內圈）：照形狀中心縮小
  function crumbPath(kind) { var B = BREADS[kind] || BREADS.white, cy = bcy(kind), k = B.k, py = B.cres ? cy - B.hh * 0.3 : cy; return breadPath(kind, CX, py * (1 - k) + k * cy, k); }
  var DSTOPS = [[0.3, '#ECCB8C'], [0.55, '#D59A4C'], [0.75, '#AF6E2E'], [0.9, '#6B3F1E'], [1.05, '#34210F'], [1.3, '#17100A']];
  function doneCol(raw, t) { var p0 = [0, raw]; for (var i = 0; i < DSTOPS.length; i++) { var p1 = DSTOPS[i]; if (t <= p1[0]) return K.mix(p0[1], p1[1], (t - p0[0]) / (p1[0] - p0[0])); p0 = p1; } return p0[1]; }
  function cubic(a, b, c, d, u) { var v = 1 - u; return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d; }
  function drawBread(g, kind, t, shadow) {
    var B = BREADS[kind] || BREADS.white, cy = bcy(kind), outer = breadPath(kind, CX, cy, 1), inner = crumbPath(kind);
    var crumb = doneCol(B.raw, t), crust = doneCol(B.crust, t + 0.12), tt = Math.min(1, t);
    g.save();
    if (shadow !== false) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.shadowOffsetY = 6; }
    if (B.thick) { g.save(); g.translate(0, 7); g.fillStyle = K.mix(crust, '#000000', 0.35); g.fill(outer); g.restore(); }
    g.fillStyle = crust; g.fill(outer);
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    var gr = g.createRadialGradient(CX, cy - 6, 6, CX, cy, B.hw * 1.1);
    gr.addColorStop(0, K.mix(crumb, '#FFFFFF', 0.1 * (1 - tt))); gr.addColorStop(1, K.mix(crumb, '#000000', 0.06 + 0.14 * tt));
    g.fillStyle = gr; g.fill(inner);
    g.save(); g.clip(inner);
    var R = K.rng(kind.length * 977 + 13), i;
    for (i = 0; i < 80; i++) { var x = CX + (R() - 0.5) * B.hw * 2, y = cy + (R() - 0.5) * B.hh * 2, rr = 0.7 + R() * 1.7; g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(90,50,20,.10)'; g.beginPath(); g.arc(x, y, rr, 0, 6.2832); g.fill(); }
    if (B.speck) for (i = 0; i < 46; i++) { g.fillStyle = 'rgba(92,52,22,.42)'; g.beginPath(); g.ellipse(CX + (R() - 0.5) * B.hw * 1.9, cy + (R() - 0.5) * B.hh * 1.9, 1.3, 0.7, R() * 3, 0, 6.2832); g.fill(); }
    if (t > 0.3) {
      var al = Math.min(0.32, (t - 0.3) * 0.55);
      for (i = 0; i < 8; i++) { var bx = CX + (R() - 0.5) * B.hw * 1.6, by = cy + (R() - 0.5) * B.hh * 1.6, br = 10 + R() * 16, bg = g.createRadialGradient(bx, by, 1, bx, by, br); bg.addColorStop(0, 'rgba(70,35,10,' + al.toFixed(3) + ')'); bg.addColorStop(1, 'rgba(70,35,10,0)'); g.fillStyle = bg; g.fillRect(bx - br, by - br, br * 2, br * 2); }
    }
    g.restore();
    if (B.cres) {
      var hw = B.hw, hh = B.hh, ty = cy + hh * 0.42;
      g.strokeStyle = K.mix(crust, '#000000', 0.25); g.globalAlpha = 0.55; g.lineWidth = 2; g.lineCap = 'round';
      for (i = 1; i <= 5; i++) {
        var u = 0.12 + i * 0.128;
        var ox = cubic(CX - hw, CX - hw * 0.95, CX + hw * 0.95, CX + hw, u), oy = cubic(ty, cy - hh * 1.3, cy - hh * 1.3, ty, u);
        var ix = cubic(CX - hw, CX - hw * 0.4, CX + hw * 0.4, CX + hw, u), iy = cubic(ty, cy + hh * 0.08, cy + hh * 0.08, ty, u);
        g.beginPath(); g.moveTo(ox + (ix - ox) * 0.08, oy + (iy - oy) * 0.08); g.quadraticCurveTo((ox + ix) / 2 + (u - 0.5) * 14, (oy + iy) / 2 - 6, ix - (ix - ox) * 0.08, iy - (iy - oy) * 0.08); g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }
  function drawTop(g, k, x, y, r, sel, alpha) {
    var T = TOPS[k]; if (!T) return;
    g.save(); g.translate(x, y); g.rotate(r || 0); if (alpha != null) g.globalAlpha = alpha;
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5;
    var i, R;
    if (k === 'strawberry') {
      g.fillStyle = '#D92F47'; g.beginPath(); g.moveTo(0, 15); g.bezierCurveTo(-15, 4, -15, -13, -5, -14); g.quadraticCurveTo(0, -15, 0, -11); g.quadraticCurveTo(0, -15, 5, -14); g.bezierCurveTo(15, -13, 15, 4, 0, 15); g.fill();
      g.shadowColor = 'transparent'; g.fillStyle = '#F27C86'; g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-8, 2, -8, -8, -2, -8); g.quadraticCurveTo(0, -8, 0, -6); g.quadraticCurveTo(0, -8, 2, -8); g.bezierCurveTo(8, -8, 8, 2, 0, 9); g.fill();
      g.fillStyle = '#FBD9DC'; g.beginPath(); g.ellipse(0, -1, 1.6, 6, 0, 0, 6.2832); g.fill();
      g.fillStyle = '#F6E27A'; for (i = 0; i < 9; i++) { var a = -2.4 + i * 0.6; g.beginPath(); g.ellipse(Math.cos(a) * 10, Math.sin(a) * 10 + 2, 1, 0.6, a, 0, 6.2832); g.fill(); }
    } else if (k === 'blueberry') {
      var bg = g.createRadialGradient(-2.5, -2.5, 1, 0, 0, 9); bg.addColorStop(0, '#7C8BE0'); bg.addColorStop(1, '#2A2F78'); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 8.5, 0, 6.2832); g.fill();
      g.shadowColor = 'transparent'; g.strokeStyle = '#161A44'; g.lineWidth = 1.2; g.beginPath(); for (i = 0; i < 5; i++) { var aa = i * 1.2566; g.moveTo(0, 0); g.lineTo(Math.cos(aa) * 2.6, Math.sin(aa) * 2.6); } g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-3.5, -3.5, 2, 1.2, -0.7, 0, 6.2832); g.fill();
    } else if (k === 'banana') {
      g.fillStyle = '#F4E3A0'; g.beginPath(); g.arc(0, 0, 13, 0, 6.2832); g.fill();
      g.shadowColor = 'transparent'; g.strokeStyle = '#E2C977'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 11.5, 0, 6.2832); g.stroke();
      g.fillStyle = '#F9EDC2'; g.beginPath(); g.arc(0, 0, 6, 0, 6.2832); g.fill();
      g.fillStyle = '#8A6A3A'; for (i = 0; i < 3; i++) { var ab = i * 2.094 - 1.57; g.beginPath(); g.arc(Math.cos(ab) * 2.6, Math.sin(ab) * 2.6, 1, 0, 6.2832); g.fill(); }
    } else if (k === 'cheese') {
      g.fillStyle = '#F6C343'; g.beginPath(); g.moveTo(-17, -15); g.lineTo(17, -17); g.lineTo(16, 15); g.lineTo(-16, 17); g.closePath(); g.fill();
      g.shadowColor = 'transparent'; g.fillStyle = '#E1A928'; [[-7, -6, 3.2], [6, 3, 2.4], [-4, 8, 2], [9, -9, 1.8]].forEach(function (h) { g.beginPath(); g.arc(h[0], h[1], h[2], 0, 6.2832); g.fill(); });
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-15, -14, 30, 3);
    } else if (k === 'egg') {
      g.fillStyle = '#FBFAF3'; g.beginPath(); g.moveTo(-20, 2); g.bezierCurveTo(-22, -16, -2, -24, 8, -18); g.bezierCurveTo(22, -12, 24, 8, 14, 16); g.bezierCurveTo(4, 24, -16, 20, -20, 2); g.fill();
      g.shadowColor = 'transparent';
      var yg = g.createRadialGradient(-2, -3, 1, 0, 0, 9); yg.addColorStop(0, '#FFD36B'); yg.addColorStop(1, '#F29A16'); g.fillStyle = yg; g.beginPath(); g.arc(0, 0, 8.5, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-3, -3.5, 2.4, 1.4, -0.6, 0, 6.2832); g.fill();
    } else if (k === 'tomato') {
      g.fillStyle = '#D9402B'; g.beginPath(); g.arc(0, 0, 15, 0, 6.2832); g.fill();
      g.shadowColor = 'transparent'; g.fillStyle = '#EE6A4E'; g.beginPath(); g.arc(0, 0, 12.5, 0, 6.2832); g.fill();
      g.fillStyle = '#F7A285'; g.beginPath(); g.arc(0, 0, 3.4, 0, 6.2832); g.fill();
      for (i = 0; i < 4; i++) { var at = i * 1.5708 + 0.78; g.fillStyle = '#F38E6E'; g.beginPath(); g.ellipse(Math.cos(at) * 7.5, Math.sin(at) * 7.5, 4, 2.6, at, 0, 6.2832); g.fill(); g.fillStyle = '#F8E08A'; g.beginPath(); g.arc(Math.cos(at) * 7.5, Math.sin(at) * 7.5, 1, 0, 6.2832); g.fill(); }
    } else if (k === 'choco') {
      R = K.rng(7);
      for (i = 0; i < 6; i++) { var cx = (R() - 0.5) * 16, cy2 = (R() - 0.5) * 16; g.fillStyle = i % 2 ? '#3E1F12' : '#5A2E1A'; g.beginPath(); g.moveTo(cx, cy2 - 4); g.quadraticCurveTo(cx + 3.5, cy2 + 2, cx, cy2 + 3); g.quadraticCurveTo(cx - 3.5, cy2 + 2, cx, cy2 - 4); g.fill(); }
    }
    g.restore();
    if (sel) { g.save(); g.strokeStyle = '#8FF6FF'; g.lineWidth = 1.6; g.setLineDash([4, 3]); g.shadowColor = '#41E8FF'; g.shadowBlur = 6; g.beginPath(); g.arc(x, y, T.r + 6, 0, 6.2832); g.stroke(); g.restore(); }
  }
  function drawPlate(g, k) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 16; g.shadowOffsetY = 6;
    var cy = CY + 2, i;
    if (k === 'board' || !k) {
      var x = CX - 108, y = cy - 100, w = 216, h = 206, r = 20;
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
      var wg = g.createLinearGradient(x, y, x + w, y + h); wg.addColorStop(0, '#80522E'); wg.addColorStop(1, '#5B371E'); g.fillStyle = wg; g.fill();
      g.shadowColor = 'transparent'; g.save(); g.clip(); g.strokeStyle = 'rgba(40,20,8,.22)'; g.lineWidth = 1.2;
      for (i = 0; i < 12; i++) { g.beginPath(); g.moveTo(x, y + 10 + i * 17); g.bezierCurveTo(x + 70, y + 4 + i * 17, x + 140, y + 22 + i * 17, x + w, y + 12 + i * 17); g.stroke(); }
      g.restore(); g.fillStyle = '#1A1730'; g.beginPath(); g.arc(x + w - 18, y + 18, 6, 0, 6.2832); g.fill();
    } else if (k === 'white') {
      var pg = g.createRadialGradient(CX - 20, cy - 30, 10, CX, cy, 110); pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(1, '#D9DCE8'); g.fillStyle = pg; g.beginPath(); g.arc(CX, cy, 106, 0, 6.2832); g.fill();
      g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(40,50,90,.12)'; g.lineWidth = 2; g.beginPath(); g.arc(CX, cy, 84, 0, 6.2832); g.stroke();
    } else if (k === 'neon') {
      var ng = g.createRadialGradient(CX, cy, 20, CX, cy, 108); ng.addColorStop(0, '#22356B'); ng.addColorStop(1, '#121D42'); g.fillStyle = ng; g.beginPath(); g.arc(CX, cy, 106, 0, 6.2832); g.fill();
      g.shadowColor = '#41E8FF'; g.shadowBlur = 12; g.shadowOffsetY = 0; g.strokeStyle = 'rgba(65,232,255,.75)'; g.lineWidth = 2.5; g.beginPath(); g.arc(CX, cy, 104, 0, 6.2832); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = 'rgba(255,79,216,.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(CX, cy, 86, 0, 6.2832); g.stroke();
    } else if (k === 'pink') {
      g.fillStyle = '#F6D2E3'; g.beginPath();
      for (i = 0; i <= 240; i++) { var a = i / 240 * 6.2832, rr = 104 + Math.sin(a * 24) * 3.5; if (i) g.lineTo(CX + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(CX + rr, cy); }
      g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(255,79,216,.28)'; g.lineWidth = 2; g.beginPath(); g.arc(CX, cy, 86, 0, 6.2832); g.stroke();
    }
    g.restore();
  }
  function drawDeco(g, k, kind) {
    var B = BREADS[kind] || BREADS.white, cy = bcy(kind), R = K.rng(31), i;
    g.save(); g.clip(breadPath(kind, CX, cy, 1));
    if (k === 'sugar') { g.fillStyle = 'rgba(255,255,255,.85)'; for (i = 0; i < 260; i++) { var x = CX + (R() - 0.5) * B.hw * 2.1, y = cy + (R() - 0.5) * B.hh * 2.1; g.fillRect(x, y, 1.3, 1.3); } }
    if (k === 'syrup') { g.strokeStyle = 'rgba(196,120,30,.85)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(CX - B.hw, cy - B.hh * 0.6); for (i = 0; i < 6; i++) g.lineTo(CX - B.hw + (i + 1) * B.hw / 3, cy + (i % 2 ? -0.6 : 0.6) * B.hh * (0.7 - i * 0.05)); g.stroke(); g.strokeStyle = 'rgba(255,220,150,.5)'; g.lineWidth = 0.8; g.stroke(); }
    g.restore();
    if (k === 'mint') {
      [[CX + B.hw * 0.55, cy - B.hh * 0.62, -0.5], [CX + B.hw * 0.72, cy - B.hh * 0.45, 0.6]].forEach(function (p) {
        g.save(); g.translate(p[0], p[1]); g.rotate(p[2]); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 3;
        g.fillStyle = '#3FAE5C'; g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(9, -2, 0, 11); g.quadraticCurveTo(-9, -2, 0, -11); g.fill();
        g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(220,255,220,.6)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke(); g.restore();
      });
    }
  }
  var DRINK_COL = { 'cvs.water': '#CFE8F5', 'cvs.tea': '#B9C46A', 'cvs.coffee': '#3B2416', 'cvs.milktea': '#C9A27E', 'cvs.juice': '#F6B08A' };
  function drinkCol(id, H) {
    if (DRINK_COL[id]) return DRINK_COL[id];
    if (id && id.indexOf('drink.') === 0 && NM.drink && NM.drink.R && H) { var d = K.find(H, 'd', id); if (d && d.c) try { return NM.drink.R.color(d.c); } catch (e) {} }
    return '#D8B48A';
  }
  function drawCup(g, col) {
    var x = 318, y = 52; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.fillStyle = '#E9ECF6'; g.beginPath(); g.arc(x, y, 23, 0, 6.2832); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = '#E9ECF6'; g.beginPath(); g.ellipse(x + 25, y + 4, 7, 4.5, 0.4, 0, 6.2832); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x, y, 18, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(x - 6, y - 7, 6, 3, -0.5, 0, 6.2832); g.fill(); g.restore();
  }
  function drawJar(g, col) {
    var x = 322, y = 50; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.fillStyle = 'rgba(220,230,255,.35)'; g.beginPath(); g.arc(x, y, 24, 0, 6.2832); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = col; g.beginPath(); g.arc(x, y, 19, 0, 6.2832); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 23, 0, 6.2832); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(x - 7, y - 8, 7, 3.5, -0.6, 0, 6.2832); g.fill(); g.restore();
  }
  function drawKnife(g, x, y) {
    g.save(); g.translate(x, y); g.rotate(-0.75); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
    g.fillStyle = '#DDE3F2'; g.beginPath(); g.moveTo(-4, 0); g.lineTo(-4, -30); g.quadraticCurveTo(0, -40, 5, -30); g.lineTo(4, 0); g.closePath(); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = '#FF4FD8'; g.fillRect(-3.5, 0, 7, 30); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-2, -28, 1.4, 26); g.restore();
  }
  function bowlPos(i) { return { x: 30 + i * 50, y: 250, r: 20 }; }
  function drawGrill(g, on, ts, reduced) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
    var x = CX - 112, y = CY - 98, w = 224, h = 200;
    g.fillStyle = '#26243F'; g.beginPath(); g.moveTo(x + 16, y); g.arcTo(x + w, y, x + w, y + h, 16); g.arcTo(x + w, y + h, x, y + h, 16); g.arcTo(x, y + h, x, y, 16); g.arcTo(x, y, x + w, y, 16); g.closePath(); g.fill();
    g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(190,200,255,.18)'; g.lineWidth = 1.5; g.stroke();
    var glow = on ? (reduced ? 0.85 : 0.7 + 0.3 * Math.sin((ts || 0) / 180)) : 0;
    for (var i = 0; i < 6; i++) {
      var yy = y + 26 + i * 30;
      g.strokeStyle = on ? 'rgba(255,' + Math.round(110 + 60 * glow) + ',60,' + (0.55 + 0.4 * glow).toFixed(2) + ')' : 'rgba(120,120,150,.5)';
      g.lineWidth = 4; g.lineCap = 'round'; if (on) { g.shadowColor = 'rgba(255,120,40,.9)'; g.shadowBlur = 12 * glow; }
      g.beginPath(); g.moveTo(x + 18, yy); g.lineTo(x + w - 18, yy); g.stroke(); g.shadowColor = 'transparent';
    }
    g.restore();
  }

  // ===================== 烤吐司：遊戲本體 =====================
  var STEPS = ['麵包', '烘烤', '抹醬', '配料', '擺盤', '完成'];
  function open(o) {
    o = o || {};
    var H = o.H || W.NeonHost, UI = W.NeonUI, C = W.NeonCatalog;
    if (!H || !UI || !C || typeof document === 'undefined') return null;
    if (UI.isOpen() && o.stack !== true && document.querySelector('.nm-cv')) return null;
    K.restore(H);
    var snap = H.snap(), where = String(o.where || 'home'), home = where === 'home';
    var supply = o.supply === 'self' || o.supply === 'pay' || o.supply === 'shop' ? o.supply : home ? 'self' : o.order ? 'shop' : 'pay';
    var order = o.order && typeof o.order === 'object' ? o.order : null, spec = order && order.spec && typeof order.spec === 'object' ? order.spec : null;
    var makeMin = o.min != null ? K.clamp(Math.round(o.min), 0, 200) : MAKE_MIN;
    var reduced = K.reduced(), finished = null, doneCalled = false;
    var S = { step: 0, b: '', tg: 'golden', t: 0, baking: false, auto: false, ab: 0, s: '', cv: 0, as: 0, tp: [], sel: -1, pl: 'white', dc: '', dr: '', fav: false, preset: null, presetUsed: false };
    var G = K.shell({
      kick: 'NEON KITCHEN · 料理台', title: '烤吐司', order: order, orderSpec: orderSpecText(spec),
      sub: supply === 'self' ? '用背包裡的材料，完成時才會扣' : supply === 'pay' ? snap.distName + '・材料照當區物價付費，完成時才付' : '店家提供材料（照單製作）',
      onClose: function () { S.baking = false; if (!doneCalled) { doneCalled = true; var r = finished || { ok: false }; if (o.onDone) try { o.onDone(r); } catch (e) { console.warn('[新霓市小遊戲]', e); } } }
    });
    G.onPause = function () { if (S.baking) stopBake(); };
    var cvs = K.canvas(G, '料理台：俯視角的麵包'), g = cvs.ctx, cap = K.el('div', { class: 'nm-cap', 'aria-hidden': 'true' });
    G.stage.appendChild(cvs.el); G.stage.appendChild(cap);
    var inv = function (id) { return (snap.inv || {})[id] || 0; };
    var refreshSnap = function () { try { snap = H.snap(); } catch (e) {} };

    // —— 塗抹：遮罩畫布＋覆蓋率格子（只算麵包心裡面的格子，超出麵包不算）——
    var mask = document.createElement('canvas'); mask.width = 720; mask.height = 560; var mg = mask.getContext('2d');
    var spc = document.createElement('canvas'); spc.width = 720; spc.height = 560; var sg = spc.getContext('2d');
    var GN = 40, grid = null, gridIn = 0, gridBox = null, painted = 0;
    function buildGrid() {
      var B = BREADS[S.b] || BREADS.white, cy = bcy(S.b), x0 = CX - B.hw * 1.2, y0 = cy - B.hh * 1.35, w = B.hw * 2.4, h = B.hh * 2.6, path = crumbPath(S.b);
      var t = document.createElement('canvas').getContext('2d');
      grid = new Int8Array(GN * GN); gridIn = 0; gridBox = { x: x0, y: y0, w: w, h: h };
      for (var j = 0; j < GN; j++) for (var i = 0; i < GN; i++) { var x = x0 + (i + 0.5) * w / GN, y = y0 + (j + 0.5) * h / GN; if (t.isPointInPath(path, x, y)) { grid[j * GN + i] = 1; gridIn++; } }
      painted = 0;
    }
    function clearSpread() { mg.clearRect(0, 0, 720, 560); sg.clearRect(0, 0, 720, 560); if (grid) for (var i = 0; i < grid.length; i++) if (grid[i] === 2) grid[i] = 1; painted = 0; S.cv = 0; S.as = 0; }
    function recolor() {
      sg.clearRect(0, 0, 720, 560); if (!S.s) return;
      sg.globalCompositeOperation = 'source-over'; sg.drawImage(mask, 0, 0);
      sg.globalCompositeOperation = 'source-in'; sg.fillStyle = SPREADS[S.s].col; sg.fillRect(0, 0, 720, 560);
      sg.globalCompositeOperation = 'source-atop'; var lg = sg.createLinearGradient(0, 0, 720, 560); lg.addColorStop(0, 'rgba(255,255,255,.22)'); lg.addColorStop(0.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,.12)'); sg.fillStyle = lg; sg.fillRect(0, 0, 720, 560);
      sg.globalCompositeOperation = 'source-over';
    }
    var BRUSH = 13;
    function paintSeg(a, b) {
      mg.save(); mg.scale(2, 2); mg.strokeStyle = '#fff'; mg.fillStyle = '#fff'; mg.lineCap = 'round'; mg.lineJoin = 'round'; mg.lineWidth = BRUSH * 2;
      mg.beginPath(); mg.moveTo(a.x, a.y); mg.lineTo(b.x + 0.01, b.y); mg.stroke(); mg.restore();
      var d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / 3)), cw = gridBox.w / GN, ch = gridBox.h / GN;
      for (var s = 0; s <= n; s++) {
        var px = a.x + (b.x - a.x) * s / n, py = a.y + (b.y - a.y) * s / n;
        var i0 = Math.max(0, Math.floor((px - BRUSH - gridBox.x) / cw)), i1 = Math.min(GN - 1, Math.floor((px + BRUSH - gridBox.x) / cw));
        var j0 = Math.max(0, Math.floor((py - BRUSH - gridBox.y) / ch)), j1 = Math.min(GN - 1, Math.floor((py + BRUSH - gridBox.y) / ch));
        for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) { var k = j * GN + i; if (grid[k] !== 1) continue; var cx = gridBox.x + (i + 0.5) * cw, cy = gridBox.y + (j + 0.5) * ch; if ((cx - px) * (cx - px) + (cy - py) * (cy - py) <= BRUSH * BRUSH) { grid[k] = 2; painted++; } }
      }
      S.cv = gridIn ? painted / gridIn : 0;
    }
    function spreadEven() {
      mg.save(); mg.scale(2, 2); mg.fillStyle = '#fff'; mg.fill(crumbPath(S.b)); mg.restore();
      for (var i = 0; i < grid.length; i++) if (grid[i] === 1) { grid[i] = 2; painted++; }
      S.cv = 1; S.as = 1; recolor();
    }

    // —— 畫面 ——
    var dirty = false;
    function redraw() { if (dirty) return; dirty = true; G.raf('draw', function (ts) { dirty = false; draw(ts); }); }
    function draw(ts) {
      cvs.fit(); g.setTransform(cvs.sc, 0, 0, cvs.sc, 0, 0);
      K.counter(g);
      var st = S.step;
      if (st === 1) drawGrill(g, S.baking, ts, reduced);
      else if (st >= 4) drawPlate(g, S.pl);
      else drawPlate(g, 'board');
      if (!S.b) { g.fillStyle = '#A9B3D8'; g.font = '700 14px "Noto Sans TC",system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('先選一種麵包', CX, CY + 5); return; }
      drawBread(g, S.b, S.t, st !== 1);
      if (S.s && (painted || S.as)) { g.save(); g.clip(crumbPath(S.b)); g.globalAlpha = SPREADS[S.s].a; g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 3; g.drawImage(spc, 0, 0, 360, 280); g.restore(); }
      if (st >= 4 && S.dc) drawDeco(g, S.dc, S.b);
      S.tp.forEach(function (p, i) { if (drag && drag.kind === 'move' && drag.i === i) return; drawTop(g, p.k, p.x, p.y, p.r, st === 3 && i === S.sel); });
      if (st === 2) { drawJar(g, S.s ? SPREADS[S.s].col : '#3A3758'); if (painting && lastPt) drawKnife(g, lastPt.x, lastPt.y); else drawKnife(g, 300, 96); }
      if (st === 3) {
        TOP_ORDER.forEach(function (k, i) {
          var b = bowlPos(i), left = topLeft(k), ok = left > 0;
          g.save(); g.globalAlpha = ok ? 1 : 0.35; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
          var bg = g.createRadialGradient(b.x - 5, b.y - 6, 2, b.x, b.y, b.r); bg.addColorStop(0, '#3A356A'); bg.addColorStop(1, '#1C1838'); g.fillStyle = bg; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.2832); g.fill();
          g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(190,200,255,.35)'; g.lineWidth = 1.5; g.stroke(); g.restore();
          g.save(); g.globalAlpha = ok ? 1 : 0.35; g.translate(b.x, b.y); g.scale(0.62, 0.62); drawTop(g, k, 0, 0, 0.3); g.restore();
          g.save(); g.fillStyle = ok ? '#41E8FF' : '#6A6F92'; g.beginPath(); g.arc(b.x + 14, b.y - 14, 8, 0, 6.2832); g.fill(); g.fillStyle = '#0B0A1E'; g.font = '800 10px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(left > 9 ? '9+' : String(left), b.x + 14, b.y - 10.5); g.restore();
        });
        if (drag && drag.k) drawTop(g, drag.k, drag.x, drag.y, drag.r || 0, false, drag.inside ? 1 : 0.55);
      }
      if (st >= 4 && S.dr) drawCup(g, drinkCol(S.dr, H));
    }

    // —— 指標（滑鼠／觸控／筆）——
    var ptrs = {}, painting = false, lastPt = null, drag = null, rot = null;
    var testCtx = document.createElement('canvas').getContext('2d');
    function insideBread(x, y) { return S.b ? isIn(breadPath(S.b, CX, bcy(S.b), 1), x, y) : false; }
    function isIn(path, x, y) { return testCtx.isPointInPath(path, x, y); }
    function hitTop(x, y) { for (var i = S.tp.length - 1; i >= 0; i--) { var p = S.tp[i], r = TOPS[p.k].r + 5; if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) <= r * r) return i; } return -1; }
    function hitBowl(x, y) { for (var i = 0; i < TOP_ORDER.length; i++) { var b = bowlPos(i); if ((b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) <= (b.r + 4) * (b.r + 4)) return TOP_ORDER[i]; } return ''; }
    G.on(cvs.el, 'pointerdown', function (e) {
      var p = cvs.pt(e); ptrs[e.pointerId] = p;
      try { cvs.el.setPointerCapture(e.pointerId); } catch (x) {}
      var ids = Object.keys(ptrs);
      if (S.step === 2) {
        if (!S.s) { G.say('先在下面選一種醬料，再在麵包上塗抹。', 'bad'); return; }
        if (ids.length > 1) return;
        painting = true; lastPt = p; paintSeg(p, p); recolor(); updUnder(); redraw(); e.preventDefault();
      } else if (S.step === 3) {
        e.preventDefault();
        if (ids.length === 2 && S.sel >= 0) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; drag = null; rot = { a0: Math.atan2(b.y - a.y, b.x - a.x), r0: S.tp[S.sel].r }; return; }
        if (ids.length > 1) return;
        var hi = hitTop(p.x, p.y);
        if (hi >= 0) { S.sel = hi; var q = S.tp[hi]; drag = { kind: 'move', i: hi, k: q.k, x: q.x, y: q.y, r: q.r, ox: p.x - q.x, oy: p.y - q.y, x0: q.x, y0: q.y, inside: true, id: e.pointerId }; renderPanel(); redraw(); return; }
        var bk = hitBowl(p.x, p.y);
        if (bk) { if (topLeft(bk) <= 0) { G.say(missText('top.' + bk), 'bad'); return; } if (S.tp.length >= MAX_PIECES) { G.say('一片最多放 ' + MAX_PIECES + ' 個配料。', 'bad'); return; } drag = { kind: 'new', k: bk, x: p.x, y: p.y, r: 0, ox: 0, oy: 0, inside: false, id: e.pointerId }; redraw(); return; }
        if (S.sel >= 0) { S.sel = -1; renderPanel(); redraw(); }
      }
    });
    G.on(cvs.el, 'pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      var p = cvs.pt(e); ptrs[e.pointerId] = p;
      if (S.step === 2 && painting && lastPt) { paintSeg(lastPt, p); lastPt = p; recolor(); updUnder(); redraw(); }
      else if (S.step === 3) {
        if (rot && S.sel >= 0) { var ids = Object.keys(ptrs); if (ids.length >= 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; S.tp[S.sel].r = rot.r0 + Math.atan2(b.y - a.y, b.x - a.x) - rot.a0; redraw(); } return; }
        if (drag && drag.id === e.pointerId) { drag.x = p.x - drag.ox; drag.y = p.y - drag.oy; drag.inside = insideBread(drag.x, drag.y); redraw(); }
      }
    });
    function up(e) {
      if (!ptrs[e.pointerId]) return; delete ptrs[e.pointerId];
      if (S.step === 2 && painting) { painting = false; lastPt = null; updUnder(); redraw(); return; }
      if (S.step === 3) {
        if (rot) { if (!Object.keys(ptrs).length) rot = null; return; }
        if (drag && drag.id === e.pointerId) {
          var d = drag; drag = null;
          if (d.kind === 'new') {
            if (d.inside) { S.tp.push({ k: d.k, x: d.x, y: d.y, r: 0 }); S.sel = S.tp.length - 1; G.say('放好了：' + C.name('top.' + d.k) + '。可以再拖曳移動。', 'ok'); }
            else G.say('要放在麵包上才算喔。', 'bad');
          } else {
            var q = S.tp[d.i];
            if (q) { if (d.inside) { q.x = d.x; q.y = d.y; } else { q.x = d.x0; q.y = d.y0; G.say('配料要留在麵包上，已經放回原位。', 'bad'); } }
          }
          renderPanel(); redraw();
        }
      }
    }
    G.on(cvs.el, 'pointerup', up); G.on(cvs.el, 'pointercancel', up);
    G.on(W, 'resize', function () { redraw(); });

    // —— 材料與價錢 ——
    function missText(id) { return '缺少材料：' + C.name(id) + '（可以去便利商店買）'; }
    function have(id) { return supply === 'self' ? inv(id) : 99; }
    function topLeft(k) { var used = S.tp.filter(function (p) { return p.k === k; }).length; return Math.max(0, have('top.' + k) - used); }
    function matSub(id) { return supply === 'self' ? '背包 ×' + inv(id) : supply === 'pay' ? C.price(id, snap.dist) + ' NC' : '店家提供'; }
    function optDis(id) { return supply === 'self' && inv(id) <= 0; }

    // —— 烘烤 ——
    var gauge = null;
    function startBake(auto) {
      if (S.baking) return;
      if (S.t >= DONE_MAX - 0.001) { G.say('這片已經烤焦了，按「重新烤一片」再試一次。', 'bad'); return; }
      S.baking = true; S.auto = !!auto; S.ab = auto ? 1 : 0; S.last = 0; G.say(auto ? '自動烘烤中，會停在「' + tierName(S.tg) + '」。' : '烘烤中……看顏色，覺得剛好就按「取出」。');
      if (auto && reduced) { S.t = TARGET[S.tg]; stopBake(true); return; }
      renderPanel(); G.raf('bake', bakeLoop);
    }
    function stopBake(autoDone) {
      if (!S.baking) return; S.baking = false; S.auto = false;
      var tr = tierOf(S.t);
      if (tr === 'burnt') G.say('烤焦了……可以按「重新烤一片」再試一次，或是就這樣吃。', 'bad');
      else G.say((autoDone ? '自動烤好了：' : '取出了：') + tierName(tr) + '。' + (S.ab ? '' : '烘烤分數 ' + bakeScore(S) + '／40'), tr === S.tg ? 'ok' : '');
      renderPanel(); updUnder(); redraw();
    }
    function bakeLoop(ts) {
      if (!S.baking) return;
      var dt = S.last ? Math.min(0.1, (ts - S.last) / 1000) : 0; S.last = ts;
      S.t += (S.auto ? 0.34 : 0.105) * dt;
      if (S.auto && S.t >= TARGET[S.tg]) { S.t = TARGET[S.tg]; stopBake(true); return; }
      if (S.t >= DONE_MAX) { S.t = DONE_MAX; stopBake(); return; }
      updUnder(); draw(ts);
      G.raf('bake', bakeLoop);
    }

    // —— 配料：點選放置的位置（麵包心裡、避開別的配料）——
    function autoSpot(k) {
      var B = BREADS[S.b] || BREADS.white, cy = bcy(S.b), path = crumbPath(S.b), best = null, bd = -1;
      for (var a = 0; a < 160; a++) {
        var ang = a * 2.39996, rr = Math.sqrt(a / 160) * Math.min(B.hw, B.hh) * 0.95, x = CX + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr * (B.hh / B.hw);
        if (!isIn(path, x, y)) continue;
        var md = 999; S.tp.forEach(function (p) { md = Math.min(md, Math.hypot(p.x - x, p.y - y) - TOPS[p.k].r); });
        if (md - TOPS[k].r > 2) return { x: x, y: y };
        if (md > bd) { bd = md; best = { x: x, y: y }; }
      }
      return best || { x: CX, y: cy };
    }
    function addTop(k) {
      if (S.tp.length >= MAX_PIECES) { G.say('一片最多放 ' + MAX_PIECES + ' 個配料。', 'bad'); return false; }
      if (topLeft(k) <= 0) { G.say(missText('top.' + k), 'bad'); return false; }
      var s = autoSpot(k); S.tp.push({ k: k, x: s.x, y: s.y, r: (S.tp.length * 0.7) % 6.28 }); S.sel = S.tp.length - 1;
      return true;
    }

    // —— 每一步的面板 ——
    function updUnder() {
      if (S.step === 1 && gauge) {
        var pos = function (t) { return (K.clamp(t / DONE_MAX, 0, 1) * 100).toFixed(1) + '%'; };
        gauge.nd.style.left = pos(S.t); gauge.tg.style.left = pos(TARGET[S.tg]);
        gauge.bar.setAttribute('aria-valuenow', String(Math.round(S.t * 100))); gauge.bar.setAttribute('data-done', S.t.toFixed(3));
        gauge.now.textContent = S.t < 0.03 ? '還沒烤' : tierName(tierOf(S.t)) + ' · ' + Math.round(S.t * 100) + '%';
      }
      if (S.step === 2 && gauge) {
        var pc = Math.round(S.cv * 100); gauge.fl.style.width = pc + '%'; gauge.bar.setAttribute('aria-valuenow', String(pc)); gauge.bar.setAttribute('data-cv', S.cv.toFixed(3));
        gauge.now.textContent = S.s ? pc + '%' + (S.as ? '（均勻抹開）' : '') : '—';
      }
    }
    function gaugeDone() {
      var stops = [[0, (BREADS[S.b] || BREADS.white).raw]].concat(DSTOPS).filter(function (s) { return s[0] <= DONE_MAX; }).map(function (s) { return s[1] + ' ' + (s[0] / DONE_MAX * 100).toFixed(0) + '%'; });
      var bar = K.el('div', { class: 'nm-gauge', role: 'meter', 'aria-label': '烘烤程度', 'aria-valuemin': '0', 'aria-valuemax': '112', style: { background: 'linear-gradient(90deg,' + stops.join(',') + ')' } });
      var tg = K.el('i', { class: 'tg', 'aria-hidden': 'true' }), nd = K.el('i', { class: 'nd', 'aria-hidden': 'true' }); bar.appendChild(tg); bar.appendChild(nd);
      var now = K.el('b'), read = K.el('div', { class: 'nm-read' }, [K.el('span', {}, ['現在：', now]), K.el('span', { text: '目標：' + tierName(S.tg) })]);
      gauge = { bar: bar, tg: tg, nd: nd, now: now };
      G.under.appendChild(bar); G.under.appendChild(read); updUnder();
    }
    function gaugeCover() {
      var bar = K.el('div', { class: 'nm-gauge plain', role: 'meter', 'aria-label': '塗抹覆蓋率', 'aria-valuemin': '0', 'aria-valuemax': '100' }), fl = K.el('i', { class: 'fl', 'aria-hidden': 'true' }); bar.appendChild(fl);
      var now = K.el('b'); gauge = { bar: bar, fl: fl, now: now };
      G.under.appendChild(bar); G.under.appendChild(K.el('div', { class: 'nm-read' }, [K.el('span', {}, ['塗抹覆蓋：', now]), K.el('span', { text: '抹到七成以上最好吃' })]));
      updUnder();
    }
    function caption(t) { cap.textContent = t || ''; }
    function renderPanel() {
      var P = G.panel, st = S.step; P.textContent = ''; G.under.textContent = ''; gauge = null;
      G.stage.className = 'nm-stage' + (st === 2 ? ' paint' : st === 3 ? ' grab' : ''); G.small(st === 5);
      if (st < 5) G.step(st, STEPS.length, STEPS[st]);
      if (st === 0) panelBread(P);
      else if (st === 1) panelBake(P);
      else if (st === 2) panelSpread(P);
      else if (st === 3) panelTops(P);
      else if (st === 4) panelPlate(P);
      else if (st === 5) panelFinish(P);
      navState();
    }
    function navState() {
      var st = S.step;
      if (finished) { G.nav(null, true, '完成'); return; }
      if (st === 0) G.nav(null, !!S.b, '下一步 ›');
      else if (st === 1) G.nav(!S.baking, !S.baking && S.t >= 0.03, '下一步 ›');
      else if (st < 5) G.nav(true, true, '下一步 ›');
      else G.nav(true, null);
    }
    function panelBread(P) {
      caption('');
      P.appendChild(K.sec('選麵包'));
      P.appendChild(K.opts(BREAD_ORDER.map(function (k) {
        var id = 'bread.' + k; return K.opt({ k: id, title: C.name(id), sub: matSub(id), on: S.b === k, dis: optDis(id), why: '缺少材料', run: function () { pickBread(k); } });
      })));
      if (supply === 'self') P.appendChild(UI.note('沒有的材料要先去便利商店買；完成時每片麵包、每種醬料、每個配料各扣 1 份。'));
      // 背包裡做好的吐司：可以直接吃
      var mine = Object.keys(snap.inv || {}).filter(function (id) { return id.indexOf('toast.') === 0 && C.get(id); });
      if (mine.length) {
        P.appendChild(K.sec('背包裡的吐司'));
        mine.slice(0, 6).forEach(function (id) {
          var it = C.get(id), u = K.cleanUse(it.use), b = UI.btn('吃掉一份', function () { eatOwn(id, u, b); });
          b.setAttribute('data-eat', id);
          P.appendChild(K.el('div', { class: 'nui-row', style: { cursor: 'default' } }, [K.el('span', { class: 'rt' }, [K.el('b', { text: it.n + ' ×' + snap.inv[id] }), K.el('span', { text: fxText(u) })]), b]));
        });
      }
      if (!order) P.appendChild(K.favSection({ H: H, kind: 't', snap: snap, label: '收藏的食譜', unit: '食譜', useSub: '照這份食譜再做一次（抹醬和擺放還是要自己來）', onUse: usePreset, say: G.say, onChange: function () { refreshSnap(); renderPanel(); } }));
    }
    function fxText(u) { var a = []; if (u.food) a.push('飽食 ' + (u.food > 0 ? '+' : '') + u.food); if (u.mood) a.push('心情 ' + (u.mood > 0 ? '+' : '') + u.mood); if (u.en) a.push('精力 ' + (u.en > 0 ? '+' : '') + u.en); return a.join('・'); }
    function eatOwn(id, u, b) {
      var fx = Object.assign({ inv: {} }, u); fx.inv[id] = -1;
      var r = H.apply(fx, 'mini');
      if (!r.ok) { G.say(r.err || '沒辦法吃', 'bad'); b.disabled = false; return; }
      G.say('吃掉了「' + C.name(id) + '」。' + fxText(u), 'ok'); H.log('你吃掉了自己做的「' + C.name(id) + '」。', 'act');
      refreshSnap(); renderPanel();
    }
    function usePreset(c) {
      if (!c || !BREADS[c.b]) return;
      if (optDis('bread.' + c.b)) { G.say(missText('bread.' + c.b), 'bad'); return; }
      pickBread(c.b, true); S.tg = TARGET[c.tg] ? c.tg : 'golden'; if (c.s && SPREADS[c.s] && !optDis('spread.' + c.s)) S.s = c.s;
      S.pl = c.pl || 'white'; S.dc = c.dc || ''; S.preset = c; S.presetUsed = false;
      G.say('套用了食譜：' + (c.nm || '') + '。接著烤到「' + tierName(S.tg) + '」。', 'ok');
      go(1);
    }
    function pickBread(k, keep) {
      if (S.b === k && !keep) { renderPanel(); redraw(); return; }
      var had = S.t > 0 || S.tp.length || painted;
      S.b = k; S.t = 0; S.ab = 0; S.tp = []; S.sel = -1; if (!keep) S.preset = null;
      buildGrid(); clearSpread(); recolor();
      if (had) G.say('換了麵包，烘烤、抹醬和配料要重新來。'); else G.say('');
      renderPanel(); redraw();
    }
    function panelBake(P) {
      caption(S.baking ? '' : S.t < 0.03 ? '按「開始烘烤」，顏色會慢慢變深' : '');
      gaugeDone();
      P.appendChild(K.sec('想要烤到'));
      P.appendChild(K.opts(['light', 'golden', 'dark'].map(function (k) { return K.opt({ k: 'done.' + k, title: tierName(k), sub: k === 'golden' ? '大部分人喜歡' : k === 'light' ? '軟一點' : '香脆一點', on: S.tg === k, dis: S.baking, why: '烘烤中', run: function () { S.tg = k; if (!S.baking && S.t >= 0.03 && !S.ab) G.say('目標改成「' + tierName(k) + '」。'); renderPanel(); } }); })));
      var tools = K.el('div', { class: 'nm-tools' });
      if (S.baking) { var stop = UI.btn('取出', function () { stopBake(); }, { primary: true }); stop.setAttribute('data-bake', 'stop'); tools.appendChild(stop); }
      else if (S.t < 0.03) {
        var go1 = UI.btn('開始烘烤', function () { startBake(false); }, { primary: true }); go1.setAttribute('data-bake', 'start'); tools.appendChild(go1);
        var au = UI.btn('自動烤到剛好', function () { startBake(true); }, {}); au.setAttribute('data-bake', 'auto'); tools.appendChild(au);
      } else {
        if (S.t < DONE_MAX - 0.001) { var more = UI.btn('再烤一下', function () { startBake(false); }, {}); more.setAttribute('data-bake', 'more'); tools.appendChild(more); }
        var re = UI.btn('重新烤一片', function () { S.t = 0; S.ab = 0; clearSpread(); recolor(); S.tp = []; S.sel = -1; G.say('換上一片新的。'); renderPanel(); redraw(); }, {}); re.setAttribute('data-bake', 'reset'); tools.appendChild(re);
      }
      P.appendChild(tools);
      P.appendChild(UI.note('「自動烤到剛好」給不方便操作的人：一定烤到目標，但分數比自己抓到剛好略低。'));
    }
    function panelSpread(P) {
      caption(S.s ? (painted ? '' : '用手指或滑鼠在麵包上來回塗抹') : '先選一種醬料');
      gaugeCover();
      P.appendChild(K.sec('選醬料（一片一種）'));
      var list = [K.opt({ k: 'spread.none', title: '不抹醬', sub: '原味也很好', on: !S.s, run: function () { S.s = ''; clearSpread(); recolor(); renderPanel(); redraw(); } })];
      SPREAD_ORDER.forEach(function (k) { var id = 'spread.' + k; list.push(K.opt({ k: id, title: C.name(id), sub: matSub(id), sw: SPREADS[k].col, on: S.s === k, dis: optDis(id), why: '缺少材料', run: function () { var ch = S.s && S.s !== k && painted; S.s = k; recolor(); if (ch) G.say('換成' + C.name(id) + '。'); renderPanel(); redraw(); } })); });
      P.appendChild(K.opts(list));
      var tools = K.el('div', { class: 'nm-tools' });
      var ev = UI.btn('均勻抹開', function () { if (!S.s) return; spreadEven(); G.say('幫你均勻抹開了（分數比自己抹略低）。', 'ok'); renderPanel(); redraw(); }, { once: false, dis: !S.s, why: '先選醬料' }); ev.setAttribute('data-spread', 'even'); tools.appendChild(ev);
      var cl = UI.btn('清掉重抹', function () { clearSpread(); recolor(); G.say('清乾淨了。'); renderPanel(); redraw(); }, { once: false, dis: !painted }); cl.setAttribute('data-spread', 'clear'); tools.appendChild(cl);
      P.appendChild(tools);
      P.appendChild(UI.note('只算抹在麵包上的部分；超出麵包的不算。「均勻抹開」給不方便拖曳的人用。'));
    }
    function panelTops(P) {
      if (S.preset && !S.presetUsed) {
        S.presetUsed = true; var miss = [];
        Object.keys(S.preset.tp || {}).forEach(function (k) { for (var i = 0; i < (S.preset.tp[k] | 0) && i < MAX_PIECES; i++) if (!TOPS[k] || !addTop(k)) { miss.push(k); break; } });
        S.sel = -1; if (miss.length) G.say('食譜裡有些配料不夠，先放了有的。', 'bad');
      }
      caption(S.tp.length ? '' : '把下面碗裡的配料拖到麵包上，或點下面的按鈕');
      P.appendChild(K.el('div', { class: 'nm-read', style: { margin: '2px 2px 0' } }, [K.el('span', {}, ['已放 ', K.el('b', { text: S.tp.length + '／' + MAX_PIECES }), ' 個']), K.el('span', { text: '拖曳移動・兩指旋轉' })]));
      P.appendChild(K.sec('點一下放到麵包上'));
      P.appendChild(K.opts(TOP_ORDER.map(function (k) { var id = 'top.' + k, left = topLeft(k); return K.opt({ k: id, title: '＋' + C.name(id), sub: supply === 'self' ? '剩 ' + left + ' 個' : matSub(id), dis: left <= 0 || S.tp.length >= MAX_PIECES, why: left <= 0 ? '缺少材料' : '放滿了', run: function () { if (addTop(k)) G.say('放好了：' + C.name(id) + '。', 'ok'); renderPanel(); redraw(); } }); })));
      var sel = S.tp[S.sel], tools = K.el('div', { class: 'nm-tools' });
      var rl = UI.btn('↺ 左轉', function () { if (S.tp[S.sel]) { S.tp[S.sel].r -= 0.4; redraw(); } }, { once: false, dis: !sel }); rl.setAttribute('data-top', 'rotl');
      var rr = UI.btn('↻ 右轉', function () { if (S.tp[S.sel]) { S.tp[S.sel].r += 0.4; redraw(); } }, { once: false, dis: !sel }); rr.setAttribute('data-top', 'rotr');
      var del = UI.btn('拿掉', function () { if (S.tp[S.sel]) { var k = S.tp[S.sel].k; S.tp.splice(S.sel, 1); S.sel = -1; G.say('拿掉了：' + C.name('top.' + k) + '。'); renderPanel(); redraw(); } }, { once: false, dis: !sel }); del.setAttribute('data-top', 'del');
      tools.appendChild(rl); tools.appendChild(rr); tools.appendChild(del);
      P.appendChild(K.sec(sel ? '選中的：' + C.name('top.' + sel.k) : '點一下麵包上的配料可以選它'));
      P.appendChild(tools);
    }
    function panelPlate(P) {
      caption('');
      P.appendChild(K.sec('盤子'));
      P.appendChild(K.opts(PLATES.map(function (p) { return K.opt({ k: 'plate.' + p[0], title: p[1], on: S.pl === p[0], run: function () { S.pl = p[0]; renderPanel(); redraw(); } }); })));
      P.appendChild(K.sec('裝飾'));
      P.appendChild(K.opts(DECOS.map(function (p) { return K.opt({ k: 'deco.' + (p[0] || 'none'), title: p[1], on: S.dc === p[0], run: function () { S.dc = p[0]; renderPanel(); redraw(); } }); })));
      P.appendChild(K.sec('搭配飲品（可不選，背包裡的）'));
      var drinks = Object.keys(snap.inv || {}).filter(function (id) { var it = C.get(id); return it && it.cat === '飲料' && snap.inv[id] > 0; });
      var dl = [K.opt({ k: 'drink.none', title: '不搭配', on: !S.dr, run: function () { S.dr = ''; renderPanel(); redraw(); } })];
      drinks.slice(0, 11).forEach(function (id) { dl.push(K.opt({ k: id, title: C.name(id), sub: '背包 ×' + snap.inv[id], sw: drinkCol(id, H), on: S.dr === id, run: function () { S.dr = id; renderPanel(); redraw(); } })); });
      P.appendChild(K.opts(dl));
      if (!drinks.length) P.appendChild(UI.note('背包裡沒有飲料；可以去便利商店買，或用飲料機自己調一杯。'));
      else P.appendChild(UI.note('搭配的飲品只有選「立刻吃」時才會一起喝掉。'));
    }
    // —— 完成 ——
    function comp() { return { b: S.b, t: S.t, tg: S.tg, ab: S.ab, s: S.s, cv: S.cv, as: S.as, tp: S.tp.slice(), pl: S.pl, dc: S.dc, dr: S.dr }; }
    function summary() {
      var c = comp(), sc = toastScore(c), m = toastMatch(c, spec), star = sc.star;
      var total = m ? Math.round(sc.total * 0.5 + m.ratio * 50) : sc.total;
      return { c: c, sc: sc, m: m, star: star, total: total, name: toastName(c, star), id: toastId(c, star), use: toastUse(c, star), mats: toastMats(c), price: toastPrice(c, star) };
    }
    var from = home ? '自己的料理台' : (snap.locName || snap.distName || '店裡');
    function fxFor(R, act) { return toastFx(R.c, { supply: supply, act: act, min: makeMin, dist: snap.dist, fav: S.fav, from: from, dr: S.dr ? { id: S.dr, use: (C.get(S.dr) || {}).use } : null }); }
    function recipeItem(R) { return toastFx(R.c, { supply: 'shop', act: 'deliver', min: 0, fav: true, from: from }).items[0]; }
    function hasRecipe(R) { return (snap.items || []).some(function (x) { return x.id === 'recipe.' + R.id; }); }
    function panelFinish(P) {
      caption(''); var R = summary();
      G.step(5, STEPS.length, STEPS[5]);
      P.appendChild(K.el('div', { class: 'nm-big', 'data-name': R.name, text: R.name }));
      P.appendChild(K.el('div', { class: 'nm-score' }, [K.el('b', { text: String(R.total) }), K.el('span', { text: '分' + (R.star ? '・招牌等級' : '') + '・吃下去 ' + fxText(R.use) })]));
      P.appendChild(UI.bar(R.total));
      if (R.m) P.appendChild(K.cmpLine(R.m));
      var already = hasRecipe(R), full = !already && K.favFull(snap, 't');
      if (full) S.fav = false;
      var fav = K.opt({ k: 'fav', title: already ? '已收藏這份食譜' : S.fav ? '✓ 同時收藏食譜' : '同時收藏食譜', sub: already ? '在收藏裡' : '放進收藏，之後可以照著做（最多 ' + K.FAVCAP + ' 份）', on: S.fav || already, dis: already || full, why: already ? '在收藏裡' : K.FULLWHY, run: function () { S.fav = !S.fav; renderPanel(); } });
      P.appendChild(K.el('div', { style: { marginTop: '12px' } }, [fav]));
      var acts = K.el('div', { class: 'nm-acts' }), list = [];
      if (order) list.push(['deliver', '交給客人', true]);
      if (supply !== 'shop') { list.push(['eat', '立刻吃掉' + (S.dr ? '（配' + C.name(S.dr) + '）' : ''), !order]); list.push(['bag', '放進背包', false]); }
      list.forEach(function (a) {
        var ck = H.check(fxFor(R, a[0]));
        var b = UI.btn(a[1], function () { finish(a[0], b); }, { primary: a[2], dis: !ck.ok, why: ck.err });
        b.setAttribute('data-act', a[0]); acts.appendChild(b);
      });
      P.appendChild(acts);
      var matTxt = R.mats.map(function (m) { return C.name(m[0]) + ' ×' + m[1]; }).join('、');
      P.appendChild(UI.note(supply === 'self' ? '完成時會用掉：' + matTxt + '；花 ' + makeMin + ' 分鐘' : supply === 'pay' ? '材料費 ' + matsCost(R.mats, snap.dist) + ' NC（' + matTxt + '，照' + snap.distName + '物價）' : '材料由店家提供：' + matTxt));
      if (R.m) { P.appendChild(K.sec('對單')); P.appendChild(K.cmpTable(R.m)); }
      P.appendChild(K.sec('分數'));
      P.appendChild(UI.kv([['烘烤', R.sc.bake + '／40（' + tierName(tierOf(S.t)) + (S.ab ? '・自動' : '') + '）'], ['抹醬', R.sc.spread + '／25' + (S.as ? '（均勻抹開）' : spreadUsed(R.c) ? '（覆蓋 ' + Math.round(S.cv * 100) + '%）' : '')], ['配料', R.sc.top + '／20（' + S.tp.length + ' 個）'], ['擺盤', R.sc.plate + '／15']]));
    }
    function finish(act, b) {
      if (finished) return;
      var R = summary(), fx = fxFor(R, act);
      var def = { i: R.id, n: R.name, p: R.price, u: R.use, c: { b: S.b, tg: S.tg, s: spreadUsed(R.c) ? S.s : '', tp: topCounts(S.tp), pl: S.pl, dc: S.dc, nm: R.name }, a: snap.day, f: S.fav ? 1 : 0 };
      K.reg(def);
      var r = H.apply(fx, 'mini');
      if (!r.ok) { G.say(r.err || '沒辦法完成', 'bad'); b.disabled = false; return; }
      K.remember(H, 't', def);
      refreshSnap();
      finished = { ok: true, id: R.id, name: R.name, score: R.total, match: R.m ? R.m.match : null, action: act, recipe: S.fav };
      G.done = true;
      var verb = act === 'eat' ? '吃掉了' : act === 'bag' ? '放進背包：' : '交給客人：';
      H.log('你做了一份「' + R.name + '」，' + (act === 'eat' ? '當場吃掉了。' : act === 'bag' ? '放進背包。' : '交給客人。'), 'act');
      showResult(R, act, verb);
    }
    function showResult(R, act, verb) {
      var P = G.panel; P.textContent = ''; G.under.textContent = ''; G.say(''); G.small(true);
      G.stepsEl.style.display = 'none';
      P.appendChild(K.el('div', { class: 'nui-k', text: 'COMPLETE', style: { marginTop: '6px' } }));
      P.appendChild(K.el('div', { class: 'nm-big', 'data-name': R.name, text: verb + (act === 'eat' ? '「' + R.name + '」' : R.name + ' ×1') }));
      P.appendChild(K.el('div', { class: 'nm-score' }, [K.el('b', { text: String(R.total) }), K.el('span', { text: '分' + (R.m ? (R.m.match ? '・完全照單' : '・和客人的單不太一樣') : '') })]));
      if (act === 'eat') P.appendChild(UI.p(fxText(R.use) + (S.dr ? '（還配了' + C.name(S.dr) + '）' : '')));
      else if (act === 'bag') P.appendChild(UI.p('想吃的時候，可以在背包或料理台的「背包裡的吐司」吃掉。'));
      var box = K.el('div', { class: 'nm-acts' });
      if (!hasRecipe(R)) {
        var fFull = K.favFull(snap, 't');
        var fb = UI.btn('收藏這份食譜', function () {
          if (K.favFull(snap, 't')) { G.say(K.FULLWHY, 'bad'); return; }
          var rr = H.apply({ items: [recipeItem(R)] }, 'mini');
          if (!rr.ok) { G.say(rr.err, 'bad'); fb.disabled = false; return; }
          K.setFav(H, 't', R.id); refreshSnap(); finished.recipe = true; fb.textContent = '已收藏食譜'; G.say('收藏好了，之後可以在料理台「照這份食譜再做一次」。', 'ok');
        }, { dis: fFull, why: K.FULLWHY }); fb.setAttribute('data-act', 'fav'); box.appendChild(fb);
      } else box.appendChild(UI.note('這份食譜已經在收藏裡。'));
      P.appendChild(box);
      G.onNext = function () { G.close(); };
      navState(); G.scrollTop(); redraw();
    }
    function go(st) {
      if (S.baking) stopBake();
      S.step = st; if (st !== 3) S.sel = -1; drag = null; rot = null; painting = false; lastPt = null; ptrs = {};
      renderPanel(); redraw(); G.scrollTop();
    }
    G.onNext = function () {
      if (finished) { G.close(); return; }
      if (S.step === 0 && !S.b) { G.say('先選一種麵包。', 'bad'); return; }
      if (S.step === 1 && S.t < 0.03) { G.say('先把麵包烤一烤。', 'bad'); return; }
      G.say(''); if (S.step < 5) go(S.step + 1);
    };
    G.onBack = function () { if (finished) return; G.say(''); if (S.step > 0) go(S.step - 1); };
    renderPanel(); redraw();
    return { close: function () { G.done = true; G.h.close('all'); }, state: S };
  }

  NM.toast = {
    v: 1,
    open: open,
    // 給測試和別的模組用的純函式（不碰畫面）
    R: {
      BREADS: BREADS, BREAD_ORDER: BREAD_ORDER, SPREADS: SPREADS, SPREAD_ORDER: SPREAD_ORDER, TOPS: TOPS, TOP_ORDER: TOP_ORDER, PLATES: PLATES, DECOS: DECOS,
      TIERS: TIERS, TARGET: TARGET, MAX_PIECES: MAX_PIECES, STAR: STAR, MAKE_MIN: MAKE_MIN,
      tierOf: tierOf, fx: toastFx, score: toastScore, name: toastName, id: toastId, use: toastUse, price: toastPrice, mats: toastMats, cost: matsCost, match: toastMatch, note: toastNote, spreadUsed: spreadUsed
    }
  };
})();
