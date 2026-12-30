/* Private and group chats share this small entry. Scene rendering, art,
   voice and profile requests belong to the selected room only. */
(function () {
  'use strict';
  const W = window.WOS;
  if (!W || window.WarmthVN) return;
  var IS_GROUP = /\/Group\.html(?:$|[?#])/.test(location.pathname + location.search) || !!window.GR;
  // ---------- 偏好（這台裝置） ----------
  var KEY = 'warmth.vn.v1';
  function prefs() {
    var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    var obj = function (x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
    return {
      def: o.def === true, on: obj(o.on), seen: obj(o.seen), tip: obj(o.tip),
      speed: ['slow', 'mid', 'fast', 'now'].indexOf(o.speed) >= 0 ? o.speed : 'mid',
      dwell: ['short', 'mid', 'long'].indexOf(o.dwell) >= 0 ? o.dwell : 'mid',
      box: ['light', 'mid', 'dense'].indexOf(o.box) >= 0 ? o.box : 'mid',
      scene: ['auto', 'night', 'dusk', 'day', 'dawn'].indexOf(o.scene) >= 0 ? o.scene : 'auto',
      amb: ['off', 'low', 'mid'].indexOf(o.amb) >= 0 ? o.amb : 'off',
      voice: o.voice !== false, lips: o.lips !== false, l2d: o.l2d !== false, wide: o.wide !== false, hint: o.hint === true, split: o.split !== false, raw: o.raw === true,
      // 介面與背景包（vn-skin.js，只存在這台裝置）：skin＝用哪一包；bg[聊天室]＝這段聊天固定用哪張背景（沒有＝依時段）
      // skin：''＝還沒選過（用內建的空盒子）、'none'＝餘溫原本的樣子、'b:…' 內建、'u:…' 這台裝置匯入的
      skin: typeof o.skin === 'string' && /^(u:\w+|b:[\w-]+|none)$/.test(o.skin) ? o.skin : '', bg: obj(o.bg)
    };
  }
  function setPrefs(fn) { var p = prefs(); fn(p); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* 空間不夠就算了 */ } return p; }
  function isOn(convId) { var p = prefs(); return convId && Object.prototype.hasOwnProperty.call(p.on, convId) ? !!p.on[convId] : p.def; }
  const IC = {
    story: 'M3.5 9.5h17v9.5h-17zM5.5 9.5V6.8h6.2v2.7M7 13.5h10M7 16.3h6',
  };
  const style=document.createElement('style');
  style.textContent=`
/* 群聊標題列上的切換鈕（一對一的切換在輸入框上面那排快捷鈕）；點擊範圍至少 44px */
.vn-gtoggle { position: relative; }
.vn-gtoggle::after { content: ''; position: absolute; inset: -2px; }
.vn-gtoggle svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.vn-gtoggle[aria-pressed="true"] { background: rgba(255, 255, 255, .14); }
/* 一對一：快捷鈕換成細線圖示，點擊範圍往上下各撐 4px（外觀、版面不變） */
.vn-chipbtn { position: relative; }
/* 視覺小說快捷鈕的圖示改由 Main 的快捷鈕自己畫（彩色線條圖示，跟其他快捷鈕一致），這裡不再用 ::before 疊一個 */
.vn-chipbtn::after { content: ''; position: absolute; left: -2px; right: -2px; top: -4px; bottom: -4px; }
.ns:has(> .vn-chipbtn) { padding-top: 4px !important; padding-bottom: 4px !important; margin-top: -4px !important; margin-bottom: 4px !important; }
  `;
  document.head.appendChild(style);

  // Reuse both downloads across room changes. Do not share the user's
  // pending action. A late response may cache code but never reopen a room.
  let scripts, styles, stage, pending, resume;
  let destroyed=false, closing=false, lastCid='', autoFor='', canAuto=false;
  function sceneAsset(js) {
    if (js ? window.YWCreateVNStage : document.getElementById('vn-css')?.sheet) return Promise.resolve();
    if (js ? scripts : styles) return js ? scripts : styles;
    const el=document.createElement(js ? 'script' : 'link');
    if (js) el.src='vn.js';
    else { el.rel='stylesheet'; el.id='vn-css'; el.href='vn.css'; }
    const task=new Promise((resolve,reject)=>{
      const timer=setTimeout(failed,12000);
      function release() {
        clearTimeout(timer);
        el.onload=el.onerror=null;
        if (js) scripts=null; else styles=null;
      }
      function failed() {
        release();
        el.remove();
        reject(new Error(js?'vn.js':'vn.css'));
      }
      el.onerror=failed;
      el.onload=()=>{
        if (js ? typeof window.YWCreateVNStage!=='function' : !el.sheet) return failed();
        release();
        resolve();
      };
    });
    if (js) scripts=task; else styles=task;
    document.head.appendChild(el);
    return task;
  }

  function visible() {
    const classes=document.documentElement.classList;
    if (destroyed || closing || document.hidden ||
        classes.contains('wos-covered') || classes.contains('wos-parked')) return false;
    // The host can finish a transition before the extension is installed.
    return window.frameElement?.closest('.wos-win')?.style.visibility!=='hidden';
  }
  function valid(req) {
    return pending===req && visible() && W.isCurrentProfile() &&
      W.draftOwner()===req.owner && req.src.convId()===req.id;
  }
  function retire(req) {
    if (!req || pending!==req) return;
    clearTimeout(req.message);
    clearTimeout(req.timeout);
    pending=null;
    syncToggle();
  }
  function failed(req) {
    const tell=valid(req);
    retire(req);
    if (tell) W.toast('視覺小說暫時無法載入。可以繼續聊天，或再點一次重試。');
  }
  function request(src,manual) {
    const id=src?.convId();
    if (!id || !visible() || !W.isCurrentProfile()) return;
    if (pending && valid(pending)) return pending.job;
    retire(pending);
    stage?.sync();
    if (stage?.active) return;
    const req=pending={src,id,owner:W.draftOwner()};
    autoFor=id;
    syncToggle();
    if (manual) req.message=setTimeout(()=>{
      if (valid(req)) W.toast('正在載入視覺小說…');
    },400);
    req.timeout=setTimeout(()=>failed(req),22000);
    req.job=Promise.all([sceneAsset(true),sceneAsset(false)]).then(()=>{
      if (!valid(req) || (!manual && (!isOn(id) || src.under()))) return;
      if (!stage) stage=window.YWCreateVNStage({prefs,setPrefs,syncToggle,host:src.host,group:IS_GROUP,under:src.under});
      return stage.open(()=>valid(req));
    }).then(()=>{
      if (manual && valid(req) && stage?.active) setPrefs(p=>{p.on[id]=true;});
      retire(req);
    }).catch(()=>failed(req));
    return req.job;
  }
  function dismiss() {
    retire(pending);
    stage?.close();
  }
  function changed(src) {
    const cid=src.convId();
    if (pending && !valid(pending)) retire(pending);
    if (stage?.active) stage.sync();
    if (cid!==lastCid) {
      lastCid=cid;
      autoFor='';
      canAuto=!!cid && isOn(cid);
    }
    if (canAuto && !stage?.active && !pending && cid!==autoFor && visible() && !src.under()) request(src,false);
  }
  window.addEventListener('storage',e=>{
    if (e.key && e.key!==KEY || !lastCid || destroyed) return;
    const enabled=isOn(lastCid);
    if (enabled===canAuto) return;
    canAuto=enabled;
    autoFor='';
    wake();
  });
  function suspend() {
    if (pending) { autoFor=''; retire(pending); }
  }
  function wake() { if (visible() && resume) resume(); }
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():wake());
  for (const type of ['wos:covered','wos:hidden']) document.addEventListener(type,suspend);
  document.addEventListener('wos:uncovered',wake);
  window.addEventListener('wos:closing',()=>{ closing=true; suspend(); });
  document.addEventListener('wos:shown',()=>{ closing=false; wake(); });
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',wake);
  function leave() { destroyed=true; suspend(); stage?.dispose(); }
  window.addEventListener('wos:discard',leave);
  W.onOwnerChange?.(leave);

  // 群聊：標題列上一顆切換鈕（群聊的標題列有空間）；一對一：輸入框上面那排快捷鈕的第一個、「更多」裡也有
  var TOGGLE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + IC.story + '"/></svg>';
  var toggleBtn = null, curSrc = null;
  function syncToggle() {
    curSrc?.watchStage?.(!!stage?.active);
    if (!toggleBtn || !curSrc) return;
    var on = !!stage?.active;
    toggleBtn.setAttribute('aria-busy', pending ? 'true' : 'false');
    toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    toggleBtn.setAttribute('aria-label', on ? '回到一般聊天' : '切換成視覺小說模式');
    toggleBtn.title = on ? '回到一般聊天' : '視覺小說模式';
  }
  function toggleFor(src) {
    if (stage?.active) { dismiss(); return; }
    // Keep playback unlock inside the user gesture on mobile Safari.
    try { window.top.YWAudioUnlock?.(); } catch {}
    try { window.top.YWVoiceOut?.unlock?.(); } catch {}
    return request(src,true);
  }
  function makeToggle(src, cls) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.innerHTML = TOGGLE_ICON;
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggleFor(src); });
    toggleBtn = b; curSrc = src; syncToggle();
    return b;
  }

  var CHIP_NAME = '視覺小說模式';
  function mainHook(inst) {
    if (!W.live || !inst || inst.__vn) return;
    inst.__vn = true;
    const src={
      host:inst,
      conv:()=>inst.__live?.convOf?.[inst.state.who],
      convId:()=>inst.state.view==='chat' ? src.conv()?.id || '' : '',
      under: function () {
        var s = inst.state || {};
        if (s.call || s.prof || s.side || s.lkOn || s.stkMgr || s.stkDet || s.rpv || s.tfv || s.pay || s.sheet || s.ctPv) return true;
        var r = W.root();
        return !!(r && r.querySelector('.xp-ov, .xm-sheet'));
      },
    };
    curSrc = src;
    // React updates run tick() directly. Only observe external overlays
    // while a stage is mounted, never in an ordinary conversation.
    let root=null, mo=null;
    src.watchStage=on=>{
      const node=on && window.MutationObserver ? W.root() : null;
      if (node===root) return;
      mo?.disconnect();
      root=node;
      if (node) {
        mo=new MutationObserver(()=>{ if (stage?.active) stage.sync(); });
        mo.observe(node,{childList:true});
      }
    };
    // 切換放在輸入框上面那排快捷鈕的第一個（聊天室標題列已經很滿，再塞一顆會把名字擠成「沈…」）
    function tick() {
      changed(src);
      if (lastCid) markChip();
    }
    // 快捷鈕：換成細線圖示（和舞台同一套線條），點擊範圍撐到 44px（外觀不變）
    var chipEl = null, rows = null;
    function markChip() {
      if (chipEl && chipEl.isConnected && chipEl.classList.contains('vn-chipbtn') && chipEl.textContent === CHIP_NAME) return;
      var r = W.root(); if (!r) return;
      rows = rows || r.getElementsByClassName('ns');   // 即時集合，不必每次掃整棵樹
      for (var i = 0; i < rows.length; i++) {
        var b = rows[i].firstElementChild;
        if (rows[i].id !== 'msglist' && b && b.tagName === 'BUTTON' && b.textContent.trim() === CHIP_NAME) { chipEl = b; b.classList.add('vn-chipbtn'); b.setAttribute('aria-label', '切換成視覺小說模式'); return; }
      }
    }
    var oCdu = inst.componentDidUpdate;
    inst.componentDidUpdate = function () { if (oCdu) oCdu.apply(this, arguments); try { tick(); } catch (e) { console.warn('[vn]', e); } };
    // 「更多」裡也放一個入口
    var oVals = inst.renderVals;
    inst.renderVals = function () {
      var v = oVals.apply(this, arguments);
      try {
        if (W.live && src.conv() && v && Array.isArray(v.chips) && v.chips.length && !v.chips.some(function (c) { return c && c.__vn; })) {
          var hl = v.chips[0];
          v.chips = [{ __vn: true, name: CHIP_NAME, ic: 'M3.5 5.5h6a2.5 2.5 0 0 1 2.5 2.5v11a2 2 0 0 0-2-2H3.5zM20.5 5.5h-6A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6.5z', icD: 'block', icC: '#8A6BD1', run: function () { toggleFor(src); }, bg: hl.bg, ring: hl.ring, ink: hl.ink }].concat(v.chips);
        }
        if (v && Array.isArray(v.tools) && !v.tools.some(function (t) { return t && t.__vn; })) v.tools = v.tools.concat([{ __vn: true, n: '視覺小說', icon: IC.story, bg: 'linear-gradient(135deg, rgba(178,190,255,.3), rgba(120,132,200,.22))', ic: '#DCE2FF', btn: true, link: false, href: '', run: function () { inst.setState({ sheet: '' }); toggleFor(src); } }]);
      } catch (e) { /* 略過 */ }
      return v;
    };
    resume=tick;
    tick();
    // The extension may finish loading after the room's first render.
    if (lastCid && !chipEl) inst.forceUpdate?.();
  }

  function groupHook() {
    var GR = window.GR;
    if (!GR || !GR.S || GR.__vn) return false;
    GR.__vn = true;
    const view=document.getElementById('gview');
    const src={
      host:GR,
      convId:()=>GR.S.view==='room' ? GR.S.conv?.id || '' : '',
      under:()=>{ const el=document.getElementById('gsheet'); return !!(el && !el.hidden); }
    };
    curSrc=src;
    function placeToggle() {
      if (toggleBtn && toggleBtn.isConnected) return;
      var bar = view && view.querySelector('.g-roombar'); if (!bar) return;
      if (bar.classList.contains('cr-top')) {   // 跟著聊天主題的群：頂欄跟私聊一樣三顆鈕，入口放在「更多」裡
        var tray = view.querySelector('#gtools'); if (!tray || tray.querySelector('.vn-gtool')) return;
        var tile = document.createElement('button'); tile.type = 'button'; tile.className = 'cr-tool vn-gtool';
        tile.innerHTML = '<span class="cr-tool-ic" style="flex:none"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.story + '"/></svg></span>視覺小說';
        tile.addEventListener('click', function () { var plus = view.querySelector('[data-g="tools"]'); if (plus) plus.click(); toggleFor(src); });
        tray.insertBefore(tile, tray.querySelector('input')); curSrc = src; return;
      }
      var anchor = bar.querySelector('[data-g="search"]'); if (!anchor) return;
      var b = toggleBtn && curSrc === src ? toggleBtn : makeToggle(src, 'g-ic vn-gtoggle');
      bar.insertBefore(b, anchor);
      syncToggle();
    }
    function tick() {
      placeToggle();
      changed(src);
    }
    resume=tick;
    // 群組頁換畫面時整個 #gview 重畫：看它的子節點就知道（不輪詢）
    if (view && window.MutationObserver) new MutationObserver(tick).observe(view, { childList: true });
    var sh = document.getElementById('gsheet');
    if (sh && window.MutationObserver) new MutationObserver(function () { changed(src); }).observe(sh, { attributes: true, attributeFilter: ['hidden'] });
    tick();
    return true;
  }

  window.WarmthVN = {
    open:()=>request(curSrc,true),
    close:dismiss,
    get active() { return !!stage?.active; },
    get state() { return stage?.state || null; },
    advance() { if (stage?.active) stage.advance(); },
    prefs
  };
  if (IS_GROUP) { if (!groupHook()) { var tries = 0, gt = setInterval(function () { if (groupHook() || ++tries > 40) clearInterval(gt); }, 250); } }
  else W.adapt('Main', mainHook);
})();
