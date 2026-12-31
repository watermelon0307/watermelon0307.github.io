/* 日程小組件（os/agenda-widget.js；由 os/Home.dc.html 載入）
   Home controls placement. An older cached Home still mounts the script directly.
   內容讀 GET /api/core/widgets 的 agenda（未來七天的計畫、提醒、紀念日、已參加的活動；待辦另有權限，不混進來）。
   授權沿用小組件看板那一套（yw-widgets.js）：每台裝置、每個桌面、使用者自己按過同意才讀得到內容，
   沒同意時這裡只有「允許顯示行程」；同意後隨時能在編輯這個小組件的面板，或 我的 › 桌面與捷徑 › 桌面小組件 的盾牌關掉。
   主畫面沒有放這個小組件時，一次都不讀。 */
(function () {
  'use strict';
  var API = '/api/core/widgets', W = null, model = null, err = '', busy = false, turn = 0, t = 0, beat = 0, seen = true, started = false;
  var WD = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
  var CSS = '.wag{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;color:var(--wi,#27313D);font-family:var(--wf,inherit)}' +
    '.wag-in{position:absolute;inset:0;box-sizing:border-box;padding:14px 15px;display:flex;flex-direction:column;min-width:0}' +
    '.wag b{font-weight:600}.wag small,.wag time{font-size:12px;line-height:1.35;color:var(--ws,#5D6B7B)}.wag time{flex:none;font-variant-numeric:tabular-nums}' +
    '.wag .k{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12.5px;line-height:1.3;color:var(--ws,#5D6B7B)}.wag .k b{color:var(--wi,#27313D);font-size:14px}' +
    '.wag .cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}' +
    // 小：下一件
    '.wag .nx{margin-top:auto;display:flex;align-items:baseline;gap:7px}.wag .nx b{font-size:30px;line-height:1;font-weight:400;letter-spacing:.01em;font-variant-numeric:tabular-nums}.wag .nx b.w{font-size:23px;line-height:1.3}' +
    '.wag .nt{margin-top:7px;font-size:13.5px;line-height:1.38;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.wag .mo{margin-top:4px}' +
    // 中：左日期、右清單
    '.wag .mid{flex:1;min-height:0;display:flex;gap:15px;align-items:stretch}.wag .day{width:64px;flex:none;display:flex;flex-direction:column;justify-content:center;padding-right:15px;border-right:1px solid var(--wl,rgba(60,84,110,.16))}' +
    '.wag .day b{font-size:42px;line-height:1.05;font-weight:300;font-variant-numeric:tabular-nums}.wag ul{list-style:none;margin:0;padding:0;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}' +
    '.wag li{display:flex;align-items:center;gap:9px;min-height:38px;min-width:0}.wag li+li{border-top:1px solid var(--wl,rgba(60,84,110,.1))}.wag li>i{width:3px;height:16px;border-radius:2px;flex:none;background:var(--wa,#557DA6);opacity:.38}.wag li:first-child>i{opacity:1}' +
    '.wag li>span{flex:1;font-size:14px;line-height:1.35}' +
    // 大：日期列＋四件，標題放兩行
    '.wag .top{display:flex;align-items:flex-end;gap:11px;padding-bottom:12px;border-bottom:1px solid var(--wl,rgba(60,84,110,.16))}.wag .top>b{font-size:46px;line-height:.95;font-weight:300;font-variant-numeric:tabular-nums}.wag .top span{flex:1;display:flex;flex-direction:column;gap:1px;font-size:14px;line-height:1.35}' +
    '.wag[data-ag-size="l"] .wag-in{padding:18px 18px 14px}.wag[data-ag-size="l"] ul{justify-content:flex-start;padding-top:4px}.wag[data-ag-size="l"] li{min-height:54px}.wag[data-ag-size="l"] li>i{height:26px}.wag[data-ag-size="l"] li>span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal}.wag[data-ag-size="l"] time{text-align:right}' +
    // 還沒允許、空的、讀不到
    '.wag .st{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:5px;min-width:0}.wag .st>svg{width:26px;height:26px;margin-bottom:4px;color:var(--ws,#5D6B7B)}.wag .st b{font-size:14.5px;line-height:1.4}' +
    '.wag button{pointer-events:auto;position:relative;z-index:2;min-height:50px;margin-top:auto;padding:0 20px;border:0;border-radius:25px;font-family:inherit;font-size:13.5px;font-weight:600;line-height:1.2;color:var(--wi,#27313D);background:var(--wl,rgba(60,84,110,.12));cursor:pointer;text-shadow:none}.wag button:active{transform:scale(.98)}' +
    '.wag button:focus-visible{outline:2px solid var(--wa,#557DA6);outline-offset:2px}.jig .wag button,.jig2 .wag button{pointer-events:none}' +
    '.wag[data-ag-size="s"] .st{justify-content:flex-start}.wag[data-ag-size="s"] button{width:100%;padding:0 6px}.wag[data-ag-size="m"] .st,.wag[data-ag-size="l"] .st{gap:3px}.wag[data-ag-size="l"] .st{justify-content:center;align-items:center;text-align:center}.wag[data-ag-size="l"] button{margin-top:16px}' +
    // 同意的對話框（跟主畫面的面板同一套顏色）
    '.wag-dlg{box-sizing:border-box;width:min(340px,calc(100vw - 40px));padding:22px 22px 18px;border:0;border-radius:24px;color:var(--wk-ink,#27313D);background:var(--wk-surface-solid,#fff);box-shadow:0 24px 60px -24px rgba(20,32,48,.55);font:400 14px/1.65 var(--wk-sans,-apple-system,"PingFang TC",sans-serif)}.wag-dlg::backdrop{background:var(--wk-scrim,rgba(40,54,72,.4))}' +
    '.wag-dlg h2{margin:0 0 8px;font:700 19px/1.35 var(--wk-serif,serif)}.wag-dlg p{margin:0 0 10px;color:var(--wk-ink-2,#5D6B7B)}.wag-dlg p[role=alert]{color:#B0473F;min-height:0}.wk-night .wag-dlg p[role=alert]{color:#F0A79F}.wag-dlg p:empty{display:none}.wag-dlg div{display:flex;gap:10px;margin-top:16px}' +
    '.wag-dlg button{flex:1;min-height:46px;border:0;border-radius:23px;font-family:inherit;font-size:14.5px;font-weight:600;line-height:1;color:var(--wk-ink,#27313D);background:var(--wk-surface-2,rgba(84,110,140,.1));cursor:pointer}.wag-dlg button.go{color:var(--wk-acc-ink,#1F3650);background:var(--wk-acc-grad,#AFC6DD)}.wag-dlg button:disabled{opacity:.5}' +
    '.wag-cfg small{display:block;font-size:12px;line-height:1.5;color:var(--wk-ink-2,#5D6B7B)}@media (prefers-reduced-motion:reduce){.wag button:active{transform:none}}';
  var IC = { lock: 'M6 10.5h12v9.5H6zM8.5 10.5V7.6a3.5 3.5 0 0 1 7 0v2.9M12 14.3v2.2', cal: 'M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8.5 4v4.5M15.5 4v4.5' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function css() { if (document.getElementById('wag-css')) return; var s = document.createElement('style'); s.id = 'wag-css'; s.textContent = CSS; document.head.appendChild(s); }
  function mounts() { return [].filter.call(document.querySelectorAll('.wag[data-ag]'), function (e) { return !e.closest('x-dc'); }); }
  function p2(n) { return String(n).padStart(2, '0'); }
  function hm(at) { var d = new Date(at); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dayOf(at, now) {
    var a = new Date(at), b = new Date(now), n = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5);
    return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : WD[a.getDay()];
  }
  /* 現在要畫哪一種：off＝不在餘溫裡、wait＝還沒讀到、ask＝還沒允許、bad＝讀不到、none＝沒有安排、list */
  function view() {
    if (!W || !W.live) return { k: 'off' };
    if (!model) return { k: err ? 'bad' : 'wait' };
    if (!allowed(model)) return { k: 'ask' };
    var a = model.data && model.data.agenda;
    if (!a) return { k: 'wait' };
    if (a.error) return { k: 'bad' };
    return a.items && a.items.length ? { k: 'list', items: a.items, total: Math.max(+a.total || 0, a.items.length), now: model.now } : { k: 'none' };
  }
  function has(m) { return m.board.items.some(function (x) { return x.kind === 'agenda'; }); }
  function allowed(m) { return m.allowed.agenda === true && has(m) && m.board.id === m.active; }
  function html(v, size) {
    var d = new Date(), day = d.getDate(), wd = '星期' + '日一二三四五六'[d.getDay()], mon = d.getMonth() + 1 + ' 月';
    if (v.k !== 'list') {
      var s = { off: ['日程', '從餘溫主畫面打開才看得到'], wait: ['日程', '讀取中…'], ask: ['日程', size === 's' ? '' : '內容預設不顯示，你同意後才會出現在這裡'], bad: ['行程讀不到', '點開行事曆看看'], none: ['這七天沒有安排', '點開行事曆可以新增'] }[v.k];
      return '<div class="st">' + svg(v.k === 'ask' ? IC.lock : IC.cal) + '<b>' + s[0] + '</b>' + (s[1] ? '<small>' + s[1] + '</small>' : '') + (v.k === 'ask' ? '<button type="button" data-nog="1" data-ag-ask>允許顯示行程</button>' : '') + '</div>';
    }
    var L = v.items, one = L[0], more = v.total - (size === 's' ? 1 : size === 'm' ? Math.min(3, L.length) : L.length);
    if (size === 's') return '<div class="k"><b>日程</b><span>' + dayOf(one.at, v.now) + '</span></div><div class="nx">' + (one.allDay ? '<b class="w">整天</b>' : '<b>' + hm(one.at) + '</b>') + '</div><div class="nt">' + esc(one.title) + '</div>' + (more > 0 ? '<small class="mo">之後還有 ' + more + ' 件</small>' : '');
    var rows = '<ul>' + L.slice(0, size === 'm' ? 3 : 4).map(function (r) {
      var a = dayOf(r.at, v.now), b = r.allDay ? '整天' : hm(r.at);
      return '<li><i></i><span class="' + (size === 'm' ? 'cut' : '') + '">' + esc(r.title) + '</span><time>' + a + (size === 'l' ? '<br>' : ' ') + b + '</time></li>';
    }).join('') + '</ul>';
    if (size === 'm') return '<div class="mid"><div class="day"><small>' + wd + '</small><b>' + day + '</b><small>' + (more > 0 ? '還有 ' + more + ' 件' : mon) + '</small></div>' + rows + '</div>';
    return '<div class="top"><b>' + day + '</b><span><b>' + wd + '</b><small>' + mon + '</small></span><small>七天內 ' + v.total + ' 件</small></div>' + rows + (more > 0 ? '<small>點開行事曆，還有 ' + more + ' 件</small>' : '');
  }
  function draw() {
    var v = view();
    mounts().forEach(function (el) {
      var size = el.getAttribute('data-ag-size'); if ('sml'.indexOf(size) < 0) size = 's';
      var out = html(v, size), box = el.querySelector('.wag-in');
      if (!box) { box = document.createElement('div'); box.className = 'wag-in'; el.appendChild(box); }   // 只加自己的節點：el 由主畫面（React）管
      if (box.__k !== out) { box.__k = out; box.innerHTML = out; }
    });
    cfg();
  }
  /* 編輯小組件的面板：允許／停止顯示 */
  function cfg() {
    [].forEach.call(document.querySelectorAll('[data-ag-cfg]'), function (el) {
      if (el.closest('x-dc')) return;
      if (!el.firstChild) el.innerHTML = '<div class="klab">行程內容</div><div class="wtrow wag-cfg"><span>在主畫面顯示行程<small>只在這台裝置、這個桌面；待辦另有權限</small></span><button type="button" class="sw2" role="switch" aria-label="在主畫面顯示行程" data-ag-sw><i></i></button></div>';
      var b = el.querySelector('[data-ag-sw]'), on = !!(model && allowed(model));
      b.setAttribute('aria-checked', String(on)); b.disabled = busy || !model;
    });
  }
  var inFlight = null;
  function canRead() {
    return active && seen && W?.live && W.isCurrentProfile?.() !== false && mounts().length;
  }
  function stopReads() {
    ++turn;
    clearTimeout(beat);
    clearTimeout(boot.t);
    boot.t = beat = 0;
    inFlight?.abort();
    inFlight = null;
  }
  function hide() {
    // Clear the data immediately, including when revocation or a profile
    // change arrives before a slow preview. Ignore late completions.
    stopReads();
    model = null; err = ''; draw();
  }
  async function read() {
    if (!canRead() || busy || inFlight) return;
    const mine = ++turn;
    const controller = inFlight = new AbortController();
    clearTimeout(beat);
    clearTimeout(boot.t);
    boot.t = beat = 0;
    try {
      const next = await W.api(API + '?preview=1', {signal:controller.signal});
      if (mine !== turn || !canRead()) return;
      // No minute poll for a permission prompt or a different desktop.
      // A board or storage event will refresh the permission state.
      const live = allowed(next);
      model = next; err = ''; draw();
      if (live) beat = setTimeout(read, 60080 - Date.now() % 60000);
    } catch (e) {
      if (mine !== turn || !canRead()) return;
      model = null; err = e?.message || 'x'; draw();
      beat = setTimeout(read, 60000);
    } finally {
      if (inFlight === controller) inFlight = null;
    }
  }
  function refresh(privateChange) {
    if (!active || !seen) return;
    if (privateChange) hide();
    else if (model && !allowed(model)) return;
    if (busy) return; // a confirmed change always reads the resulting board
    clearTimeout(boot.t);
    boot.t = setTimeout(function () {
      boot.t = 0;
      if (inFlight) stopReads();
      read();
    }, 160);
  }
  function later() {
    if (!active) return;
    clearTimeout(t);
    t = setTimeout(function () {
      t = 0;
      if (!mounts().length) { stopReads(); model = null; return; }
      css(); boot(); draw();
      if (!model && !boot.t) read();
    }, 80);
  }
  var WHY = { board_changed: '小組件剛在別的視窗改過，再按一次。', profile_changed: '帳號已切換，請重新整理。', desk_changed: '桌面剛剛切換了，再按一次。', storage_failed: '這台裝置存不了設定（可能是無痕模式或空間滿了）。', board_capacity: '桌面布局數量到上限了，先到「我的 › 桌面與捷徑 › 桌面小組件」整理。', unsupported_board: '看不懂目前的小組件布局，資料沒有動；請先更新餘溫。' };
  function why(e) { var c = (e && e.data && e.data.error) || (e && e.message); return WHY[c] || '沒有完成，請再試一次。'; }
  /* 使用者按了同意才走到這裡：看板裡沒有「七天行程」這張卡就一起加，再打開這台裝置這個桌面的權限 */
  function grant() {
    return W.api(API).then(function (m) {
      if (has(m)) return m;
      return W.api(API, { body: { op: 'layout', desk: m.board.id, revision: m.board.revision, items: m.board.items.concat([{ kind: 'agenda', size: 'm' }]) } });
    }).then(function (m) {
      if (m.allowed.agenda) return m;
      return W.api(API, { body: { op: 'display', desk: m.board.id, revision: m.board.revision, source: 'agenda', before: false, enable: true, confirm: true } });
    });
  }
  function revoke() {
    return W.api(API).then(function (m) {
      if (!m.allowed.agenda) return m;
      return W.api(API, { body: { op: 'display', desk: m.board.id, revision: m.board.revision, source: 'agenda', before: true, enable: false, confirm: false } });
    });
  }
  function run(job, bad) {
    if (busy) return;
    busy = true; stopReads(); cfg();
    return job().then(function () {
      busy = false; hide(); read(); return true;
    }, function (e) {
      busy = false; cfg(); bad(why(e)); read(); return false;
    });
  }
  function ask(from) {
    if (document.querySelector('.wag-dlg')) return;
    css();
    var d = W.ui && W.ui.dialog ? W.ui.dialog('允許顯示行程', 'wag-dlg') : document.createElement('dialog');
    d.className = 'wag-dlg';
    d.innerHTML = '<h2>在主畫面顯示行程？</h2><p>會顯示未來七天的計畫、提醒、紀念日和你要參加的活動，只有標題和時間。待辦不在裡面。</p><p>只有這台裝置的這個桌面看得到，不會同步、也不會給角色。想關掉時，長按小組件編輯就行。</p><p role="alert"></p><div><button type="button" value="no">先不要</button><button type="button" class="go">允許</button></div>';
    var b = d.querySelectorAll('button'), al = d.querySelector('[role=alert]');
    b[0].onclick = function () { d.close(); };
    b[1].onclick = function () { b[1].disabled = true; al.textContent = ''; Promise.resolve(run(grant, function (m) { al.textContent = m; })).then(function (ok) { b[1].disabled = false; if (ok) d.close(); }); };
    d.addEventListener('close', function () { d.remove(); if (from && from.isConnected) from.focus({ preventScroll: true }); }, { once: true });
    document.body.appendChild(d); d.showModal(); b[1].focus({ preventScroll: true });
  }
  var disconnect = [];
  function storageChange(e) {
    if (!e.key || e.key.indexOf('warmth.local.widget-view.') >= 0) refresh(true);
  }
  function boot() {
    if (!active || started) return; W = window.WOS; if (!W) return; started = true;
    if (!W.live) return;
    function watch(stop) { if (typeof stop === 'function') disconnect.push(stop); }
    if (W.onVisibility) watch(W.onVisibility(function (on) { if (seen === on) return; seen = on; if (on) read(); else hide(); }));
    if (W.onOwnerChange) watch(W.onOwnerChange(hide));
    if (W.listenHost) watch(W.listenHost('warmth:desk-change', function () { refresh(true); }));
    if (W.on) watch(W.on(function (e) {
      if (!seen || !e) return;
      if (e.type === 'refresh' && ['widgets:change','core:privacy','all','characters'].includes(e.scope)) refresh(true);
      else if (e.type === 'core' || e.type === 'refresh' && ['core:changes','life:share','todos'].includes(e.scope)) refresh(false);
    }));
    window.addEventListener('storage', storageChange);
  }
  function action(e) {
    var a = e.target.closest && e.target.closest('[data-ag-ask],[data-ag-sw]'); if (!a) return;
    e.preventDefault(); e.stopPropagation(); boot(); if (!W || !W.live) return;
    if (a.hasAttribute('data-ag-ask') || a.getAttribute('aria-checked') !== 'true') return ask(a);
    run(revoke, function (m) { if (W.toast) W.toast(m); });
  }
  var observer, active = false;
  window.WarmthAgendaWidget = function (on) {
    if (active === on) return;
    active = on;
    if (!on) {
      if (observer) observer.disconnect();
      clearTimeout(t); stopReads();
      for (var stop of disconnect.splice(0)) stop();
      started = false; seen = true;
      document.removeEventListener('click', action, true);
      document.removeEventListener('wos:ready', later);
      window.removeEventListener('storage', storageChange);
      model = null; err = '';
      draw();
      return;
    }
    try { observer = observer || new MutationObserver(function (L) { if (L.some(function (m) { return m.type === 'attributes' || [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && (n.matches('.wag,[data-ag-cfg]') || n.querySelector('.wag,[data-ag-cfg]')); }) || [].some.call(m.removedNodes, function (n) { return n.nodeType === 1 && (n.matches('.wag') || n.querySelector('.wag')); }); })) later(); }); observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ag-size'] }); } catch (e) { /* 略過 */ }
    document.addEventListener('click', action, true);
    document.addEventListener('wos:ready', later);
    later();
  };
  if (!document.currentScript?.hasAttribute('data-wos-src')) window.WarmthAgendaWidget(true);
})();
