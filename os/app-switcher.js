/* WARMTH OS 手機（寬度 <640）的多工切換器：window.WarmthSwitcher
   由外殼 warmth-os.js 的 openSwitcher() 在需要時載入、呼叫 open(api)：長按 Home 條，或點 Home 條右邊的「最近」小鍵。
   這裡只負責畫面、手勢和動畫；切換、關閉、工作區都交回外殼（api.activate／api.close／api.openWorkspace），不另外存任何東西。
   - 卡片＝開著的視窗＋背景保留的視窗，最近用的在最前面；縮圖是 App 圖示和底色（不截圖）。
   - 點卡片＝切換（狀態照舊）；卡片往上滑或按右上角 ×＝關閉；App 說還有沒存好的內容或還在背景工作時先問一次。
   - 左右滑動是卡片列自己的捲動（touch-action: pan-x），往上滑才是關閉，兩個手勢不會搶。
   - 返回（iOS 左緣滑回、Android 返回鍵）、Esc、點空白處＝收起切換器，回到原本的畫面。
   - 系統或「設定」要求減少動態效果時，所有動畫直接跳到結果。 */
(function () {
  'use strict';
  if (window.WarmthSwitcher) return;

  const SVG = 'http://www.w3.org/2000/svg';
  const EASE = 'cubic-bezier(.2,.8,.2,1)', SHEET = 'cubic-bezier(.32,.72,0,1)', SPRING = 'cubic-bezier(.3,1.3,.45,1)';
  const STATE = { current: '目前畫面', open: '開著', warm: '背景保留中', paused: '已暫停，打開時重新載入' };
  const ASK = {
    draft: (n) => '「' + n + '」還有沒存好的內容，現在關掉會遺失。',
    busy: (n) => '「' + n + '」還在背景工作（例如正在播放），關掉就會停止。'
  };
  let cur = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(paths, box) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', box || '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    }
    return s;
  }
  const still = (api) => { try { return !!api.reduced() || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function anim(api, node, frames, ms, easing, delay) {
    if (still(api) || !node.animate) return Promise.resolve();
    try {
      const motion=window.WarmthMotion;
      const ease=motion && (easing===SPRING || easing===SHEET) ? motion.easing() : easing || EASE;
      const opts={easing:ease,delay:motion?.ms(delay||0) ?? (delay||0),fill:'both'};
      const a=motion ? motion.animate(node,frames,ms,opts) : node.animate(frames,{duration:ms,...opts});
      return a?.finished.then(() => a, () => a) ?? Promise.resolve();
    } catch (e) { return Promise.resolve(); }
  }
  const drop = (a) => { try { a && a.cancel && a.cancel(); } catch (e) { /* 略過 */ } };

  // 圖示的兩個顏色夠淺就用深色字（主畫面的圖示多是粉彩），夠深就用白字：字和底色的對比都夠
  function luma(c) {
    let r, g, b, m = /^#([0-9a-f]{3,8})$/i.exec(c || '');
    if (m) {
      let h = m[1];
      if (h.length < 6) h = h.split('').map((x) => x + x).join('');
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else if ((m = /rgba?\(([^)]+)\)/i.exec(c || ''))) {
      [r, g, b] = m[1].split(',').map((x) => parseFloat(x));
    } else return -1;
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }
  // 粉彩的線條畫在 48px 的大圖示上太淡：同一個色相壓深一點
  function deepen(c) {
    const m = /^#([0-9a-f]{6})$/i.exec(c || '');
    if (!m) return c;
    const n = parseInt(m[1], 16), k = 0.8;
    const ch = (v) => Math.round(v * k).toString(16).padStart(2, '0');
    return '#' + ch(n >> 16) + ch((n >> 8) & 255) + ch(n & 255);
  }
  let gradSeq = 0;
  function glyphSvg(d, a, b, light) {
    const s = icon([d]);
    if (light && a && b) {
      const id = 'wos-sw-g' + (++gradSeq);
      const defs = document.createElementNS(SVG, 'defs'), lg = document.createElementNS(SVG, 'linearGradient');
      lg.id = id;
      for (const [k, v] of [['x1', '0'], ['y1', '0'], ['x2', '1'], ['y2', '1']]) lg.setAttribute(k, v);
      [[0, deepen(a)], [1, deepen(b)]].forEach(([o, col]) => {
        const st = document.createElementNS(SVG, 'stop');
        st.setAttribute('offset', String(o)); st.setAttribute('stop-color', col);
        lg.appendChild(st);
      });
      defs.appendChild(lg); s.insertBefore(defs, s.firstChild);
      s.querySelector('path').setAttribute('stroke', 'url(#' + id + ')');
    }
    return s;
  }

  // ---------- 一張卡片 ----------
  function describe(c, entry) {
    const {state, name, guarded} = entry;
    const label = STATE[state] + (guarded ? ' · 防誤關' : '');
    c.dataset.state = state;
    c.querySelector('.wos-sw-open').setAttribute('aria-label', (state === 'current' ? '回到 ' : '切換到 ') + name + '，' + label);
    c.querySelector('.wos-sw-cap small').textContent = label;
    c.querySelector('.wos-sw-x').disabled = !!guarded;
    const guard = c.querySelector('.wos-sw-guard');
    if (guard) {
      guard.setAttribute('aria-pressed', String(!!guarded));
      guard.title = (guarded ? '解除防誤關' : '防止從多工關閉') + ' · ' + name;
    }
  }
  function card(entry, allowGuard) {
    const c = el('div', 'wos-sw-card');
    c.setAttribute('role', 'listitem');
    c.dataset.id = entry.id;
    c.dataset.page = entry.page;
    const look = entry.look || {};
    if (look.a) c.style.setProperty('--a', look.a);
    if (look.b) c.style.setProperty('--b', look.b);
    const la = luma(look.a), lb = luma(look.b), light = la >= 0 && lb >= 0 && (la + lb) / 2 > 0.36;
    c.classList.toggle('light', light);
    const open = el('button', 'wos-sw-open');
    open.type = 'button';

    const glyph = el('span', 'wos-sw-glyph');
    glyph.setAttribute('aria-hidden', 'true');
    if (look.img) { glyph.classList.add('pic'); glyph.style.backgroundImage = look.img; }
    else if (look.d) glyph.appendChild(glyphSvg(look.d, look.a, look.b, light));
    else glyph.appendChild(el('span', 'mono', Array.from(entry.name)[0] || '·'));
    const cap = el('span', 'wos-sw-cap');
    cap.append(el('b', '', entry.name), el('small'));
    open.append(glyph, cap);
    const x = el('button', 'wos-sw-x');
    x.type = 'button';
    x.setAttribute('aria-label', '關閉 ' + entry.name);
    const xs = el('span');
    xs.appendChild(icon(['M6 6l12 12M18 6L6 18']));
    x.appendChild(xs);
    c.append(open, x);
    if (allowGuard) {
      const guard = el('button', 'wos-sw-guard');
      guard.type = 'button';
      guard.setAttribute('aria-label', entry.name + ' 防誤關');
      const wrap = el('span');
      wrap.appendChild(icon(['M6 10h12a1 1 0 011 1v9a1 1 0 01-1 1H6a1 1 0 01-1-1v-9a1 1 0 011-1z','M12 14v3','M8 10V7a4 4 0 018 0v3']));
      guard.appendChild(wrap);
      c.appendChild(guard);
    }
    describe(c, entry);
    return c;
  }

  // ---------- 打開 ----------
  function open(api) {
    if (cur) return false;
    const host = api.host || document.body;
    const dlg = el('dialog', 'wos-sw');
    dlg.setAttribute('aria-label', '多工切換器');
    const inner = el('div', 'wos-sw-in');
    const top = el('div', 'wos-sw-top');
    const title = el('h2', '', '最近使用');
    top.append(title);
    const rail = el('div', 'wos-sw-rail');
    rail.setAttribute('role', 'list');
    rail.setAttribute('aria-label', '最近使用的 App');
    const hint = el('p', 'wos-sw-hint');
    const empty = el('div', 'wos-sw-empty');
    empty.hidden = true;
    empty.append(el('b', '', '沒有開著的 App'), el('p', '', '從主畫面打開的 App 會出現在這裡，回來時接著用。'));
    const ws = el('section', 'wos-sw-ws');
    ws.setAttribute('aria-label', '工作區');
    const foot = el('div', 'wos-sw-foot');
    const homeBtn = el('button', 'wos-sw-home');
    homeBtn.type = 'button';
    homeBtn.append(icon(['M4 10.6 12 4l8 6.6V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z']), el('span', '', '回主畫面'));
    foot.appendChild(homeBtn);
    const batch = el('button', 'wos-sw-batch', '關閉背景');
    batch.type = 'button';
    batch.hidden = true;
    if (api.closeBackground) foot.appendChild(batch);
    const live = el('p', 'wos-sw-live');
    live.setAttribute('aria-live', 'polite');
    const mid = el('div', 'wos-sw-mid');
    mid.append(rail, empty, hint);
    inner.append(top, mid, ws, foot, live);
    dlg.appendChild(inner);

    const S = cur = { api, dlg, rail, closing: false, armed: false, cards: new Map() };
    let announcement;
    const say = (t) => {
      clearTimeout(announcement);
      live.textContent = '';
      announcement = setTimeout(() => { live.textContent = t; }, 30);
    };
    const candidates = () => [...S.cards.values()].filter(x => x.releasable && !x.guarded && x.state !== 'current');
    const count = () => rail.querySelectorAll('.wos-sw-card').length;
    function syncCount() {
      const n = count();
      rail.hidden = !n; hint.hidden = !n || !hint.textContent; empty.hidden = !!n;
      batch.hidden = !api.closeBackground || !candidates().length;
    }
    function size() {
      const W = dlg.clientWidth || innerWidth, H = (mid.clientHeight || dlg.clientHeight * 0.7) - hint.offsetHeight - 12;
      const h = Math.max(200, Math.min(H - 28, 560));
      const w = Math.max(168, Math.min(W * 0.66, 272, h * 0.6));
      rail.style.setProperty('--cw', Math.round(w) + 'px');
      rail.style.setProperty('--ch', Math.round(Math.min(h, w * 2)) + 'px');   // 接近手機螢幕的比例，看起來像一個個畫面
    }

    for (const entry of api.entries()) {
      const c = card(entry, !!api.guard);
      S.cards.set(entry.id, entry);
      rail.appendChild(c);
    }
    // 工作區：名稱與內容和布局對話框（寬螢幕的 ◫）同一份
    let list = [];
    try { list = api.workspaces() || []; } catch (e) { list = []; }
    if (list.length) {
      ws.appendChild(el('h3', '', '工作區'));
      const chips = el('div', 'wos-sw-chips');
      for (const item of list) {
        const b = el('button', 'wos-sw-chip');
        b.type = 'button';
        b.dataset.workspace = item.name;
        b.disabled = !item.ready;
        const art = el('span', 'art');
        art.appendChild(icon(['M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z']));
        const txt = el('span', 'txt');
        txt.append(el('b', '', item.name + (item.saved ? '' : '（暫存）')), el('small', '', item.ready ? item.apps.join('、') : '主要的 App 在手機上打不開'));
        b.append(art, txt);
        b.setAttribute('aria-label', '打開工作區 ' + item.name + '：' + item.apps.join('、'));
        b.addEventListener('click', () => {
          if (S.closing || api.busy()) return;
          dismiss(S).then(() => api.openWorkspace(item.name)).then((r) => { if (r && r.text) api.toast(r.text); });
        });
        chips.appendChild(b);
      }
      ws.appendChild(chips);
    } else ws.hidden = true;
    syncCount();

    // ---------- 事件 ----------
    function confirmBatch() {
      if (S.closing || S.cancelBatch || api.busy() || rail.querySelector('.asking,.gone')) return;
      const items = candidates();
      if (!items.length) return;
      S.cancelDrag?.();
      const shade = el('div', 'wos-sw-shade');
      const panel = el('div', 'wos-sw-confirm');
      panel.setAttribute('role', 'alertdialog');
      panel.setAttribute('aria-modal', 'true');
      const title = el('h3', '', '關閉閒置的背景應用？');
      title.id = 'wos-sw-batch-title';
      const desc = el('p', '', '只檢查' + items.map(x => '「' + x.name + '」').join('、') + '。會略過未儲存、正在工作或防誤關的視窗。');
      desc.id = 'wos-sw-batch-detail';
      panel.setAttribute('aria-labelledby', title.id);
      panel.setAttribute('aria-describedby', desc.id);
      const cancel = el('button', 'keep', '取消'), go = el('button', 'go', '確認關閉');
      cancel.type = go.type = 'button';
      panel.append(title, desc, cancel, go);
      shade.appendChild(panel);
      inner.inert = true;
      dlg.appendChild(shade);
      const done = S.cancelBatch = () => {
        S.cancelBatch = null;
        shade.remove();
        inner.inert = false;
        const focus = batch.hidden ? rail.querySelector('.wos-sw-open') || homeBtn : batch;
        focus.focus({ preventScroll: true });
      };
      shade.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
        if (e.key === 'Tab') {
          e.preventDefault();
          (document.activeElement === cancel ? go : cancel).focus({ preventScroll: true });
        }
      });
      shade.addEventListener('click', e => {
        e.stopPropagation();
        if (S.closing || !S.cancelBatch) return;
        if (e.target === cancel || e.target === shade) { done(); return; }
        if (e.target !== go || go.disabled) return;
        go.disabled = true;
        let closed;
        try { closed = api.closeBackground(items.map(x => x.id)); } catch { /* 保留其他視窗 */ }
        if (closed) {
          const gone = new Set(closed);
          for (const c of rail.querySelectorAll('.wos-sw-card')) {
            if (!gone.has(c.dataset.id)) continue;
            S.cards.delete(c.dataset.id);
            c.remove();
          }
          syncCount();
        }
        const status = !closed ? '請重新開啟多工後再試' :
          '已關閉 ' + closed.length + ' 個背景應用' + (closed.length < items.length ? '，略過 ' + (items.length - closed.length) + ' 個' : '');
        hint.textContent = status;
        hint.hidden = false;
        say(status);
        done();
      });
      cancel.focus({ preventScroll: true });
      anim(api, panel, [{ opacity: 0, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], 220, EASE).then(drop);
    }
    homeBtn.addEventListener('click', () => { if (!S.closing) dismiss(S).then(() => api.home()); });
    // 長按 Home 條放開時，瀏覽器可能把那一下補成 click 送到切換器：只認在切換器裡按下去的點擊（鍵盤的 click 不受影響）
    dlg.addEventListener('pointerdown', (e) => {
      S.cancelDrag?.();
      S.armed = e.isPrimary && e.button === 0;
    }, true);
    dlg.addEventListener('click', (e) => {
      if (S.closing || S.cancelBatch || (e.detail && !S.armed)) return;
      const t = e.target;
      if (t.closest('.wos-sw-batch')) { confirmBatch(); return; }
      if (t.closest('.wos-sw-guard')) {
        const c = t.closest('.wos-sw-card'), entry = S.cards.get(c.dataset.id);
        if (!entry || c.matches('.gone,.asking')) return;
        if (!api.guard(entry.id, !entry.guarded)) { say('無法變更防誤關，請重新打開多工'); return; }
        entry.guarded = !entry.guarded;
        describe(c, entry);
        syncCount();
        say('「' + entry.name + '」' + (entry.guarded ? '已開啟防誤關' : '已解除防誤關'));
        return;
      }
      if (t.closest('.wos-sw-x')) { const c = t.closest('.wos-sw-card'); requestClose(S, c); return; }
      if (t.closest('.wos-sw-open')) { choose(S, t.closest('.wos-sw-card')); return; }
      if (!t.closest('button, .wos-sw-card, .wos-sw-ask, .wos-sw-chips')) dismiss(S);
    });
    rail.addEventListener('keydown', (e) => {
      const c = e.target.closest && e.target.closest('.wos-sw-card');
      if (!c || S.closing || c.classList.contains('gone')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = e.key === 'ArrowRight' ? c.nextElementSibling : c.previousElementSibling;
        if (next && next.classList.contains('wos-sw-card')) { e.preventDefault(); next.querySelector('.wos-sw-open').focus(); }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !c.querySelector('.wos-sw-ask')) {
        e.preventDefault();
        if (!e.repeat) requestClose(S, c);
      }
    });
    rail.querySelectorAll('.wos-sw-card').forEach((c) => swipe(S, c));
    // The rail keeps its native scrolling, snap points and 44px hit areas.
    // Only transform the visible faces using the measured card stride.
    let raf=0,stride=1;
    const depth=()=>{
      raf=0;
      const pos=rail.scrollLeft/stride, flat=still(api) || !window.WarmthMotion?.gestures();
      Array.from(rail.children).forEach((node,i)=>{
        const offset=flat ? 0 : Math.max(-1,Math.min(1,i-pos));
        const value=offset.toFixed(3);
        if (node.style.getPropertyValue('--wm-offset')!==value) node.style.setProperty('--wm-offset',value);
      });
    };
    const schedule=()=>{if (!raf && !S.closing) raf=requestAnimationFrame(depth);};
    S.measure=()=>{stride=(rail.firstElementChild?.offsetWidth||0)+16;schedule();};
    const cancel = () => S.cancelDrag?.();
    const onResize = () => { cancel(); if (S.dlg.isConnected) { size(); S.measure(); } };
    rail.addEventListener('scroll',schedule,{passive:true});
    addEventListener('resize', onResize);
    const onMotion = () => {
      if (window.WarmthMotion?.gestures() === false) cancel();
      schedule();
    };
    addEventListener('warmth:motion', onMotion);
    addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', cancel);
    S.off = () => {
      cancel();
      clearTimeout(announcement);
      cancelAnimationFrame(raf);
      S.shrink?.cancel();
      rail.removeEventListener('scroll', schedule);
      removeEventListener('resize', onResize);
      removeEventListener('warmth:motion', onMotion);
      removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };

    // 不用 showModal：那樣會蓋過外殼的靈動島（來電、提醒）。改成一般的 dialog 疊在視窗上面，底下的視窗暫時 inert（點不到、Tab 不進去）
    host.appendChild(dlg);
    S.inert = new Map();
    for (const w of host.querySelectorAll(':scope > .wos-win')) { S.inert.set(w, w.inert); w.inert = true; }
    try { dlg.show(); } catch (e) { dlg.setAttribute('open', ''); }
    if (count()) window.YWTutorial?.desktopHint?.('switcher',text=>{
      if(cur!==S || S.closing || !dlg.open || !count() || hint.textContent)return false;
      hint.textContent=text;
      hint.hidden=false;
      size();
      return true;
    });
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !S.closing) { e.preventDefault(); dismiss(S); } });
    size();
    rail.scrollLeft = 0;
    S.measure();
    const first = rail.querySelector('.wos-sw-open') || homeBtn;
    try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
    // Shrink the existing compositor layer to its own card. Never take a
    // screenshot, clone a live iframe or keep content from background apps.
    if (!still(api)) {
      const live=host.querySelector(':scope > .wos-win.top');
      const current=rail.querySelector('[data-state="current"]');
      const motion=window.WarmthMotion;
      if (current && live && motion && !window.WarmthFluid?.policy.light) {
        const box=live.getBoundingClientRect(), r=current.getBoundingClientRect();
        const dx=r.left-box.left+(r.width-box.width)/2;
        const dy=r.top-box.top+(r.height-box.height)/2;
        if (box.width && box.height) S.shrink=motion.animate(live,[
          {transform:'none',opacity:1},
          {transform:'translate3d('+dx+'px,'+dy+'px,0) scale('+r.width/box.width+','+r.height/box.height+')',opacity:0}
        ],'close',{easing:motion.easing(0,true),fill:'both'});
      }
      anim(api, dlg, [{ opacity: 0 }, { opacity: 1 }], 200, 'ease-out').then(drop);
      anim(api, top, [{ opacity: 0, transform: 'translate3d(0,-8px,0)' }, { opacity: 1, transform: 'none' }], 260, EASE, 40).then(drop);
      [...rail.querySelectorAll('.wos-sw-card')].slice(0, 4).forEach((c, i) => {
        const active=c===current && S.shrink;
        anim(api, c, [{ opacity: 0, transform: active ? 'scale(1.13)' : 'translate3d(0,36px,0) scale(.94)' },
          { opacity: 1, transform: 'none' }], 360, SHEET, active ? 80 : 30 + i * 45).then(drop);
      });
      for (const n of [hint, ws, foot]) anim(api, n, [{ opacity: 0 }, { opacity: 1 }], 240, 'ease-out', 140).then(drop);
    }
    S.say = say; S.syncCount = syncCount;
    return true;
  }

  // ---------- 卡片往上滑＝關閉（只認明顯往上的手勢；左右交給捲動） ----------
  function swipe(S, c) {
    let g = null;
    const paint = (s) => {
      const p = Math.min(1,Math.max(0,-s.off)/(s.height*1.1));
      c.style.transform = 'translate3d('+s.left+'px,'+s.off.toFixed(1)+'px,0) scale('+s.scale+')';
      c.style.opacity = String((1-p*.65)*s.alpha);
    };
    c.addEventListener('pointerdown', (e) => {
      if (window.WarmthMotion?.gestures() === false || g || !S.armed || S.closing || c.matches('.gone,.asking') || e.target.closest('.wos-sw-x, .wos-sw-guard, .wos-sw-ask')) return;
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, input:window.WarmthMotion?.pointer(e), on: false, raf: 0, off: 0 };
      S.cancelDrag = () => {
        if (!g) return;
        S.armed = false;
        const id = g.id;
        up({ type: 'pointercancel', pointerId: id });
        try { if (c.hasPointerCapture(id)) c.releasePointerCapture(id); } catch (e) { /* 已放手 */ }
      };
    });
    c.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      const first = !g.on;
      if (first) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy < 0 && -dy > Math.abs(dx) * 1.15) {
          // Pick up a settling card where it is now. A saved distance from
          // an earlier swipe must never count towards closing this one.
          g.on = true;
          const css=getComputedStyle(c);
          let pose;
          try { if (css.transform !== 'none') pose = new DOMMatrixReadOnly(css.transform); } catch { /* no matrix */ }
          g.height=c.offsetHeight||400;
          g.start=pose?.f||0;g.left=pose?.e||0;g.scale=pose?.a||1;
          const fade=1-Math.min(1,Math.max(0,-g.start)/(g.height*1.1))*.65;
          g.alpha=Math.min(1,Math.max(.7,Number(css.opacity)/fade));
          c.getAnimations?.().forEach(a=>a.cancel());
          try { c.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
          c.classList.add('drag');
        } else { S.armed = false; S.cancelDrag = null; g = null; return; }
      }
      g.input?.move(e);
      g.off = offset(g, dy);
      if (first) return paint(g);
      if (!g.raf) g.raf = requestAnimationFrame(() => { if (g) { g.raf = 0; paint(g); } });
    });
    const offset = (s, dy) => {
      // The interrupted pose is an origin, never extra swipe distance. Only
      // resist movement past the resting edge when the drag reverses.
      const extra = Math.max(0, dy + Math.min(0, s.start));
      return s.start + dy - extra + (extra ? (window.WarmthMotion?.rubber(extra, 35) ?? extra * .2) : 0);
    };
    const up = (e) => {
      if (!g || e.pointerId !== g.id) return;
      // 觸控按下時瀏覽器先把指標交給按鈕，改由卡片接手時按鈕會收到 lostpointercapture（冒泡上來）：那不是放手
      if (e.type === 'lostpointercapture' && e.target !== c) return;
      const s = g; g = null; S.cancelDrag = null;
      cancelAnimationFrame(s.raf);
      if (!s.on) return;
      S.armed = false;   // 只擋這次放手補出的 click；新按下或鍵盤操作立即生效
      c.classList.remove('drag');
      const dy = e.type === 'pointerup' ? e.clientY - s.y0 : 0;
      if (S.closing) { c.style.transform = ''; c.style.opacity = ''; return; }
      const speed = s.input ? -s.input.speed(e).vy : 0;
      if (e.type === 'pointerup') s.off = offset(s, dy);
      paint(s);
      if (dy < 0 && speed > -.45 && (-dy > s.height * .28 || (dy < -24 && speed > .55)))
        requestClose(S, c, true, Math.max(0, speed), s.height);
      else back(S, c, -speed, -s.off);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('lostpointercapture', up);
  }
  function back(S,c,speed=0,distance=0) {
    const motion=window.WarmthMotion;
    const ease=motion?.easing(motion.release(speed,distance,'sheet')) || SPRING;
    const from = c.style.transform || 'none', op = c.style.opacity || '1';
    c.style.transform = ''; c.style.opacity = '';
    return anim(S.api, c, [{ transform: from, opacity: op }, { transform: 'none', opacity: 1 }], 380, ease).then(drop);
  }

  // ---------- 關閉一個 App：先問 App 有沒有沒存好的內容 ----------
  function requestClose(S, c, swiped, velocity, height) {
    if (!c || S.closing || c.classList.contains('gone')) return;
    const entry = S.cards.get(c.dataset.id);
    if (!entry) return;
    if (entry.guarded) {
      if (swiped) back(S, c);
      S.say('請先解除「' + entry.name + '」的防誤關');
      return;
    }
    let why = '';
    try { why = S.api.unsaved(entry.id) || ''; } catch (e) { why = ''; }
    if (why) {
      if (swiped) back(S, c);
      ask(S, c, entry, why);
      return;
    }
    finishClose(S, c, entry, velocity, height);
  }
  function ask(S, c, entry, why) {
    if (c.querySelector('.wos-sw-ask')) return;
    const box = el('div', 'wos-sw-ask');
    box.setAttribute('role', 'alertdialog');
    const msg = el('p', '', (ASK[why] || ASK.draft)(entry.name));
    msg.id = 'wos-sw-ask-' + entry.id;
    box.setAttribute('aria-labelledby', msg.id);
    const keep = el('button', 'keep', why === 'busy' ? '讓它繼續' : '先不要，回去存好');
    keep.type = 'button';
    const go = el('button', 'go', '仍要關閉');
    go.type = 'button';
    box.append(msg, go, keep);
    c.appendChild(box);
    c.classList.add('asking');
    const done = () => { box.remove(); c.classList.remove('asking'); c.querySelector('.wos-sw-open').focus({ preventScroll: true }); };
    keep.addEventListener('click', (e) => { e.stopPropagation(); done(); });
    go.addEventListener('click', (e) => { e.stopPropagation(); box.remove(); c.classList.remove('asking'); finishClose(S, c, entry); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } });
    anim(S.api, box, [{ opacity: 0 }, { opacity: 1 }], 180, 'ease-out').then(drop);
    keep.focus({ preventScroll: true });
  }
  async function finishClose(S, c, entry, velocity, height) {
    if (S.closing || c.classList.contains('gone')) return;
    let ok = false;
    try { ok = S.api.close(entry.id); } catch (e) { ok = false; }
    if (!ok) {
      const gone = !S.api.entries().some((x) => x.id === entry.id);
      if (!gone) { back(S, c); S.say('現在沒辦法關閉「' + entry.name + '」，請稍後再試'); return; }
    }
    c.classList.add('gone');
    const rail = S.rail, others = [...rail.querySelectorAll('.wos-sw-card:not(.gone)')];
    const before = new Map(others.map((o) => [o, o.getBoundingClientRect().left]));
    const from = c.style.transform || 'none', op = c.style.opacity || '1';
    const flight=velocity ? Math.max(105, Math.min(260, height*.65/velocity)) : 260;
    const a = await anim(S.api, c, [{ transform: from, opacity: op }, { transform: 'translate3d(0,-115%,0) scale(.96)', opacity: 0 }], flight, velocity ? 'ease-out' : 'cubic-bezier(.4,0,.6,1)');
    if (S.closing || cur !== S) { drop(a); return; }
    const next = c.nextElementSibling && c.nextElementSibling.classList.contains('wos-sw-card') ? c.nextElementSibling : c.previousElementSibling;
    c.remove(); drop(a);
    S.cards.delete(entry.id);
    // 其他卡片滑過來補位
    for (const o of others) {
      if (!o.isConnected || o.matches('.drag,.gone')) continue;
      const dx = before.get(o) - o.getBoundingClientRect().left;
      if (dx) anim(S.api, o, [{ transform: 'translate3d(' + dx.toFixed(1) + 'px,0,0)' }, { transform: 'none' }], 320, SHEET).then(drop);
    }
    if (entry.state === 'current') {
      const entries = new Map(S.api.entries().map(x => [x.id, x]));
      for (const o of others) {
        const item = entries.get(o.dataset.id);
        if (!item || !o.isConnected || o.matches('.gone')) continue;
        S.cards.set(item.id, item);
        describe(o, item);
      }
    }
    S.syncCount();
    S.measure();
    S.say('已關閉「' + entry.name + '」');
    const focus = next && next.classList.contains('wos-sw-card') ? next.querySelector('.wos-sw-open') : S.dlg.querySelector('.wos-sw-home');
    if (focus && (!document.activeElement || document.activeElement === document.body || document.activeElement === S.dlg)) focus.focus({ preventScroll: true });
  }

  // ---------- 點卡片：切換，卡片放大成全螢幕後淡出，底下就是那個 App ----------
  async function choose(S, c) {
    if (!c || S.closing || c.matches('.gone,.asking')) return;
    const entry = S.cards.get(c.dataset.id);
    if (!entry) return;
    let ok = false;
    try { ok = S.api.activate(entry.id); } catch (e) { ok = false; }
    if (!ok) {
      if (!S.api.entries().some((x) => x.id === entry.id)) {
        S.say('「' + entry.name + '」已經關閉了');
        c.remove(); S.cards.delete(entry.id); S.syncCount();
      } else S.say('現在沒辦法切換，請稍後再試');
      return;
    }
    await dismiss(S, c);
  }

  // ---------- 收起 ----------
  async function dismiss(S, zoom) {
    if (S.closing) return;
    S.closing = true;
    S.cancelDrag?.();
    const { dlg, api } = S;
    const live=S.shrink?.effect?.target;
    const restore=!zoom && !still(api) && live?.isConnected && live.classList.contains('top');
    const css=restore && getComputedStyle(live);
    const pose=restore && {transform:css.transform,opacity:css.opacity};
    S.shrink?.cancel();
    if (!still(api)) {
      const jobs = [];
      if (pose) jobs.push(anim(api,live,[pose,{transform:'none',opacity:1}],320,SHEET).then(drop));
      if (zoom) {
        // 在卡片列外面放一張一樣的卡片來放大（卡片列會裁掉超出去的部分）
        const r = zoom.getBoundingClientRect(), box = dlg.getBoundingClientRect();
        const ghost = zoom.cloneNode(true);
        ghost.classList.add('ghost');
        ghost.querySelectorAll('.wos-sw-x,.wos-sw-guard').forEach((n) => n.remove());
        ghost.removeAttribute('role');
        ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, { left: (r.left - box.left) + 'px', top: (r.top - box.top) + 'px', width: r.width + 'px', height: r.height + 'px', transform: '', opacity: '' });
        dlg.appendChild(ghost);
        zoom.style.visibility = 'hidden';
        const sx = box.width / r.width, sy = box.height / r.height;
        const tx = (box.width / 2) - (r.left - box.left + r.width / 2), ty = (box.height / 2) - (r.top - box.top + r.height / 2);
        jobs.push(anim(api, ghost, [
          { transform: 'none', borderRadius: '30px', opacity: 1 },
          { transform: 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + sx + ',' + sy + ')', borderRadius: '6px', opacity: 1, offset: 0.72 },
          { transform: 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + sx + ',' + sy + ')', borderRadius: '0px', opacity: 0 }
        ], window.WarmthMotion?.times.open ?? 450, SHEET));
        jobs.push(anim(api, dlg.querySelector('.wos-sw-in'), [{ opacity: 1 }, { opacity: 0 }], 160, 'ease-out'));
        jobs.push(anim(api, dlg, [{ backgroundColor: getComputedStyle(dlg).backgroundColor }, { backgroundColor: 'rgba(13,16,23,0)' }], 300, 'ease-out', 60));
      } else {
        jobs.push(anim(api, dlg.querySelector('.wos-sw-in'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate3d(0,14px,0) scale(.98)' }], 200, 'cubic-bezier(.4,0,.8,.4)'));
        jobs.push(anim(api, dlg, [{ opacity: 1 }, { opacity: 0 }], 220, 'ease-out', 40));
      }
      await Promise.all(jobs);
    }
    teardown(S);
  }
  function teardown(S) {
    if (S.disposed) return;
    S.disposed = true;
    S.off && S.off();
    S.dlg.getAnimations?.({ subtree: true }).forEach(drop);
    for (const [w, was] of S.inert || []) w.inert = was;
    S.inert?.clear();
    try { S.dlg.close(); } catch (e) { /* 略過 */ }
    S.dlg.remove();
    if (cur === S) cur = null;
  }
  // 外殼要求立刻收起（返回鍵、轉成寬螢幕）：不播動畫
  function close(now) {
    const S = cur;
    if (!S) return;
    if (now) { S.closing = true; teardown(S); } else dismiss(S);
  }

  // 切換期間，聊天可能剛移到背景，也可能已回到前景。收起時套用最新狀態。
  function holdInert(w, value) {
    if (!cur?.inert?.has(w)) return false;
    cur.inert.set(w, value);
    return true;
  }
  window.WarmthSwitcher = Object.freeze({ open, close, holdInert, isOpen: () => !!cur });
})();
