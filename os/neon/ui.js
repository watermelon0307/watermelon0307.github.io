// 新霓市・模組共用的介面元件（深藍黑、低飽和霓虹、毛玻璃，跟新霓市本體同一套樣子）
// 每個劇情／場所／小遊戲模組都用這裡的元件畫畫面，不要各自發明一套。
//   NeonUI.open({ kick, title, sub, onClose })         → 從底部升起的面板，回傳 { el, body, close(), setTitle(t, sub) }；可以疊（返回會關最上面那層）
//   NeonUI.card({ code, title, state, tone, art, desc, actions: [{ n, sub, run, dis, why }] })  → 互動物件卡（像企劃書 OL-001 便利商店冷藏櫃）
//   NeonUI.choice({ kick, title, text, art, choices: [{ n, hint, run, dis, why }], skip, onSkip })  → 事件對話框（選一個；可跳過）
//   NeonUI.btn(文字, run, { primary, ghost, dis, why, once })   → 按鈕；預設按一次就鎖住，避免連點重複結帳
//   NeonUI.chips([[值, 文字], …], 目前值, onPick)      → 一排可選的小膠囊
//   NeonUI.row({ title, sub, right, run, dis })          → 清單的一列
//   NeonUI.el(tag, { class, text, html, style, on… , aria… }, [子元素])
//   NeonUI.isOpen() / NeonUI.closeAll()
(function () {
  'use strict';
  if (window.NeonUI) return;
  var CSS = [
    '.nui-ov{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;justify-content:flex-end;background:rgba(4,3,16,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);font-family:"Noto Sans TC",system-ui,sans-serif;color:#F2F4FF;animation:nuiFade .22s ease}',
    '.nui-sh{position:relative;max-height:min(86vh,760px);display:flex;flex-direction:column;margin:0 auto;width:100%;max-width:560px;border-radius:26px 26px 0 0;background:linear-gradient(rgba(255,255,255,.07),rgba(255,255,255,0) 80px),rgba(14,10,38,.94);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14),0 -18px 50px rgba(0,0,0,.5);padding-bottom:env(safe-area-inset-bottom,0px);animation:nuiUp .28s cubic-bezier(.2,.8,.2,1)}',
    '.nui-hd{display:flex;align-items:flex-start;gap:10px;padding:18px 18px 10px}',
    '.nui-hd .t{flex:1;min-width:0}',
    '.nui-k{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;line-height:14px;font-weight:700;letter-spacing:.28em;color:#8FF6FF;text-transform:uppercase}',
    '.nui-h{font-size:20px;line-height:28px;font-weight:900;margin-top:2px;word-break:break-word}',
    '.nui-s{font-size:12.5px;line-height:18px;color:#A9B3D8;margin-top:2px}',
    '.nui-x{flex:none;width:44px;height:44px;border-radius:22px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.18);color:#E6E9FF;font-size:18px;line-height:44px;text-align:center;cursor:pointer;border:0}',
    '.nui-bd{overflow:auto;-webkit-overflow-scrolling:touch;padding:4px 16px 18px;scrollbar-width:none}',
    '.nui-bd::-webkit-scrollbar{display:none}',
    '.nui-p{font-size:14.5px;line-height:24px;color:#DDE2FF;margin:8px 2px}',
    '.nui-note{font-size:12px;line-height:18px;color:#8F98BE;margin:8px 2px}',
    '.nui-b{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:0 16px;border-radius:16px;border:0;font:inherit;font-size:15px;font-weight:700;color:#F2F4FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer;transition:transform .18s,opacity .2s}',
    '.nui-b:active{transform:scale(.97)}',
    '.nui-b.pri{background:linear-gradient(110deg,#FF4FD8,#9B6BFF 52%,#41E8FF);box-shadow:0 0 0 1px rgba(255,255,255,.28) inset,0 10px 26px -10px rgba(255,79,216,.7)}',
    '.nui-b[disabled]{opacity:.42;cursor:default}',
    '.nui-b .w{font-size:11px;font-weight:500;color:#C9CFEE}',
    '.nui-card{border-radius:22px;padding:14px;margin:8px 0;background:linear-gradient(rgba(255,255,255,.05),rgba(255,255,255,0) 70px),rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.nui-ch{display:flex;gap:12px;align-items:center}',
    '.nui-art{flex:none;width:64px;height:64px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:32px;background:radial-gradient(circle at 35% 30%,rgba(155,107,255,.55),rgba(65,232,255,.18) 70%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}',
    '.nui-art svg{width:48px;height:48px}',
    '.nui-code{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;letter-spacing:.2em;color:#8F98BE}',
    '.nui-ct{font-size:17px;font-weight:900;line-height:24px}',
    '.nui-st{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#A9B3D8;margin-top:2px}',
    '.nui-st i{width:7px;height:7px;border-radius:4px;background:#9BE38B;box-shadow:0 0 8px #9BE38B}',
    '.nui-st.warn i{background:#FFD86B;box-shadow:0 0 8px #FFD86B}.nui-st.off i{background:#7F88AE;box-shadow:none}.nui-st.bad i{background:#FF8C8C;box-shadow:0 0 8px #FF8C8C}',
    '.nui-acts{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
    '.nui-row{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:10px 14px;border-radius:16px;border:0;font:inherit;color:#F2F4FF;text-align:left;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);cursor:pointer}',
    '.nui-row .rt{flex:1;min-width:0}.nui-row .rt b{display:block;font-size:15px;font-weight:700}.nui-row .rt span{display:block;font-size:12px;color:#9AA3C6;margin-top:2px}',
    '.nui-row .rr{flex:none;font-size:13px;color:#C9CFEE}',
    '.nui-row[disabled]{opacity:.45;cursor:default}',
    '.nui-row:not([disabled]):active{transform:scale(.985)}',
    '.nui-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}',
    '.nui-chip{min-height:36px;padding:0 14px;border-radius:18px;border:0;font:inherit;font-size:13.5px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}',
    '.nui-chip[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}',
    '.nui-foot{display:flex;gap:10px;padding:10px 16px 16px}.nui-foot>*{flex:1}',
    '.nui-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}.nui-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
    '.nui-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;margin:8px 2px}.nui-kv dt{color:#8F98BE}.nui-kv dd{margin:0;color:#E6E9FF}',
    '@keyframes nuiUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}@keyframes nuiFade{from{opacity:0}to{opacity:1}}',
    '@media (prefers-reduced-motion:reduce){.nui-ov,.nui-sh{animation:none}}',
    '@media (min-width:700px){.nui-ov{justify-content:center}.nui-sh{border-radius:26px;margin-bottom:auto;margin-top:auto}}'
  ].join('\n');
  function css() { if (document.getElementById('nui-css')) return; var s = document.createElement('style'); s.id = 'nui-css'; s.textContent = CSS; document.head.appendChild(s); }

  function el(tag, a, kids) {
    var e = document.createElement(tag); a = a || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (/^on[A-Z]/.test(k)) e.addEventListener(k.slice(2).toLowerCase(), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var stack = [];
  function onKey(e) { if (e.key === 'Escape' && stack.length) { e.preventDefault(); stack[stack.length - 1].close(); } }
  function open(o) {
    css(); o = o || {};
    var prev = document.activeElement;
    var title = el('div', { class: 'nui-h', text: o.title || '' }), sub = el('div', { class: 'nui-s', text: o.sub || '' });
    var x = el('button', { class: 'nui-x', 'aria-label': o.closeLabel || '關閉', text: o.back ? '‹' : '×' });
    var hd = el('div', { class: 'nui-hd' }, [el('div', { class: 't' }, [o.kick ? el('div', { class: 'nui-k', text: o.kick }) : null, title, sub]), x]);
    var body = el('div', { class: 'nui-bd' });
    var sh = el('div', { class: 'nui-sh', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || '新霓市' }, [hd, body]);
    var ov = el('div', { class: 'nui-ov' }, [sh]);
    if (!o.title) title.style.display = 'none'; if (!o.sub) sub.style.display = 'none';
    var h = {
      el: sh, body: body, closed: false,
      setTitle: function (t, s) { title.textContent = t || ''; title.style.display = t ? '' : 'none'; if (s != null) { sub.textContent = s; sub.style.display = s ? '' : 'none'; } },
      foot: function (kids) { var f = el('div', { class: 'nui-foot' }, kids); sh.appendChild(f); return f; },
      clear: function () { body.innerHTML = ''; var f = sh.querySelector('.nui-foot'); if (f) f.remove(); body.scrollTop = 0; },
      close: function (why) {
        if (h.closed) return; h.closed = true;
        var i = stack.indexOf(h); if (i >= 0) stack.splice(i, 1);
        ov.remove(); if (!stack.length) document.removeEventListener('keydown', onKey);
        try { if (prev && prev.focus) prev.focus(); } catch (e) {}
        if (o.onClose) try { o.onClose(why || 'close'); } catch (e) { console.warn('[新霓市介面]', e); }
      }
    };
    x.addEventListener('click', function () { h.close('x'); });
    if (o.tapOut !== false) ov.addEventListener('click', function (e) { if (e.target === ov) h.close('out'); });
    if (!stack.length) document.addEventListener('keydown', onKey);
    stack.push(h); document.body.appendChild(ov);
    setTimeout(function () { try { x.focus({ preventScroll: true }); } catch (e) {} }, 30);
    return h;
  }

  // 按鈕：預設 once（按一次就鎖住，結帳、領獎這類一定要），要能重複按的傳 once:false
  function btn(n, run, o) {
    o = o || {};
    var b = el('button', { class: 'nui-b' + (o.primary ? ' pri' : ''), type: 'button' }, [n, o.why && o.dis ? el('span', { class: 'w', text: '（' + o.why + '）' }) : null]);
    if (o.dis) b.disabled = true;
    b.addEventListener('click', function () { if (b.disabled) return; if (o.once !== false) b.disabled = true; try { run && run(b); } catch (e) { console.warn('[新霓市介面]', e); b.disabled = false; } });
    return b;
  }
  function row(o) {
    var r = el('button', { class: 'nui-row', type: 'button' }, [o.icon ? el('span', { text: o.icon, style: { fontSize: '22px' }, 'aria-hidden': 'true' }) : null, el('span', { class: 'rt' }, [el('b', { text: o.title || '' }), o.sub || (o.dis && o.why) ? el('span', { text: o.dis && o.why ? o.why : o.sub }) : null]), o.right != null ? el('span', { class: 'rr', text: String(o.right) }) : el('span', { class: 'rr', text: '›', 'aria-hidden': 'true' })]);
    if (o.dis) r.disabled = true;
    r.addEventListener('click', function () { if (r.disabled) return; if (o.once) r.disabled = true; try { o.run && o.run(r); } catch (e) { console.warn('[新霓市介面]', e); } });
    return r;
  }
  // tone：ok（可使用）warn（冷卻中、缺少材料、需要維護）off（未解鎖、暫停營業）bad（故障）
  function card(o) {
    var st = o.state ? el('div', { class: 'nui-st ' + (o.tone || 'ok') }, [el('i', { 'aria-hidden': 'true' }), o.state]) : null;
    var art = el('div', { class: 'nui-art', 'aria-hidden': 'true' }); if (o.art && /^\s*</.test(o.art)) art.innerHTML = o.art; else art.textContent = o.art || '◆';
    var c = el('div', { class: 'nui-card' }, [el('div', { class: 'nui-ch' }, [art, el('div', { style: { minWidth: 0 } }, [o.code ? el('div', { class: 'nui-code', text: o.code }) : null, el('div', { class: 'nui-ct', text: o.title || '' }), st])])]);
    if (o.desc) c.appendChild(el('p', { class: 'nui-p', text: o.desc }));
    if (o.actions && o.actions.length) c.appendChild(el('div', { class: 'nui-acts' }, o.actions.map(function (a) { return row({ title: a.n, sub: a.sub, right: a.right, dis: a.dis, why: a.why, run: a.run, once: a.once, icon: a.icon }); })));
    return c;
  }
  function chips(opts, cur, pick) {
    var w = el('div', { class: 'nui-chips', role: 'group' });
    opts.forEach(function (o) { var b = el('button', { class: 'nui-chip', type: 'button', 'aria-pressed': String(o[0] === cur), text: o[1] }); b.addEventListener('click', function () { [].forEach.call(w.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); pick(o[0]); }); w.appendChild(b); });
    return w;
  }
  // 事件對話框：選完就關（choice.run 自己決定要不要再開下一層）；skip:true 會多一顆「跳過這則」
  function choice(o) {
    var h = open({ kick: o.kick, title: o.title, sub: o.sub, onClose: o.onClose, tapOut: false });
    if (o.art) h.body.appendChild(el('div', { class: 'nui-art', style: { width: '72px', height: '72px', fontSize: '38px', margin: '4px 2px 6px' }, text: o.art, 'aria-hidden': 'true' }));
    String(o.text || '').split('\n').filter(Boolean).forEach(function (t) { h.body.appendChild(el('p', { class: 'nui-p', text: t })); });
    var box = el('div', { class: 'nui-acts' }); h.body.appendChild(box);
    var done = false;
    (o.choices || []).forEach(function (c) {
      box.appendChild(row({ title: c.n, sub: c.hint, dis: c.dis, why: c.why, run: function () { if (done) return; done = true; h.close('pick'); try { c.run && c.run(); } catch (e) { console.warn('[新霓市介面]', e); } } }));
    });
    if (o.skip) box.appendChild(row({ title: o.skipText || '跳過這則', sub: o.skipHint || '不看這段，什麼都不會改變', run: function () { if (done) return; done = true; h.close('skip'); if (o.onSkip) try { o.onSkip(); } catch (e) {} } }));
    return h;
  }
  window.NeonUI = {
    v: 1, el: el, open: open, btn: btn, row: row, card: card, chips: chips, choice: choice,
    p: function (t) { return el('p', { class: 'nui-p', text: t }); },
    note: function (t) { return el('p', { class: 'nui-note', text: t }); },
    bar: function (pct) { return el('div', { class: 'nui-bar', role: 'progressbar', 'aria-valuenow': String(Math.round(pct)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [el('i', { style: { width: Math.max(0, Math.min(100, pct)) + '%' } })]); },
    kv: function (pairs) { var d = el('dl', { class: 'nui-kv' }); pairs.forEach(function (p) { d.appendChild(el('dt', { text: p[0] })); d.appendChild(el('dd', { text: String(p[1]) })); }); return d; },
    isOpen: function () { return stack.length > 0; },
    closeAll: function () { stack.slice().reverse().forEach(function (h) { h.close('all'); }); }
  };
})();
