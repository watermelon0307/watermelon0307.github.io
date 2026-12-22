/* 餘溫大富翁 · 介面與流程（os/tycoon-app.js）
   收藏館（選世界）→ 大廳（入座、規則）→ 對局（3D 沙盤＋HUD）→ 結算。
   規則：TycoonEngine（只從 legal() 給的選項裡挑）；AI：TycoonAI；3D：tycoon-3d.js（進對局時才載入）。
   存檔：localStorage 'tycoon-v3'（自動）、'tycoon-slot-1..3'（手動）；舊版 'tycoon-save'（v2）會自動轉換。
   戰績：'tycoon-records'。AI 台詞：POST /api/ai/design（8 秒沒回就用內建台詞）；角色：GET /api/characters。 */
(function () {
  'use strict';
  const E = window.TycoonEngine, D = window.TycoonData, AI = window.TycoonAI;
  if (!E || !D || !AI) return;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $n = (n) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const kfmt = (n) => (Math.abs(n) >= 10000 ? (n / 1000).toFixed(Math.abs(n) % 1000 ? 1 : 0) + 'K' : Math.round(n).toLocaleString('en-US'));
  const ls = (k, v) => { try { if (v === undefined) { const t = localStorage.getItem(k); return t ? JSON.parse(t) : null; } if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } };
  const ico = (id, cls) => `<svg class="${cls || ''}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ───── 外殼（WARMTH OS）：角色庫、AI 服務 ───── */
  let host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  function api(path, opts) {
    if (!host || !host.fetch) return Promise.reject(new Error('offline'));
    opts = opts || {};
    const init = { method: opts.body !== undefined ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' } };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return host.fetch(path, init).then((res) => res.text().then((t) => { let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; } if (!res.ok) throw new Error((d && d.error) || 'HTTP ' + res.status); return d; }));
  }
  const DATA = { chars: null, mock: true, loading: null };
  function loadChars() {
    if (DATA.loading) return DATA.loading;
    const p1 = api('/api/characters').then((r) => {
      const list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter((c) => c && c.id && c.name && c.kind !== 'npc').map((c) => ({ id: c.id, name: String(c.name).slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', data: c.data || {} }));
    }).catch(() => { DATA.chars = []; });
    const p2 = api('/api/providers').then((r) => { const a = r && r.active; DATA.mock = !(a && a.provider && a.provider !== 'mock'); }).catch(() => { DATA.mock = true; });
    DATA.loading = Promise.all([p1, p2]);
    return DATA.loading;
  }
  // 內建客座玩家（沒有角色庫時；全是原創的名字與個性）
  const GUESTS = [['Echo', '溫柔細心，喜歡慢慢觀察', 'cooperator'], ['Nova', '好勝又愛冒險', 'adventurer'], ['小夜', '安靜、算得很精', 'strategist'], ['阿澈', '直爽，愛蓋房子', 'architect'], ['米亞', '愛收集漂亮東西', 'collector'], ['Kai', '喜歡推理與解謎', 'detective'], ['星野', '點子很多的創作者', 'creative'], ['Luna', '第一次玩，很認真', 'beginner'], ['白川', '佛系，開心就好', 'casual'], ['Iris', '凡事都要拿第一', 'competitor']];
  const guest = (i) => { const g = GUESTS[i % GUESTS.length]; return { id: 'guest_' + i, name: g[0], avatar: '', guest: true, data: { persona: g[1] }, arch0: g[2] }; };

  /* ───── 世界介紹（收藏館） ───── */
  const META = {
    rose: { en: 'ROSE NOCTURNE', tag: '午夜劇院・古董・玫瑰莊園', note: '每五輪一次午夜：密道打開、解謎獎勵加倍。蒐集古董、修復、展出。', icon: 'g-rose' },
    ocean: { en: 'DEEP DREAM', tag: '海底列車・水母花園・水晶宮', note: '潮汐漲落改變租金與路線，三層海域，深海直達車，探索海洋生物。', icon: 'g-jelly' },
    neon: { en: 'NEON CITY', tag: '金融中心・霓虹・晝夜車流', note: '168 格的大城市：企業六級、七項城市指數，白天與夜晚的生意不一樣。', icon: 'g-tower' }
  };
  const SURF = [['wood', '木紋'], ['glass', '玻璃'], ['marble', '大理石'], ['felt', '絨布']];
  const EMO = ['😆', '😮', '😭', '👏', '😤', '🙏', '❤️', '🤔'];

  const app = { el: null, ctx: {}, screen: 'menu', S: null, meta: [], opt: {}, scene: null, looping: false, speed: 1, lobby: null, logN: 0, talkAt: 0, talkBusy: false, wait: null, visible: false };
  window.__tycoon = app;
  const Snd = () => (window.__tySnd || { ui() {}, lock() {}, coin() {}, chime() {}, card() {}, bad() {}, win() {}, step() {}, hit() {}, unlock() {} });

  /* ───── 骨架 ───── */
  function mount(el, ctx) {
    app.el = el; app.ctx = ctx || {};
    el.innerHTML = `
      <div class="ty-scr ty-menu" id="tyMenu"></div>
      <div class="ty-scr ty-lobby" id="tyLobby" hidden></div>
      <div class="ty-scr ty-game" id="tyGame" hidden>
        <div class="ty-stage" id="tyStage"></div>
        <header class="ty-top" id="tyTop">
          <button type="button" class="ty-ib" data-a="gmenu" aria-label="選單">${ico('i-menu')}</button>
          <div class="ty-title"><b id="tyWorld"></b><span id="tyRound"></span></div>
          <div class="ty-views" role="group" aria-label="鏡頭">
            <button type="button" data-a="view" data-v="follow" aria-label="跟隨棋子" title="跟隨棋子">${ico('i-target')}</button>
            <button type="button" data-a="view" data-v="tilt" aria-label="45 度全景" title="45 度全景">${ico('i-3d')}</button>
            <button type="button" data-a="view" data-v="top" aria-label="俯視" title="俯視">${ico('i-map')}</button>
          </div>
        </header>
        <div class="ty-pls" id="tyPls"></div>
        <div class="ty-says" id="tySays" aria-live="polite"></div>
        <div class="ty-banner" id="tyBanner" hidden><span class="bi"></span><b></b><span class="bt"></span></div>
        <footer class="ty-bar" id="tyBar">
          <p class="ty-now" id="tyNow"></p>
          <div class="ty-acts" id="tyActs"></div>
          <nav class="ty-tools" id="tyTools" aria-label="動作與資訊"></nav>
        </footer>
        <div class="ty-flys" id="tyFlys" aria-hidden="true"></div>
        <div class="ty-load" id="tyLoad" hidden><div class="ty-load-in"><p class="k" id="tyLoadW"></p><div class="bar"><i id="tyLoadB"></i></div><p class="t" id="tyLoadT">讀取中</p></div></div>
      </div>
      <div class="ty-sheet" id="tySheet" hidden><div class="ty-scrim" data-close></div><div class="ty-panel" id="tyPanel" role="dialog" aria-modal="true"></div></div>
      <div class="ty-toasts" id="tyToasts" aria-live="polite"></div>`;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    // 長按自己的頭像：送出表情（取代原本的表情按鈕）
    let pressT = 0, px0 = 0, py0 = 0;
    el.addEventListener('pointerdown', (e) => {
      const pl = e.target.closest('.ty-pl.me'); if (!pl) return;
      px0 = e.clientX; py0 = e.clientY; clearTimeout(pressT);
      pressT = setTimeout(() => { app.pressAt = Date.now(); reactPop(pl); }, 450);
    });
    el.addEventListener('pointermove', (e) => { if (pressT && Math.hypot(e.clientX - px0, e.clientY - py0) > 10) { clearTimeout(pressT); pressT = 0; } });
    ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { clearTimeout(pressT); pressT = 0; }, true));
    el.addEventListener('contextmenu', (e) => { if (e.target.closest('.ty-pl')) e.preventDefault(); });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => requestAnimationFrame(insets));
      ['#tyPls', '#tyBar', '#tyTop'].forEach(s => ro.observe($(s)));
    }
    toolsUI([]);
    menu();
  }
  function shellHooks() {
    if (app.hooked) return; app.hooked = true;
    window.addEventListener('wos:cover', () => { document.documentElement.classList.add('wos-covered'); document.dispatchEvent(new CustomEvent('wos:covered')); });
    window.addEventListener('wos:uncover', () => { document.documentElement.classList.remove('wos-covered'); document.dispatchEvent(new CustomEvent('wos:uncovered')); });
    const pause = () => { save(); if (app.scene) app.scene.stage.stop(); };
    const resume = () => {
      if (isActive() && app.scene && !app.loading) { app.scene.stage.start(); insets(); if (!app.looping && !app.S.over) loop(); }
    };
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    document.addEventListener('wos:covered', pause);
    document.addEventListener('wos:uncovered', resume);
    window.addEventListener('pagehide', e => { pause(); if (!e.persisted) releaseScene(); });
    window.addEventListener('pageshow', resume);
  }
  function isActive() {
    return !!(app.visible && app.S && app.screen === 'game' && !document.hidden && !document.documentElement.classList.contains('wos-covered'));
  }
  function worldAttr() {
    const h = document.documentElement;
    if (!app.visible) { delete h.dataset.world; return; }
    h.dataset.world = app.screen === 'menu' ? 'hall' : app.screen === 'lobby' ? (app.lobby ? app.lobby.wk : 'hall') : (app.scene && app.scene.world) || (app.S ? curWorld() : 'hall');
  }
  function show(screen) {
    app.screen = screen;
    $('#tyMenu').hidden = screen !== 'menu'; $('#tyLobby').hidden = screen !== 'lobby'; $('#tyGame').hidden = screen !== 'game';
    app.el.dataset.screen = screen;
    document.documentElement.classList.toggle('ty-playing', screen === 'game' && app.visible);
    worldAttr();
    if (app.scene) { if (screen === 'game') app.scene.stage.start(); else app.scene.stage.stop(); }
  }

  /* ───── 收藏館 ───── */
  function savedGame() {
    const v3 = ls('tycoon-v3'); if (v3 && v3.S && !v3.S.over) return v3;
    const v2 = ls('tycoon-save');
    if (v2 && v2.G && !v2.G.over) { try { const S = E.migrate(v2.G, {}); return { S, meta: S.players.map(() => ({})), opt: {}, migrated: true }; } catch (e) { return null; } }
    return null;
  }
  const WK = ['rose', 'ocean', 'neon'];
  function menu() {
    const sv = savedGame(), rec = ls('tycoon-records') || { games: [], stats: {} }, st = rec.stats || {};
    const slots = [1, 2, 3].filter((k) => { const x = ls('tycoon-slot-' + k); return x && x.S; }).length;
    $('#tyMenu').dataset.on = app.menuOn || 'rose';
    $('#tyMenu').innerHTML = `
      <div class="ty-hall" aria-hidden="true"><i class="h-rose"></i><i class="h-ocean"></i><i class="h-neon"></i></div>
      <div class="ty-mhead"><p class="kick">餘溫・世界大富翁</p><h1>TYCOON WORLD</h1><p class="sub">三座微縮世界陳列在收藏館裡。選一座，走進去。</p></div>
      <div class="ty-worlds" id="tyWorlds">${WK.map((wk) => { const w = D.byKey[wk], m = META[wk], n = (st[wk] && st[wk].p) || 0; return `
        <button type="button" class="ty-wcard w-${wk}" data-a="world" data-v="${wk}" aria-label="${esc(w.name)}：${esc(m.tag)}">
          <span class="pv"><img alt="" decoding="async" src="tycoon-${wk}.webp"><span class="pv-art"></span><span class="pv-ic">${ico(m.icon)}</span><span class="pv-sheen"></span><span class="chip"><i>${w.n} 格</i><i>${w.districts.length} 區</i></span></span>
          <span class="bd"><span class="en">${m.en}</span><b>${esc(w.name)}</b><span class="tag">${esc(m.tag)}</span><span class="note">${esc(m.note)}</span>
            <span class="go"><span>${n ? '玩過 ' + n + ' 局・' : ''}走進去</span>${ico('i-arrow')}</span></span>
        </button>`; }).join('')}</div>
      <div class="ty-dots" role="tablist" aria-label="世界">${WK.map((wk) => `<button type="button" role="tab" data-a="dot" data-v="${wk}" aria-label="${esc(D.byKey[wk].name)}"><i></i></button>`).join('')}</div>
      <div class="ty-mfoot">
        ${sv ? `<button type="button" class="ty-btn pri" data-a="resume">${ico('i-flag')}<span>繼續上一局 · ${esc(D.byKey[sv.S.worlds[0]].name)}${sv.S.mode === 'linked' ? '（三界）' : ''} 第 ${sv.S.round} 輪</span></button>` : ''}
        <div class="ty-sec">
          <button type="button" data-a="linked">${ico('i-shuffle')}<span><b>三界連動</b><small>同時經營三座城</small></span></button>
          <button type="button" data-a="slots">${ico('i-box')}<span><b>存檔</b><small>${slots ? slots + ' 個欄位有存檔' : '讀取存檔欄位'}</small></span></button>
          <button type="button" data-a="records">${ico('i-star')}<span><b>戰績</b><small>${st.played ? st.played + ' 局・勝 ' + (st.won || 0) : '還沒有紀錄'}</small></span></button>
        </div>
      </div>`;
    show('menu');
    menuFx();
  }
  /** 卡片橫向滑動：中間那張放大、其他縮小變淡；預覽圖與文字有視差；頁碼點跟著走；背景換成那個世界的光 */
  function menuFx() {
    const box = $('#tyWorlds'), mn = $('#tyMenu'); if (!box) return;
    const cards = $$('.ty-wcard', box), dots = $$('.ty-dots button', mn);
    let raf = 0;
    const slide = () => box.scrollWidth > box.clientWidth + 4;
    const upd = () => {
      raf = 0;
      const r = box.getBoundingClientRect(), cx = r.left + r.width / 2, sl = slide();
      let best = null, bd = 1e9;
      cards.forEach((c) => {
        const q = c.getBoundingClientRect(), p = sl ? clamp((q.left + q.width / 2 - cx) / Math.max(1, q.width + 14), -1.5, 1.5) : 0;
        c.style.setProperty('--p', REDUCE ? 0 : p.toFixed(3)); c.style.setProperty('--q', (1 - Math.min(1, Math.abs(p))).toFixed(3));
        if (sl && Math.abs(p) < bd) { bd = Math.abs(p); best = c.dataset.v; }
      });
      if (best) { app.menuOn = best; mn.dataset.on = best; }
      dots.forEach((d) => d.setAttribute('aria-current', String(d.dataset.v === (app.menuOn || 'rose'))));
    };
    app.menuUpd = () => { if (!raf) raf = requestAnimationFrame(upd); };
    box.addEventListener('scroll', app.menuUpd, { passive: true });
    cards.forEach((c) => {
      const on = () => { if (!slide()) { app.menuOn = c.dataset.v; mn.dataset.on = c.dataset.v; } };
      c.addEventListener('pointerenter', on); c.addEventListener('focus', on);
    });
    const i0 = WK.indexOf(app.menuOn || 'rose');
    if (i0 > 0 && slide()) box.scrollLeft = cards[i0].offsetLeft - (box.clientWidth - cards[i0].offsetWidth) / 2;
    upd();
    for (const img of $$('.pv img', box)) {
      const loaded = () => { if (img.naturalWidth) img.classList.add('on'); };
      img.addEventListener('load', loaded, {once:true});
      loaded();
    }
  }
  // 預覽由同一套 3D 場景預先拍攝，開啟收藏館無需 WebGL 或本機圖片快取。
  const RENDERER = 'warmth.local.tycoon.renderer';
  let renderPref = ls(RENDERER) || 'auto';
  function wantsMap() {
    if (renderPref !== 'auto') return renderPref === 'flat';
    return REDUCE || Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer:coarse)').matches
      || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData;
  }

  /* ───── 大廳 ───── */
  function lobby(wk, linked) {
    const last = ls('tycoon-lobby') || {};
    const L = app.lobby = {
      wk, linked: !!linked, goal: 'wealth', rounds: last.rounds == null ? 40 : last.rounds, bankrupt: last.bankrupt || 'out', surface: last.surface || '',
      seats: [{ me: true, name: last.me || '你' }].concat((last.ai && last.ai.length ? last.ai : [0, 1, 2].map((i) => ({ guest: i }))).map((s) => restoreSeat(s)).filter(Boolean)).slice(0, 8)
    };
    L.seats.forEach((s, i) => { if (!s.me && !s.arch) s.arch = 'auto'; if (!s.me && !s.diff) s.diff = 2; void i; });
    lobbyUI();
    show('lobby');
    loadChars().then(() => { if (app.screen === 'lobby') { L.seats.forEach((s) => { if (s.charId && DATA.chars) { const c = DATA.chars.find((x) => x.id === s.charId); if (c) Object.assign(s, { name: c.name, avatar: c.avatar, data: c.data }); } }); lobbyUI(); } });
  }
  function restoreSeat(s) {
    if (s.charId) return { charId: s.charId, id: s.charId, name: s.name || '角色', avatar: s.avatar || '', data: {}, arch: s.arch || 'auto', diff: s.diff || 2 };
    if (s.guest != null) { const g = guest(s.guest); return Object.assign(g, { gi: s.guest, arch: s.arch || 'auto', diff: s.diff || 2 }); }
    return null;
  }
  function avatarHTML(s, size, color) {
    const nm = s && s.name ? Array.from(s.name)[0] : '?';
    const img = s && s.avatar ? `<img src="${esc(s.avatar)}" alt="" loading="lazy" onerror="this.remove()">` : '';
    return `<span class="ty-av" style="--s:${size || 36}px;--c:${color || '#888'}"><em>${esc(nm)}</em>${img}</span>`;
  }
  function lobbyUI() {
    const L = app.lobby, w = D.byKey[L.wk], goals = D.GOALS[L.linked ? 'linked' : L.wk] || [];
    if (!goals.some((g) => g.k === L.goal)) L.goal = 'wealth';
    const surf = L.surface || '';
    $('#tyLobby').innerHTML = `
      <div class="ty-lhead w-${L.wk}">
        <button type="button" class="ty-ib" data-a="menu" aria-label="回收藏館">${ico('i-back')}</button>
        <div><p class="kick">${L.linked ? '三界連動・從這裡出發' : META[L.wk].en}</p><h2>${esc(w.name)}</h2></div>
      </div>
      <div class="ty-lbody">
        <section class="ty-card">
          <h3>世界</h3>
          <div class="ty-seg" role="radiogroup">${['rose', 'ocean', 'neon'].map((k) => `<button type="button" role="radio" aria-checked="${k === L.wk}" data-a="lw" data-v="${k}">${esc(D.byKey[k].name)}</button>`).join('')}</div>
          <label class="ty-row"><span>棋盤顯示</span><select data-a="renderer">${[['auto', '自動（依裝置）'], ['flat', '平面棋盤'], ['3d', '3D 城市']].map(([k,n]) => `<option value="${k}" ${renderPref === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="ty-sw"><input type="checkbox" data-a="linked" ${L.linked ? 'checked' : ''}><span>三界連動：同時經營三個世界，搭跨界列車往返</span></label>
        </section>
        <section class="ty-card">
          <h3>入座 <small>${L.seats.length} / 8 人</small></h3>
          <div class="ty-seats">${L.seats.map((s, i) => seatHTML(s, i)).join('')}</div>
          ${L.seats.length < 8 ? `<button type="button" class="ty-btn ghost" data-a="addseat">${ico('i-user-plus')}<span>請角色入座</span></button>` : ''}
        </section>
        <section class="ty-card">
          <h3>規則</h3>
          <label class="ty-row"><span>勝利條件</span><select data-a="goal">${goals.map((g) => `<option value="${g.k}" ${g.k === L.goal ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
          <p class="ty-hint">${esc((goals.find((g) => g.k === L.goal) || {}).note || '')}</p>
          <label class="ty-row"><span>回合數</span><select data-a="rounds">${[20, 30, 40, 60, 0].map((n) => `<option value="${n}" ${n === L.rounds ? 'selected' : ''}>${n ? n + ' 輪' : '不限（直到分出勝負）'}</option>`).join('')}</select></label>
          <label class="ty-row"><span>破產</span><select data-a="bankrupt"><option value="out" ${L.bankrupt === 'out' ? 'selected' : ''}>淘汰出局</option><option value="rebuild" ${L.bankrupt === 'rebuild' ? 'selected' : ''}>重建（向銀行借一次錢）</option></select></label>
          <label class="ty-row"><span>桌面</span><select data-a="surface"><option value="" ${!surf ? 'selected' : ''}>世界預設</option>${SURF.map(([k, n]) => `<option value="${k}" ${k === surf ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        </section>
      </div>
      <div class="ty-lfoot"><button type="button" class="ty-btn pri big" data-a="start">${ico('i-flag')}<span>開始</span></button></div>`;
  }
  function seatHTML(s, i) {
    const col = E.COLORS[i % E.COLORS.length];
    if (s.me) return `<div class="ty-seat me">${avatarHTML({ name: s.name }, 40, col)}<div class="tx"><input id="tyMe" value="${esc(s.name)}" maxlength="12" aria-label="你的名字"><span>你</span></div></div>`;
    return `<div class="ty-seat">${avatarHTML(s, 40, col)}<div class="tx"><b>${esc(s.name)}</b><span>${s.guest ? '客座' : '角色'}${s.data && s.data.familyLock ? ' · 家人' : ''}</span></div>
      <select data-a="arch" data-i="${i}" aria-label="玩家類型"><option value="auto">依個性</option>${AI.ARCH_KEYS.map((k) => `<option value="${k}" ${s.arch === k ? 'selected' : ''}>${esc(AI.ARCH[k].zh)}</option>`).join('')}</select>
      <select data-a="diff" data-i="${i}" aria-label="難度">${[[1, '輕鬆'], [2, '一般'], [3, '高手']].map(([v, n]) => `<option value="${v}" ${+s.diff === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button type="button" class="ty-ib sm" data-a="rmseat" data-i="${i}" aria-label="請離席">${ico('i-close')}</button></div>`;
  }
  async function pickChar() {
    await loadChars();
    const L = app.lobby, used = new Set(L.seats.map((s) => s.id).filter(Boolean));
    const list = (DATA.chars || []).filter((c) => !used.has(c.id));
    const gs = GUESTS.map((g, i) => guest(i)).filter((g) => !used.has(g.id));
    const v = await sheet(`<h3>請誰入座？</h3>
      ${list.length ? `<p class="ty-hint">角色庫</p><div class="ty-pick">${list.map((c) => `<button type="button" data-v="c:${esc(c.id)}">${avatarHTML(c, 40)}<span><b>${esc(c.name)}</b><i>${esc(String(c.data.occupation || c.data.persona || '').slice(0, 24))}</i></span></button>`).join('')}</div>` : `<p class="ty-hint">${host ? '角色庫是空的，先請客座玩家入座吧。' : '離線中：用客座玩家。'}</p>`}
      <p class="ty-hint">客座玩家</p><div class="ty-pick">${gs.map((g) => `<button type="button" data-v="g:${g.id.slice(6)}">${avatarHTML(g, 40)}<span><b>${esc(g.name)}</b><i>${esc(g.data.persona)}</i></span></button>`).join('')}</div>`);
    if (!v) return;
    if (v.startsWith('c:')) { const c = list.find((x) => x.id === v.slice(2)); if (c) L.seats.push({ id: c.id, charId: c.id, name: c.name, avatar: c.avatar, data: c.data, arch: 'auto', diff: 2 }); }
    else { const gi = +v.slice(2), g = guest(gi); L.seats.push(Object.assign(g, { gi, arch: 'auto', diff: 2 })); }
    lobbyUI();
  }
  async function startFromLobby() {
    const L = app.lobby;
    if (L.seats.length < 2) { toast('至少要兩個人'); return; }
    if (savedGame() && !await confirmSheet('要開始新局嗎？', '這會取代上一局的自動存檔。手動存檔會保留。')) return;
    if (app.screen !== 'lobby' || app.lobby !== L) return;
    ls('tycoon-lobby', { me: L.seats[0].name, rounds: L.rounds, bankrupt: L.bankrupt, surface: L.surface, ai: L.seats.slice(1).map((s) => (s.charId ? { charId: s.charId, name: s.name, avatar: s.avatar, arch: s.arch, diff: s.diff } : { guest: s.gi, arch: s.arch, diff: s.diff })) });
    const players = L.seats.map((s, i) => {
      if (s.me) return { name: s.name || '你', kind: 'human', color: E.COLORS[i % E.COLORS.length] };
      const arch = s.arch === 'auto' ? (s.guest && s.arch0) || null : s.arch;
      return { name: s.name, kind: 'ai', color: E.COLORS[i % E.COLORS.length], ai: AI.seat({ name: s.name, data: s.data || {} }, { arch, diff: +s.diff || 2, salt: i }) };
    });
    const S = E.create({ world: L.wk, mode: L.linked ? 'linked' : 'single', start: L.wk, players, rounds: L.rounds, goal: L.goal, bankrupt: L.bankrupt });
    const meta = L.seats.map((s) => ({ avatar: s.avatar || '', charId: s.charId || null, family: !!(s.data && s.data.familyLock), persona: s.data ? String(s.data.persona || (typeof s.data.personality === 'string' ? s.data.personality : '') || '').slice(0, 120) : '' }));
    begin(S, meta, { surface: L.surface || '' });
  }

  /* ───── 對局 ───── */
  async function begin(S, meta, opt) {
    app.S = S; app.meta = meta || S.players.map(() => ({})); app.opt = Object.assign({ surface: '', view: 'follow' }, opt || {});
    app.logN = S.log.length; app.cashSeen = null; app.sheetInset = app.sheetSide = 0;
    app.flat = !!wantsMap();
    if (app.scene && (!!app.scene.flat !== app.flat || app.scene.busy)) releaseScene();
    show('game');
    $('#tyActs').innerHTML = ''; $('#tyNow').textContent = ''; toolsUI([]);
    const wk = curWorld();
    await ensureScene(wk);
    if (app.S !== S) return;
    app.scene.setPlayers(S.players.map((p, i) => ({ id: p.id, name: p.name, color: p.color, avatar: (app.meta[i] || {}).avatar || '' })));
    app.scene.sync(S);
    viewUI(); hud(); insets();
    app.scene.setView(app.opt.view || 'follow');
    save();
    loop();
  }
  function curWorld() { const S = app.S, a = E.actor(S), p = S.players[a >= 0 ? a : 0]; return S.mode === 'linked' ? (p && p.w) || S.start : S.worlds[0]; }
  function releaseScene() {
    if (app.scene) { try { app.scene.dispose(); } catch (e) { /* 上一個繪圖環境已失效 */ } }
    app.scene = null;
    $('#tyStage')?.replaceChildren();
  }
  async function sceneObj() {
    if (app.scene) return app.scene;
    const host = $('#tyStage');
    const factory = app.flat ? window.TycoonMap : ((await import('./tycoon-3d.js')).default || window.Tycoon3D);
    const sc = factory.create(host, { surface: app.opt.surface || null, ico, kfmt, reduce: REDUCE });
    sc.onSound = (k, v) => { const s = Snd(); if (k === 'dice') s.hit(v * 9, 'die'); else if (k === 'step') s.step(Math.random() * 4 | 0); else if (k === 'coin') s.coin(); else if (k === 'build') s.chime(); };
    sc.onTile = i => { if (app.scene === sc && (!sheetClose || app.pickTile)) tileTap(i); };
    sc.onEvent = e => { if (app.scene === sc) onScEvent(e); };
    sc.speed = app.speed;
    app.scene = sc;
    $('#tyGame').classList.toggle('is-map', !!sc.flat);
    insets();
    return sc;
  }
  async function ensureScene(wk) {
    const ld = $('#tyLoad'), start = performance.now();
    app.loading = true;
    $('#tyLoadW').textContent = D.byKey[wk].name;
    $('#tyLoadT').textContent = app.flat ? '準備棋盤' : '準備 3D 城市';
    $('#tyLoadB').style.width = '4%';
    ld.hidden = app.flat;
    try {
      let sc;
      try {
        sc = await sceneObj();
        if (sc.world !== wk) {
          if (!app.opt.surface) sc.surface = null;
          await sc.load(wk, (k, t) => { $('#tyLoadB').style.width = Math.round(6 + k * 94) + '%'; if (t) $('#tyLoadT').textContent = t; });
        }
      } catch (e) {
        if (app.flat) throw e;
        releaseScene();
        app.flat = true;
        sc = await sceneObj();
        await sc.load(wk);
        toast('這台裝置暫時無法顯示 3D，已切換為平面棋盤', 3500);
      }
      if (app.opt.surface && sc.surface !== app.opt.surface) sc.setSurface(app.opt.surface);
      app.loadMs = Math.round(performance.now() - start);
      worldAttr();
      if (!ld.hidden && !REDUCE) { ld.classList.add('out'); await sleep(220); }
      return sc;
    } finally {
      ld.hidden = true; ld.classList.remove('out'); app.loading = false;
    }
  }
  /** 3D 畫面被介面蓋住的四邊：上（頂列＋玩家列）、下（操作列或資訊卡）、左（iPad 橫式的玩家直欄）、右（橫式時靠右的資訊卡） */
  function insets() {
    if (!app.scene || app.screen !== 'game') return;                  // 對局畫面藏起來時量不到大小，不要亂設
    const g = $('#tyGame').getBoundingClientRect(), pl = $('#tyPls'), top = pl.getBoundingClientRect(), bar = $('#tyBar').getBoundingClientRect();
    const col = getComputedStyle(pl).flexDirection === 'column', tb = col ? $('#tyTop').getBoundingClientRect().bottom : top.bottom;
    $('#tyGame').style.setProperty('--plsb', Math.round(top.bottom - g.top) + 'px');
    const side = app.scene.flat && getComputedStyle($('#tyBar')).getPropertyValue('--map-side').trim() === '1';
    const footer = side ? 0 : g.bottom - bar.top;
    // 平面棋盤在彈窗下保持原來的格寬與捲動位置。
    app.scene.setInsets(Math.max(0, tb - g.top), Math.max(0, footer, app.scene.flat ? 0 : app.sheetInset || 0),
      col ? Math.max(0, top.right - g.left + 8) : 0, side ? g.right - bar.left : app.scene.flat ? 0 : app.sheetSide || 0);
  }
  /** 資訊卡打開時：直式畫面卡片在下面，鏡頭的取景要扣掉卡片的高度（被點的格子才不會被蓋住）；橫的寬螢幕卡片靠右，不必扣 */
  function infoInset(on) {
    const pn = $('#tyPanel'), side = innerWidth >= 640 && innerWidth > innerHeight;
    app.sheetInset = on && !side && pn ? Math.round(pn.getBoundingClientRect().height + 8) : 0;
    app.sheetSide = on && side && pn ? Math.round(innerWidth - pn.getBoundingClientRect().left + 8) : 0;
    insets();
  }
  async function goWorld(wk) {
    if (!app.scene || app.scene.world === wk) return;
    const sc = await ensureScene(wk);
    viewUI();
    sc.setPlayers(app.S.players.map((p, i) => ({ id: p.id, name: p.name, color: p.color, avatar: (app.meta[i] || {}).avatar || '' })));
    sc.sync(app.S); sc.setView(app.opt.view || 'follow');
  }

  async function loop() {
    if (app.looping || !isActive()) return;
    const session = app.S;
    app.looping = true;
    try {
      while (isActive() && app.S === session && !app.S.over) {
        const S = app.S, pid = E.actor(S); if (pid < 0) break;
        const p = S.players[pid];
        if (S.mode === 'linked' && p.w && app.scene.world !== p.w) await goWorld(p.w);
        if (!isActive() || session !== app.S) break;
        hud();
        let choice;
        if (p.kind === 'human') { choice = await human(S, pid); if (app.S !== S || !choice) continue; }
        else {
          const L = E.legal(S), trivial = L.length === 1 || (L.every((o) => /^(roll|end|pass|trade|item|sellLv|mort|redeem|exhibit|build)/.test(o.id)) && !S.pending && L.length && (L[0].id === 'roll' || L[0].id === 'end'));
          setNow(p, trivial ? '' : '思考中…', true);
          await sleep((trivial ? 380 : clamp(AI.thinkMs(S, pid), 500, 2400)) / app.speed);
          if (app.S !== S || !isActive()) break;
          if (sheetClose) continue;
          choice = AI.decide(S);
        }
        const r = E.act(S, choice);
        if (!r.ok) { if (p.kind === 'human') { toast(r.err || '現在不能這樣做'); continue; } const L = E.legal(S); if (L[0]) { const r2 = E.act(S, L[0].id); if (r2.ok) await play(r2.ev); } continue; }
        save();
        await play(r.ev);
        if (app.S !== S) break;
        react(r.ev, pid);
        hud();
      }
    } catch (e) { console.error('[tycoon] loop', e); toast('出了點狀況：' + (e && e.message || e)); }
    finally {
      app.looping = false;
      if (app.S !== session && isActive() && !app.loading) loop();
    }
    if (app.S && app.S.over && app.screen === 'game') result();
  }
  async function play(ev) {
    if (!app.scene) return;
    $('#tyActs').innerHTML = ''; toolsUI([]);
    const d = ev.find((e) => e.t === 'dice'), S0 = app.S;
    if (d && S0 && S0.players[d.pid]) setNow(S0.players[d.pid], `擲出 ${d.d[0]} 和 ${d.d[1]}，共 ${d.d[0] + d.d[1]} 步${d.dbl ? '（雙數）' : ''}`);
    await app.scene.play(ev, app.S, { skip: !app.visible });
    tickerFromLog();
  }
  function tickerFromLog() {
    const S = app.S; if (!S) return;
    const L = S.log.slice(app.logN); app.logN = S.log.length;
    const last = L.filter((x) => x && x.text).pop();
    if (last) $('#tyNow').innerHTML = `<span class="ic">${ico({ buy: 'i-house', rent: 'i-coin', bad: 'i-flag', good: 'i-star', card: 'g-fate' }[last.kind] || nowIcon(last.text))}</span><span class="tx"><span class="lg k-${esc(last.kind || '')}">${esc(last.text)}</span></span>`;
  }
  function onScEvent(e) {
    const S = app.S; if (!S) return;
    const s = Snd();
    if (e.t === 'card' || e.t === 'event' || e.t === 'hidden') {
      s.card();
      const P0 = S.players[e.pid], txt = e.text && e.text !== e.title ? e.title + '：' + e.text : e.title;
      if (P0) setNow(P0, txt, false, 'g-fate');
      if (!app.visible || !app.scene || app.scene.flat) banner(e.title, e.text || '', e.t === 'hidden' ? 'gold' : '', 'g-fate');
    } else if (e.t === 'buy') s.lock();
    else if (e.t === 'goal') banner('達成目標', (e.text || ''), 'gold', 'i-star');
    else if (e.t === 'broke') { s.bad(); banner(S.players[e.pid].name + (e.mode === 'rebuild' ? ' 向銀行借錢重建' : ' 破產出局'), '', 'bad', 'i-flag'); }
    else if (e.t === 'phase') { const tt = { midnight: ['午夜降臨', '密道打開，解謎獎勵加倍'], dawn: ['天亮了', ''], tide: [e.high ? '漲潮' : '退潮', ''], glow: ['海底螢光', '夜光生物亮起來了'], part: [['白天', '黃昏', '夜晚', '清晨'][e.part] || '時段變化', ''] }[e.k]; if (tt) banner(tt[0], tt[1], '', e.k === 'tide' ? 'g-tide' : 'g-clock'); }
    else if (e.t === 'round') $('#tyRound').textContent = roundText();
    else if (e.t === 'over') s.win();
    // 狀態列跟著演出說現在發生什麼
    const P = S.players[e.pid], tn = () => { const b = D.byKey[e.w || S.worlds[0]]; return (b && b.board[e.i] && b.board[e.i].name) || ''; };
    if (P && e.t === 'buy') setNow(P, '買下 ' + tn());
    else if (P && e.t === 'build') { const lvN = ((D.byKey[e.w] || {}).levels || [])[e.lv]; setNow(P, tn() + (lvN ? ' 升級成' + lvN : ' 加蓋')); }
    else if (P && e.t === 'rent' && S.players[e.to]) setNow(P, '付給 ' + S.players[e.to].name + ' 過路費 ' + $n(e.n));
    if (e.t === 'cash' || e.t === 'rent' || e.t === 'buy' || e.t === 'build') hudCash();
  }
  let bannerT = 0;
  function banner(title, text, kind, icon) {
    const b = $('#tyBanner'); clearTimeout(bannerT);
    b.className = 'ty-banner ' + (kind || ''); b.querySelector('b').textContent = title || ''; b.querySelector('.bt').textContent = text || ''; b.querySelector('.bi').innerHTML = icon ? ico(icon) : '';
    b.hidden = false; void b.offsetWidth; b.classList.add('on');
    bannerT = setTimeout(() => { b.classList.remove('on'); setTimeout(() => { b.hidden = true; }, 300); }, clamp(1600 + String(text || '').length * 60, 2000, 4200) / Math.max(1, app.speed * 0.8));
  }

  /* ───── HUD ───── */
  function roundText() { const S = app.S; return `第 ${S.round}${S.maxRounds ? ' / ' + S.maxRounds : ''} 輪`; }
  const cashHTML = (n) => `<span class="f">${$n(n)}</span><span class="s">${n < 0 ? '−' : ''}$${kfmt(Math.abs(n))}</span>`;
  function hud() {
    const S = app.S; if (!S) return;
    const wk = app.scene ? app.scene.world || curWorld() : curWorld();
    $('#tyWorld').textContent = S.mode === 'linked' ? '三界・' + D.byKey[wk].name : D.byKey[wk].name;
    $('#tyRound').textContent = roundText();
    const cur = E.actor(S);
    $('#tyPls').innerHTML = S.players.map((p, i) => {
      const lands = E.owned(S, p.id).length;
      return `<button type="button" class="ty-pl${p.id === cur ? ' on' : ''}${p.out ? ' out' : ''}${p.kind === 'human' ? ' me' : ''}" data-a="pl" data-v="${p.id}" style="--c:${p.color}"
        aria-label="${esc(p.name)}，現金 ${$n(p.cash)}，地產 ${lands} 塊${p.id === cur ? '，輪到他' : ''}${p.kind === 'human' ? '（長按送出表情）' : ''}">
        <span class="ring">${avatarHTML({ name: p.name, avatar: (app.meta[i] || {}).avatar }, 32, p.color)}</span>
        <span class="tx"><b class="nm">${esc(p.name)}</b><span class="cash" data-cash="${p.id}">${cashHTML(p.cash)}</span></span>
        <span class="props" title="地產">${ico('i-house')}${lands}${S.mode === 'linked' ? '<i>' + esc(D.byKey[p.w].name.slice(0, 2)) + '</i>' : ''}</span>
      </button>`;
    }).join('');
    $('#tyPls').classList.toggle('many', S.players.length > 4);
    flyCash();
    requestAnimationFrame(insets);
  }
  function hudCash() {
    const S = app.S; if (!S) return;
    S.players.forEach((p) => { const el = $('[data-cash="' + p.id + '"]'); if (el) el.innerHTML = cashHTML(p.cash); });
    flyCash();
  }
  /** 錢有變動：在那位玩家的頭像旁邊飄出 +／− 金額 */
  function flyCash() {
    const S = app.S; if (!S) return;
    const seen = app.cashSeen || (app.cashSeen = {}), box = $('#tyFlys'), g = $('#tyGame').getBoundingClientRect();
    const col = getComputedStyle($('#tyPls')).flexDirection === 'column';
    S.players.forEach((p) => {
      const was = seen[p.id]; seen[p.id] = p.cash;
      if (was == null || was === p.cash || !app.visible || app.screen !== 'game') return;
      const el = $('#tyPls .ty-pl[data-v="' + p.id + '"]'); if (!el) return;
      const r = el.getBoundingClientRect(), d = p.cash - was, f = document.createElement('span');
      f.className = 'ty-fly ' + (d > 0 ? 'up' : 'dn'); f.textContent = (d > 0 ? '+' : '−') + '$' + Math.abs(Math.round(d)).toLocaleString('en-US');
      f.style.left = Math.round((col ? r.right + 46 : r.left + r.width / 2) - g.left) + 'px';
      f.style.top = Math.round((col ? r.top + 8 : r.bottom + 6) - g.top) + 'px';
      if (!col) f.style.setProperty('--dy', '16px');                  // 橫排時往下飄，不蓋住頭像旁的金額
      box.appendChild(f); setTimeout(() => f.remove(), 1400);
      while (box.children.length > 8) box.firstChild.remove();
    });
  }
  const NOWI = [[/擲出|擲骰/, 'i-dice'], [/過路費|收租|付給/, 'i-coin'], [/買下|升級|加蓋|蓋房|建設/, 'i-house'], [/交易/, 'i-shuffle'], [/破產|籌錢|抵押/, 'i-flag'], [/決定/, 'i-q']];
  function nowIcon(text) { const t = String(text || ''); for (const [re, id] of NOWI) if (re.test(t)) return id; return 'i-star'; }
  /** 狀態列：一行有圖示的敘事（誰、在做什麼） */
  function setNow(p, text, think, icon) {
    $('#tyNow').innerHTML = `<span class="ic" style="--c:${p.color}">${ico(think ? 'g-clock' : icon || nowIcon(text))}</span><span class="tx">${p.kind === 'human' ? '' : `<span class="who" style="--c:${p.color}">${esc(p.name)}</span> `}${esc(text || '')}${think ? '<i class="dots"><b></b><b></b><b></b></i>' : ''}</span>`;
  }
  /** 底部一排帶標籤的圖示：前面是這回合能做的動作，後面是隨時能看的資訊 */
  function toolsUI(acts) {
    const btn = ([a, ic, t], cls) => `<button type="button"${cls ? ' class="' + cls + '"' : ''} data-a="${a}">${ico(ic)}<span>${t}</span></button>`;
    $('#tyTools').innerHTML = (acts || []).map((x) => btn(x, 'act')).join('') + (acts && acts.length ? '<i class="sep"></i>' : '') +
      [['assets', 'i-assets', '資產'], ['bag', 'i-bag', '收藏'], ['log', 'i-list', '記錄']].map((x) => btn(x)).join('');
  }
  function viewUI() {
    const map = !!app.scene?.flat;
    for (const b of $$('#tyTop .ty-views button')) {
      const v = b.dataset.v;
      b.hidden = map && v === 'tilt';
      if (map) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', String(v === app.opt.view));
      if (v !== 'tilt') {
        b.title = v === 'top' ? (map ? '地區索引' : '俯視') : (map ? '定位棋子' : '跟隨棋子');
        b.setAttribute('aria-label', b.title);
      }
    }
  }
  async function mapIndex() {
    const sc = app.scene, w = D.byKey[sc.world];
    const stops = w.districts.map((district, d) => {
      const i = w.board.findIndex(t => t.d === d);
      return `<button type="button" class="ty-btn" data-v="${i}">${ico(district.icon)}${esc(district.name)} · ${i}</button>`;
    });
    const v = await sheet(`<p class="kick">${esc(w.name)} · ${w.n} 格</p><h3>地區索引</h3><p class="ty-hint">沿箭頭前進。亮點標出擲骰後可能抵達的格子，點地塊可查詳情。</p><div class="ty-opts many">${stops.join('')}</div>`);
    if (v != null && sc === app.scene) sc.jump(+v);
  }

  /* ───── 你的回合：從合法選項做按鈕 ───── */
  function human(S, pid) {
    return new Promise((resolve) => {
      app.wait = resolve;
      const L = E.legal(S), p = S.players[pid];
      const done = (c) => { if (app.wait !== resolve) return; app.wait = null; if (app.scene) { app.scene.hint(null); if (app.scene.preview) app.scene.preview(null); } $('#tyActs').innerHTML = ''; toolsUI([]); closeReact(); resolve(c); };
      app.done = done;
      if (S.pending) { decisionSheet(S, pid, L).then((c) => done(c)); setNow(p, '要做決定'); return; }
      const has = (re) => L.some((o) => re.test(o.id));
      const main = L.find((o) => o.id === 'roll') || L.find((o) => o.id === 'end');
      setNow(p, main && main.id === 'roll' ? '輪到你了，擲骰子吧' : '還可以蓋房、交易或用道具，或者結束回合');
      if (app.scene && app.scene.preview) app.scene.preview(main && main.id === 'roll' ? pid : null);   // 擲骰前：棋盤上亮出 2～12 步可能停的格子
      $('#tyActs').innerHTML = main ? `<button type="button" class="ty-btn pri big ty-main" data-a="opt" data-v="${main.id}">${main.id === 'roll' ? ico('i-dice') : ico('i-flag')}<span>${esc(main.label)}</span></button>` : '';
      toolsUI([has(/^item:/) && ['items', 'g-card', '道具'], has(/^build:/) && ['build', 'i-house', '建設'], has(/^trade:/) && ['trade', 'i-shuffle', '交易'], has(/^exhibit:/) && ['exhibit', 'g-frame', '展出']].filter(Boolean));
      Snd().ui();
    });
  }
  const PEND = { buy: '要買下這塊地嗎？', up: '要加蓋嗎？', ride: '要搭車嗎？', travel: '前往其他世界？', shop: '商店', antique: '發現一件古董', auction: '拍賣會', puzzle: '解謎', eco: '生態任務', public: '公共建設', job: '職業工作', raise: '現金不夠，要籌錢', trade: '有人想跟你交易' };
  async function decisionSheet(S, pid, L) {
    const P = S.pending, p = S.players[pid], k = P.k;
    const KICK = { buy: '空地', up: '你的地', ride: '交通', travel: '跨界列車', shop: '商店', antique: '古董', auction: '拍賣', puzzle: '解謎', eco: '生態', public: '城市', job: '工作', raise: '現金不足', trade: '交易' };
    let head = `<p class="kick">${esc(KICK[k] || D.byKey[P.w || curWorld()].name)}</p><h3>${esc(PEND[k] || '做個決定')}</h3>`;
    if (k === 'buy' || k === 'up') {
      head += deedHTML(P.w, P.i, k === 'up' ? '每級 ' + $n(P.cost) : '', k === 'up' ? S.B[P.w].lv[P.i] + 1 : 0);
    }
    else if (k === 'puzzle') head += `<div class="ty-q"><b>${esc(P.pz.title)}</b><p>${esc(P.pz.q)}</p></div>`;
    else if (k === 'trade') head += offerHTML(S, P.from, pid, P.offer);
    else if (k === 'raise') head += `<p class="ty-hint">需要 ${$n(P.amt)}，你現在有 ${$n(p.cash)}。抵押、拆屋或賣古董來籌錢。</p>`;
    else if (k === 'antique') { const a = p.antiques[P.idx]; if (a) head += `<p class="ty-hint">${esc(antName(a))}・品相 ${a.cond}/5${a.known ? (a.real ? '・真品' : '・仿品') : ''}</p>`; }
    else if (k === 'ride' && P.dests) head += `<p class="ty-hint">${esc(P.via === 'secret' ? '午夜的密道通往別處' : '選一個目的地')}</p>`;
    const cost = k === 'buy' ? P.price : 0;
    head += `<p class="ty-cash"><span>現金 <b>${$n(p.cash)}</b></span>${cost ? `<span class="after">買下後 <b>${$n(p.cash - cost)}</b></span>` : ''}</p>`;
    const btns = L.map((o) => `<button type="button" class="ty-btn ${/^(buy|up:1|accept|ans|fund|abuy|ride:0|keep|job)/.test(o.id) && !/pass|reject/.test(o.id) ? 'pri' : ''} ${/bankrupt/.test(o.id) ? 'danger' : ''}" data-v="${esc(o.id)}">${esc(o.label)}</button>`).join('');
    const deed = k === 'buy' || k === 'up', sc = app.scene && app.scene.ghost && app.scene.world === P.w ? app.scene : null;
    const pr = sheet(head + `<div class="ty-opts${L.length > 4 ? ' many' : deed && L.length === 2 ? ' two' : ''}">${btns}</div>`, null, { locked: true, cls: deed ? 'deed' : '', info: deed });
    if (deed && sc) {                       // 地塊上先出現半透明的建築預覽，鏡頭拉過去（避開下面的卡片）
      infoInset(true);
      sc.ghost(P.i, k === 'buy' ? 0 : Math.min(D.byKey[P.w].levels.length - 1, S.B[P.w].lv[P.i] + 1), pid); sc.select(P.i);
    }
    const pick = await pr;
    if (deed && sc) { sc.select(-1); if (!pick || /pass/.test(pick)) sc.ghost(null); infoInset(false); }
    return pick || (L.find((o) => /pass|reject|keep|end/.test(o.id)) || L[0]).id;
  }
  function antName(a) { const x = (D.ANTIQUES || []).find((q) => q.id === a.id); return x ? x.name : a.id; }
  function deedHTML(wk, i, extra, nx) {
    const w = D.byKey[wk], t = w.board[i], d = w.districts[t.d], S = app.S, B = S ? S.B[wk] : null, own = B ? B.own[i] : -1, lv = B ? B.lv[i] : 0;
    const flat = app.scene?.flat;
    const rows = w.levels.map((nm, L) => `<li class="${L === lv && own >= 0 ? 'on' : nx && L === nx ? 'nx' : ''}"><i class="th" data-th="${L}">${flat ? L : ''}</i><span>${esc(nm)}</span><b>${$n(t.base * D.LV[L])}</b></li>`).join('');
    const pips = own >= 0 ? `<span class="pips" aria-label="${esc(w.levels[lv])}">${w.levels.map((x, L) => `<i class="${L <= lv ? 'on' : ''}"></i>`).join('')}</span>` : '';
    const q = own >= 0 && S ? S.players[own] : null;
    const owner = q ? `<div class="own">${avatarHTML({ name: q.name, avatar: (app.meta[own] || {}).avatar }, 26, q.color)}<span>${esc(q.name)}${B.mort[i] ? '（已抵押）' : ''}</span><small>${esc(w.levels[lv])}</small></div>` : '';
    if (app.scene && app.scene.thumbs && app.scene.world === wk) requestAnimationFrame(fillThumbs);
    return `<div class="ty-deed${flat ? ' compact' : ''}" style="--d:${d.color}"><div class="band"><small>${esc(d.name)}</small><b>${esc(t.name)}</b>${pips}</div>${owner}<ul>${rows}</ul><p>地價 <b>${$n(t.price)}</b>${extra ? ' · ' + esc(extra) : ''}</p></div>`;
  }
  /** 地契卡上每一級的小縮圖（3D 場景畫的，一個世界畫一次） */
  function fillThumbs() {
    if (!app.scene || !app.scene.thumbs) return;
    app.scene.thumbs().then((list) => { $$('#tyPanel .ty-deed [data-th]').forEach((el) => { const u = list[+el.dataset.th]; if (u) el.style.backgroundImage = 'url(' + u + ')'; }); }).catch(() => {});
  }
  function landName(L) { const t = D.byKey[L.w].board[L.i]; return t ? t.name : '?'; }
  function offerHTML(S, from, to, o) {
    const side = (x) => [x.cash ? $n(x.cash) : '', ...(x.lands || []).map(landName), ...(x.antiques || []).map((k) => { const a = S.players[from].antiques[k]; return a ? antName(a) : '古董'; })].filter(Boolean).join('、') || '（無）';
    return `<div class="ty-offer"><div><small>${esc(S.players[from].name)} 給你</small><b>${esc(side(o.give || {}))}</b></div><div><small>換你的</small><b>${esc(side(o.get || {}))}</b></div></div>`;
  }

  async function itemsFlow() {
    const S = app.S, L = E.legal(S).filter((o) => /^item:/.test(o.id)), p = S.players[E.actor(S)];
    const v = await sheet(`<p class="kick">這回合可以用</p><h3>道具</h3><div class="ty-items">${L.map((o) => { const it = D.ITEMS[o.item] || {}; return `<button type="button" data-v="${o.id}">${ico('g-card')}<b>${esc(it.name || o.label)}</b><small>${esc(it.text || it.desc || '')}</small></button>`; }).join('')}</div>`);
    if (!v) return;
    const o = L.find((x) => x.id === v); if (!o) return;
    if (!o.args || !o.args.length) return app.done && app.done({ id: v });
    let arg = null;
    if (typeof o.args[0] === 'string' && /:/.test(o.args[0])) {
      const tiles = o.args.map((a) => +a.split(':')[1]);
      app.scene.hint(tiles); toast('點一塊發亮的地，或從清單選');
      arg = await sheet(`<h3>選一塊地</h3><div class="ty-opts many">${o.args.map((a) => `<button type="button" class="ty-btn" data-v="${esc(a)}">${esc(landName({ w: a.split(':')[0], i: +a.split(':')[1] }))}</button>`).join('')}</div>`, null, { pickTile: tiles });
      app.scene.hint(null);
    } else if (o.item === 'appraise' || o.item === 'loupe') {
      arg = await sheet(`<h3>鑑定哪一件？</h3><div class="ty-opts many">${o.args.map((k) => `<button type="button" class="ty-btn" data-v="${k}">${esc(antName(p.antiques[k]))}</button>`).join('')}</div>`);
    } else if (o.item === 'tide') {
      arg = await sheet(`<h3>把潮汐調成</h3><div class="ty-opts">${o.args.map((k) => `<button type="button" class="ty-btn" data-v="${k}">${esc((D.TIDES && D.TIDES[k] && D.TIDES[k].name) || '潮位 ' + k)}</button>`).join('')}</div>`);
    } else {
      arg = await sheet(`<h3>${esc(o.label)}</h3><div class="ty-opts num">${o.args.map((k) => `<button type="button" class="ty-btn" data-v="${k}">${k}</button>`).join('')}</div>`);
    }
    if (arg == null) return;
    app.done && app.done({ id: v, arg: /^\d+$/.test(String(arg)) ? +arg : arg });
  }
  async function listFlow(re, title) {
    const L = E.legal(app.S).filter((o) => re.test(o.id));
    const v = await sheet(`<h3>${title}</h3><div class="ty-opts many">${L.map((o) => `<button type="button" class="ty-btn" data-v="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div>`);
    if (v) app.done && app.done({ id: v });
  }
  async function tradeFlow() {
    const S = app.S, me = E.actor(S), L = E.legal(S).filter((o) => /^trade:/.test(o.id));
    const who = await sheet(`<p class="kick">交易</p><h3>和誰交易？</h3><div class="ty-opts">${L.map((o) => { const q = S.players[o.to]; return `<button type="button" class="ty-btn row" data-v="${o.to}">${avatarHTML({ name: q.name, avatar: (app.meta[o.to] || {}).avatar }, 32, q.color)}<span><b>${esc(q.name)}</b><small class="num">${$n(q.cash)}</small></span></button>`; }).join('')}</div>`);
    if (who == null) return;
    const to = +who, mine = E.owned(S, me).filter((L2) => S.B[L2.w].lv[L2.i] === 0 && !S.B[L2.w].mort[L2.i]), theirs = E.owned(S, to).filter((L2) => S.B[L2.w].lv[L2.i] === 0 && !S.B[L2.w].mort[L2.i]);
    const box = (L2, side) => `<label class="ty-chk"><input type="checkbox" data-side="${side}" value="${L2.w}:${L2.i}"><span>${esc(landName(L2))}<small>${$n(D.byKey[L2.w].board[L2.i].price)}</small></span></label>`;
    const v = await sheet(`<p class="kick">交易</p><h3>和 ${esc(S.players[to].name)} 交易</h3>
      <div class="ty-trade"><div><h4>你給</h4>${mine.map((x) => box(x, 'give')).join('') || '<p class="ty-hint">沒有可交易的空地</p>'}<label class="ty-row"><span>現金</span><input type="number" min="0" step="500" value="0" data-cash="give"></label></div>
      <div><h4>你要</h4>${theirs.map((x) => box(x, 'get')).join('') || '<p class="ty-hint">對方沒有可交易的空地</p>'}<label class="ty-row"><span>現金</span><input type="number" min="0" step="500" value="0" data-cash="get"></label></div></div>
      <div class="ty-opts two"><button type="button" class="ty-btn pri" data-v="send">提出交易</button><button type="button" class="ty-btn" data-close>算了</button></div>`, (val, btn, close) => {
      const pn = $('#tyPanel'), pickL = (side) => $$('input[data-side="' + side + '"]:checked', pn).map((x) => ({ w: x.value.split(':')[0], i: +x.value.split(':')[1] }));
      const offer = { give: { cash: Math.max(0, +$('[data-cash=give]', pn).value || 0), lands: pickL('give'), antiques: [] }, get: { cash: Math.max(0, +$('[data-cash=get]', pn).value || 0), lands: pickL('get'), antiques: [] } };
      if (!E.validTrade(S, me, to, offer)) { toast('這個交易不成立（現金不夠，或兩邊都是空的）'); return; }
      close(offer);
    });
    if (v && typeof v === 'object') app.done && app.done({ id: 'trade:' + to, offer: v });
  }

  /* ───── 單獨的資訊視窗 ───── */
  function tileTap(i) {
    const S = app.S; if (!S || !app.scene) return;
    if (app.pickTile && app.pickTile.includes(i)) { const f = app.pickTileCb; app.pickTile = null; if (f) f(app.scene.world + ':' + i); return; }
    const wk = app.scene.world, w = D.byKey[wk], t = w.board[i], B = S.B[wk];
    const sc = app.scene, unsel = () => { if (app.scene === sc && sc.select) sc.select(-1); };
    if (t.t !== 'land') {
      const ty = D.TYPE[t.t] || {};
      sheet(`<div class="ty-tinfo"><span class="ic">${ico(ty.icon || 'g-xplore')}</span><div><p class="kick">${esc(ty.name || '')}</p><h3>${esc(t.name)}</h3><p>${w.districts[t.d] ? esc(w.districts[t.d].name) : esc(w.name)}</p></div></div>${t.t === 'go' ? `<p class="ty-hint">經過或停在這裡領 ${$n(w.go)}。</p>` : ''}`, null, { info: true }).then(() => { unsel(); infoInset(false); });
      infoInset(true); if (sc.select) sc.select(i); else sc.focusTile(i); return;
    }
    const own = B.own[i], q = own >= 0 ? S.players[own] : null;
    sheet(`${deedHTML(wk, i, '')}<p class="ty-hint">${q ? '現在過路費 <b>' + $n(E.rentOf(S, wk, i)) + '</b>' : '還沒有人買'}</p>`, null, { cls: 'deed', info: true }).then(() => { unsel(); infoInset(false); });
    infoInset(true);
    if (sc.select) sc.select(i); else sc.focusTile(i);
  }
  function playerSheet(pid) {
    const S = app.S, p = S.players[pid]; if (!p) return;
    const lands = E.owned(S, pid);
    const me = p.kind === 'human';
    sheet(`<div class="ty-ph">${avatarHTML({ name: p.name, avatar: (app.meta[pid] || {}).avatar }, 52, p.color)}<div><h3>${esc(p.name)}</h3><p class="ty-hint">${me ? '你' : esc((AI.ARCH[(p.ai || {}).arch] || {}).zh || 'AI')}${p.out ? ' · 已出局' : ''}</p></div></div>
      <div class="ty-stats"><div><small>現金</small><b>${$n(p.cash)}</b></div><div><small>總資產</small><b>${$n(E.worth(S, pid))}</b></div><div><small>地產</small><b>${lands.length}</b></div><div><small>道具</small><b>${p.items.length}</b></div></div>
      ${me ? `<h4>送個表情 <small>（也可以長按自己的頭像）</small></h4><div class="ty-emos">${EMO.map((x) => `<button type="button" data-v="emo:${x}" aria-label="表情 ${x}">${x}</button>`).join('')}</div><h4>地產</h4>` : ''}
      <ul class="ty-list">${lands.slice(0, 40).map((L) => `<li style="--d:${(D.byKey[L.w].districts[D.byKey[L.w].board[L.i].d] || {}).color || ''}"><i class="dot"></i><span>${esc(landName(L))}</span><b>${esc(D.byKey[L.w].levels[S.B[L.w].lv[L.i]])}${S.B[L.w].mort[L.i] ? ' · 抵押' : ''}</b></li>`).join('') || '<li><span>還沒有地產</span></li>'}</ul>`).then((v) => { if (v && v.startsWith('emo:')) sendEmote(v.slice(4)); });
  }
  function assetsSheet() {
    const S = app.S, me = S.players.find((p) => p.kind === 'human'); if (!me) return;
    const mine = app.wait && E.actor(S) === me.id && !S.pending;
    const L = mine ? E.legal(S).filter((o) => /^(mort|redeem|sellLv):/.test(o.id)) : [];
    sheet(`<p class="kick">${esc(me.name)}</p><h3>你的資產</h3><div class="ty-stats"><div><small>現金</small><b>${$n(me.cash)}</b></div><div><small>總資產</small><b>${$n(E.worth(S, me.id))}</b></div></div>
      ${L.length ? `<div class="ty-opts many">${L.map((o) => `<button type="button" class="ty-btn" data-v="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div>` : '<p class="ty-hint">輪到你、而且沒有待決定的事情時，可以在這裡抵押、贖回或拆屋。</p>'}
      <h4>地產 ${E.owned(S, me.id).length}</h4><ul class="ty-list">${E.owned(S, me.id).map((L2) => `<li style="--d:${(D.byKey[L2.w].districts[D.byKey[L2.w].board[L2.i].d] || {}).color || ''}"><i class="dot"></i><span>${esc(landName(L2))}</span><b>${esc(D.byKey[L2.w].levels[S.B[L2.w].lv[L2.i]])}${S.B[L2.w].mort[L2.i] ? ' · 抵押' : ''}</b></li>`).join('')}</ul>`).then((v) => { if (v && mine && app.done) app.done({ id: v }); });
  }
  function bagSheet() {
    const S = app.S, me = S.players.find((p) => p.kind === 'human'); if (!me) return;
    const items = me.items.map((id) => D.ITEMS[id]).filter(Boolean);
    sheet(`<p class="kick">${esc(me.name)}</p><h3>收藏</h3>
      <h4>道具 ${items.length}/${E.MAX_ITEMS}</h4>${items.length ? `<div class="ty-items">${items.map((it) => `<div>${ico('g-card')}<b>${esc(it.name)}</b><small>${esc(it.text || it.desc || '')}</small></div>`).join('')}</div>` : '<p class="ty-hint">還沒有道具。停在商店可以買。</p>'}
      ${me.antiques.length ? `<h4>古董</h4><ul class="ty-list">${me.antiques.map((a) => `<li><span>${esc(antName(a))}</span><b>品相 ${a.cond}/5${a.known ? (a.real ? ' · 真品' : ' · 仿品') : ''}${a.ex ? ' · 展出中' : ''}</b></li>`).join('')}</ul>` : ''}
      ${Object.keys(me.codex || {}).length ? `<h4>海洋圖鑑 ${Object.keys(me.codex).length}/${(D.CREATURES || []).length}</h4><p class="ty-hint">${esc(Object.keys(me.codex).map((id) => ((D.CREATURES || []).find((c) => c.id === id) || {}).name || id).join('、'))}</p>` : ''}
      ${me.goods && me.goods.length ? `<h4>跨界商品</h4><p class="ty-hint">${esc(me.goods.map((g) => (D.GOODS[g.id] || {}).name || g.id).join('、'))}</p>` : ''}
      ${me.crystals ? `<p class="ty-hint">水晶 ${me.crystals} · 線索 ${me.clues || 0}</p>` : ''}`);
  }
  function logSheet() {
    const S = app.S;
    sheet(`<p class="kick">${esc(roundText())}</p><h3>記錄</h3><ol class="ty-log">${S.log.slice(-80).reverse().map((x) => `<li class="k-${esc(x.kind || '')}">${esc(x.text)}</li>`).join('')}</ol>`);
  }
  async function gameMenu() {
    const v = await sheet(`<h3>選單</h3>
      <div class="ty-row2"><span>速度</span><div class="ty-seg">${[1, 2, 3].map((n) => `<button type="button" data-v="spd:${n}" aria-pressed="${app.speed === n}">${n}×</button>`).join('')}</div></div>
      <div class="ty-row2"><span>桌面</span><div class="ty-seg">${SURF.map(([k, n]) => `<button type="button" data-v="surf:${k}" aria-pressed="${(app.scene && app.scene.surface) === k}">${n}</button>`).join('')}</div></div>
      <div class="ty-opts many">
        <button type="button" class="ty-btn" data-v="slot:1">存到欄位 1</button><button type="button" class="ty-btn" data-v="slot:2">存到欄位 2</button><button type="button" class="ty-btn" data-v="slot:3">存到欄位 3</button>
        <button type="button" class="ty-btn" data-v="rules">玩法說明</button>
        <button type="button" class="ty-btn" data-v="quit">暫停，回收藏館</button>
        <button type="button" class="ty-btn danger" data-v="end">放棄這一局</button>
      </div>`);
    if (!v) return;
    if (v.startsWith('spd:')) { app.speed = +v.slice(4) || 1; if (app.scene) app.scene.speed = app.speed; toast('速度 ' + app.speed + '×'); return; }
    if (v.startsWith('surf:')) { app.opt.surface = v.slice(5); app.scene.setSurface(app.opt.surface); save(); return; }
    if (v.startsWith('slot:')) {
      const slot = v.slice(5), key = 'tycoon-slot-' + slot;
      if (ls(key)?.S && !await confirmSheet('覆蓋欄位 ' + slot + '？', '原有的手動存檔會被取代。')) return;
      if (save(key)) toast('已存到欄位 ' + slot);
      return;
    }
    if (v === 'rules') { rulesSheet(); return; }
    if (v === 'quit') { if (save() || await confirmSheet('離開這一局？', '無法存檔，最新進度會遺失。')) { leaveGame(); menu(); } return; }
    if (v === 'end') { if (await confirmSheet('放棄這一局？', '進度會刪除，不會留下戰績。')) { ls('tycoon-v3', null); ls('tycoon-save', null); leaveGame(); menu(); } }
  }
  function rulesSheet() {
    const S = app.S, wk = app.scene ? app.scene.world : 'rose', w = D.byKey[wk];
    const goal = (D.GOALS[S && S.mode === 'linked' ? 'linked' : wk] || []).find((g) => S && g.k === S.goal);
    sheet(`<h3>${esc(w.name)}・玩法</h3><ul class="ty-rules">
      <li>擲兩顆骰子前進；雙骰可以再擲（最多三次）。經過起點領 ${$n(w.go)}。</li>
      <li>停在空地可以買；停在自己的地可以加蓋。同一區擁有越多、等級越高，過路費越貴。</li>
      <li>同一區有兩塊以上的地，輪到你時可以在任何一塊加蓋一次。</li>
      <li>現金不夠時可以抵押、拆屋、賣古董；真的不夠就破產。</li>
      <li>勝利條件：${esc(goal ? goal.name + '——' + (goal.note || '') : '回合結束時總資產最高')}</li>
      ${wk === 'rose' ? '<li>每五輪一次午夜：神秘事件與解謎獎勵加倍，劇院過路費提高，密道打開。</li>' : wk === 'ocean' ? '<li>潮汐會漲落：漲潮時海底地產更貴，還會開出深海直達車；夜光時段探索收穫更多。</li>' : '<li>一天分成白天、黃昏、夜晚、清晨：不同產業在不同時段賺得多。投資公共建設提升城市指數。</li>'}
    </ul>`);
  }
  function confirmSheet(title, text) { return sheet(`<h3>${esc(title)}</h3><p class="ty-hint">${esc(text)}</p><div class="ty-opts"><button type="button" class="ty-btn danger" data-v="yes">確定</button><button type="button" class="ty-btn" data-close>取消</button></div>`).then((v) => v === 'yes'); }
  function leaveGame() { app.S = null; if (app.wait) { const w = app.wait; app.wait = null; w(null); } if (app.scene) app.scene.stage.stop(); }
  async function slotsSheet() {
    const rows = [1, 2, 3].map((k) => { const s = ls('tycoon-slot-' + k); return `<button type="button" class="ty-btn" data-v="${k}" ${s && s.S ? '' : 'disabled'}>${s && s.S ? `欄位 ${k} · ${esc(D.byKey[s.S.worlds[0]].name)}${s.S.mode === 'linked' ? '（三界）' : ''} 第 ${s.S.round} 輪 · ${new Date(s.t).toLocaleDateString()}` : '欄位 ' + k + ' · 空的'}</button>`; }).join('');
    const v = await sheet(`<h3>讀取存檔</h3><div class="ty-opts many">${rows}</div>`);
    if (!v) return;
    const s = ls('tycoon-slot-' + v);
    if (s && s.S && (!savedGame() || await confirmSheet('要讀取欄位 ' + v + ' 嗎？', '這會取代上一局的自動存檔。'))) begin(s.S, s.meta, s.opt);
  }
  function recordsSheet() {
    const rec = ls('tycoon-records') || { games: [], stats: {} }, st = rec.stats || {};
    const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
    sheet(`<h3>戰績</h3><div class="ty-stats"><div><small>對局</small><b>${st.played || 0}</b></div><div><small>勝場</small><b>${st.won || 0}</b></div><div><small>勝率</small><b>${pct(st.won || 0, st.played || 0)}</b></div><div><small>最高資產</small><b>${st.best ? $n(st.best) : '—'}</b></div></div>
      <ul class="ty-list">${['rose', 'ocean', 'neon', 'linked'].map((k) => { const x = st[k] || {}; return `<li><span>${k === 'linked' ? '三界連動' : esc(D.byKey[k].name)}</span><b>${x.p || 0} 局 · 勝 ${x.w || 0}</b></li>`; }).join('')}</ul>
      <h4>最近</h4><ol class="ty-log">${(rec.games || []).slice(0, 20).map((g) => `<li>${new Date(g.t).toLocaleDateString()} · ${esc(g.world)} · ${esc(g.winner)} 獲勝 · 你第 ${g.myRank || '—'} 名</li>`).join('') || '<li>還沒有紀錄</li>'}</ol>`);
  }

  /* ───── 結算 ───── */
  function result() {
    const S = app.S; if (!S || !S.over || app.shown === S) return; app.shown = S;
    const order = S.players.slice().sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const me = S.players.find((p) => p.kind === 'human'), maxW = Math.max(1, ...S.players.map((p) => E.worth(S, p.id)));
    const winner = S.players[S.winner] || order[0];
    const reason = { time: '回合數到了', goal: '達成勝利條件', last: '只剩一位玩家', humans: '你出局了' }[S.reason] || '';
    record(S);
    ls('tycoon-v3', null);
    Snd().win();
    sheet(`<div class="ty-res"><p class="kick">${esc(reason)}</p>
      <span class="crown">${ico('i-crown')}${avatarHTML({ name: winner.name, avatar: (app.meta[winner.id] || {}).avatar }, 64, winner.color)}</span>
      <h2>${esc(winner.name)} 獲勝</h2>
      <ol class="ty-rank">${order.map((p) => { const wv = E.worth(S, p.id); return `<li style="--c:${p.color}"><span class="no">${p.rank || '—'}</span>${avatarHTML({ name: p.name, avatar: (app.meta[p.id] || {}).avatar }, 34, p.color)}<div><span class="hd"><b>${esc(p.name)}${p.kind === 'human' && p.name !== '你' ? '（你）' : ''}</b><span>${$n(wv)}</span></span><span class="bar"><i style="width:${Math.max(3, wv / maxW * 100).toFixed(1)}%"></i></span><span class="st"><i>收租 ${$n(p.st.rentGot)}</i><i>付租 ${$n(p.st.rentPaid)}</i><i>買地 ${p.st.bought}</i><i>加蓋 ${p.st.built}</i><i>繞圈 ${p.st.laps}</i></span></div></li>`; }).join('')}</ol>
      <div class="ty-opts two"><button type="button" class="ty-btn pri" data-v="again">再來一局</button><button type="button" class="ty-btn" data-v="menu">回收藏館</button></div></div>`, null, { locked: true, cls: 'res' }).then((v) => {
      if (v === 'again') { const L = app.lobby; leaveGame(); if (L) { app.lobby = L; startFromLobby(); } else menu(); }
      else { leaveGame(); menu(); }
    });
    void me;
  }
  function record(S) {
    const rec = ls('tycoon-records') || { games: [], stats: {} }, st = rec.stats = rec.stats || {};
    const me = S.players.find((p) => p.kind === 'human'), key = S.mode === 'linked' ? 'linked' : S.worlds[0];
    st.played = (st.played || 0) + 1; if (me && S.winner === me.id) st.won = (st.won || 0) + 1;
    st[key] = st[key] || { p: 0, w: 0 }; st[key].p++; if (me && S.winner === me.id) st[key].w++;
    if (me) st.best = Math.max(st.best || 0, E.worth(S, me.id));
    rec.games = [{ t: Date.now(), world: S.mode === 'linked' ? '三界連動' : D.byKey[key].name, winner: (S.players[S.winner] || {}).name || '', myRank: me ? me.rank : null, rounds: S.round, reason: S.reason, players: S.players.map((p) => ({ name: p.name, rank: p.rank, worth: E.worth(S, p.id), human: p.kind === 'human' })) }].concat(rec.games || []).slice(0, 40);
    ls('tycoon-records', rec);
  }
  function save(key = 'tycoon-v3') {
    if (!app.S || app.S.over) return false;
    const ok = ls(key, { S: app.S, meta: app.meta, opt: app.opt, t: Date.now() });
    if (!ok && (key !== 'tycoon-v3' || !app.saveError)) toast('存檔失敗，請確認裝置有可用空間', 4000);
    app.saveError = !ok;
    return ok;
  }

  /* ───── AI 的台詞與表情 ───── */
  const KIND = { buy: 'buy', build: 'build', rent: 'payRent', broke: 'broke', trade: 'trade' };
  function react(ev, actor) {
    const S = app.S; if (!S) return;
    for (const e of ev) {
      if (e.t === 'rent') { const a = S.players[e.pid], b = S.players[e.to]; if (b && b.kind === 'ai' && Math.random() < 0.5) say(b.id, 'getRent', { n: e.n, from: a.name }); else if (a && a.kind === 'ai' && Math.random() < 0.6) say(a.id, 'payRent', { n: e.n, to: b && b.name }); if (a && a.kind === 'ai' && e.n > 3000 && Math.random() < 0.6) app.scene.emote(a.id, '😭'); }
      else if (e.t === 'buy' && S.players[e.pid].kind === 'ai' && Math.random() < 0.45) say(e.pid, 'buy', { place: D.byKey[e.w].board[e.i].name });
      else if (e.t === 'build' && S.players[e.pid].kind === 'ai' && Math.random() < 0.5) { say(e.pid, 'build', { place: D.byKey[e.w].board[e.i].name, lv: e.lv }); if (e.lv >= 4) app.scene.emote(e.pid, '✨'); }
      else if (e.t === 'dice' && e.dbl && S.players[e.pid].kind === 'ai' && Math.random() < 0.4) say(e.pid, 'dbl', {});
      else if (e.t === 'broke' && S.players[e.pid].kind === 'ai') say(e.pid, 'broke', {});
      else if (e.t === 'trade' && S.players[e.to] && S.players[e.to].kind === 'ai') say(e.to, 'trade', { ok: e.ok });
      else if (e.t === 'over' && S.players[e.winner] && S.players[e.winner].kind === 'ai') say(e.winner, 'win', {});
      else if ((e.t === 'antique' && e.act === 'gain') || (e.t === 'creature' && e.fresh)) { if (S.players[e.pid].kind === 'ai' && Math.random() < 0.35) say(e.pid, 'find', {}); }
    }
    void KIND; void actor;
  }
  function bubble(pid, text) {
    const S = app.S; if (!S || !text) return;
    const p = S.players[pid], box = $('#tySays');
    const el = document.createElement('div'); el.className = 'ty-say'; el.style.setProperty('--c', p.color);
    el.innerHTML = `${avatarHTML({ name: p.name, avatar: (app.meta[pid] || {}).avatar }, 24, p.color)}<p><b>${esc(p.name)}</b>${esc(text)}</p>`;
    box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3600);
  }
  function say(pid, kind, ctx) {
    const S = app.S; if (!S) return;
    const canned = AI.line(S, pid, kind, ctx) || '';
    const live = !DATA.mock && host && !app.talkBusy && Date.now() - app.talkAt > 9000 && ['payRent', 'getRent', 'broke', 'win', 'trade', 'build'].includes(kind);
    if (!live) { bubble(pid, canned); return; }
    app.talkBusy = true; app.talkAt = Date.now();
    const p = S.players[pid], m = app.meta[pid] || {}, w = D.byKey[p.w || S.worlds[0]];
    const what = { payRent: `你付了 $${ctx.n} 過路費給 ${ctx.to}`, getRent: `${ctx.from} 剛付給你 $${ctx.n} 過路費`, broke: '你破產了', win: '你贏了這一局', trade: ctx.ok ? '你剛完成一筆交易' : '你拒絕了一筆交易', build: `你把「${ctx.place}」蓋到了新的等級` }[kind];
    const system = '你在一款溫馨的桌遊裡扮演一位玩家，只說一句很短的台詞（16 字內），繁體中文、口語、有個性。語氣溫暖友善，不曖昧、不調情、不說教。' + (m.family ? '你和使用者是家人，像家人之間那樣親切自然。' : '');
    const prompt = `遊戲：餘溫大富翁，世界「${w.name}」。你是「${p.name}」${m.persona ? '，個性：' + m.persona : ''}。剛剛：${what}。你現在有 $${p.cash}。只輸出台詞本身。`;
    let shown = false;
    const timer = setTimeout(() => { shown = true; bubble(pid, canned); }, 8000);
    api('/api/ai/design', { body: { system, prompt, maxTokens: 60, fast: true, timeoutMs: 10000 } }).then((r) => {
      clearTimeout(timer); if (shown) return;
      const t = String((r && r.text) || '').replace(/["「」『』“”]/g, '').split('\n')[0].trim().slice(0, 28);
      bubble(pid, t || canned);
    }).catch(() => { clearTimeout(timer); if (!shown) bubble(pid, canned); }).finally(() => { app.talkBusy = false; });
  }

  /* ───── 彈出視窗 ───── */
  let sheetClose = null;
  function sheet(html, onPick, opt) {
    opt = opt || {};
    if (sheetClose) sheetClose(undefined, true);
    return new Promise((resolve) => {
      const sh = $('#tySheet'), pn = $('#tyPanel');
      pn.className = 'ty-panel' + (opt.cls ? ' ' + opt.cls : '');
      const br = $('#tyBar').getBoundingClientRect();                  // 橫式靠右的資訊卡要停在操作列上面
      sh.style.setProperty('--barH', br.height ? Math.round(innerHeight - br.top) + 'px' : '0px');
      pn.innerHTML = html + (opt.locked ? '' : '<button type="button" class="ty-x" data-close aria-label="關閉">' + ico('i-close') + '</button>');
      sh.hidden = false; void sh.offsetWidth; sh.classList.add('on'); pn.scrollTop = 0;
      app.pickTile = opt.pickTile || null; app.pickTileCb = opt.pickTile ? (v) => close(v) : null;
      let done = false;
      const close = (v, quick) => {
        if (done) return; done = true; sheetClose = null; app.pickTile = null; app.pickTileCb = null;
        sh.removeEventListener('click', click); document.removeEventListener('keydown', key);
        sh.classList.remove('on');
        if (quick) sh.hidden = true; else setTimeout(() => { if (!sheetClose) sh.hidden = true; }, 260);
        resolve(v);
      };
      const click = (e) => {
        const t = e.target.closest('[data-v],[data-close]'); if (!t || !sh.contains(t)) return;
        if (t.hasAttribute('data-close')) { if (!opt.locked || t.classList.contains('ty-btn')) close(undefined); return; }
        if (t.disabled) return;
        Snd().ui();
        if (onPick) onPick(t.dataset.v, t, close); else close(t.dataset.v);
      };
      const key = (e) => { if (e.key === 'Escape' && !opt.locked) close(undefined); };
      sh.addEventListener('click', click); document.addEventListener('keydown', key);
      sheetClose = close;
      if (opt.pickTile) { sh.classList.add('peek'); } else sh.classList.remove('peek');
      sh.classList.toggle('info', !!opt.info);
    });
  }
  function toast(text, ms) {
    const box = $('#tyToasts'); if (!box) return;
    const t = document.createElement('div'); t.className = 'ty-toast'; t.textContent = text; box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms || 2200);
  }

  /* ───── 事件 ───── */
  function onClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || b.closest('#tySheet')) return;
    const a = b.dataset.a, v = b.dataset.v;
    Snd().unlock();
    if (a === 'world') { Snd().ui(); app.menuOn = v; lobby(v, false); }
    else if (a === 'dot') { const c = $('#tyMenu .ty-wcard.w-' + v); if (c) c.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); }
    else if (a === 'linked' && b.tagName === 'BUTTON') lobby('rose', true);
    else if (a === 'resume') { const sv = savedGame(); if (sv) begin(sv.S, sv.meta, sv.opt); }
    else if (a === 'slots') slotsSheet();
    else if (a === 'records') recordsSheet();
    else if (a === 'menu') menu();
    else if (a === 'lw') { app.lobby.wk = v; lobbyUI(); worldAttr(); }
    else if (a === 'addseat') pickChar();
    else if (a === 'rmseat') { app.lobby.seats.splice(+b.dataset.i, 1); lobbyUI(); }
    else if (a === 'start') startFromLobby();
    else if (a === 'opt') { if (app.done) app.done({ id: v }); }
    else if (a === 'items') itemsFlow();
    else if (a === 'build') listFlow(/^build:/, '建設（同一區兩塊以上，任選一塊加蓋）');
    else if (a === 'exhibit') listFlow(/^exhibit:/, '展出古董');
    else if (a === 'trade') tradeFlow();
    else if (a === 'gmenu') gameMenu();
    else if (a === 'assets') assetsSheet();
    else if (a === 'bag') bagSheet();
    else if (a === 'log') logSheet();
    else if (a === 'pl') { if (Date.now() - (app.pressAt || 0) > 700) playerSheet(+v); }
    else if (a === 'react') { sendEmote(v); closeReact(); }
    else if (a === 'view' && app.scene?.flat) { if (v === 'top') mapIndex(); else app.scene.setView('follow'); }
    else if (a === 'view') { app.opt.view = v; if (app.scene) app.scene.setView(v); viewUI(); save(); }
  }
  /** 長按自己的頭像：頭像下面冒出一排小表情 */
  function reactPop(pl) {
    closeReact(); if (!app.S) return;
    const g = $('#tyGame').getBoundingClientRect(), r = pl.getBoundingClientRect(), col = getComputedStyle($('#tyPls')).flexDirection === 'column';
    const box = document.createElement('div'); box.className = 'ty-react'; box.id = 'tyReact'; box.setAttribute('role', 'menu'); box.setAttribute('aria-label', '表情');
    box.innerHTML = EMO.slice(0, 6).map((x) => `<button type="button" role="menuitem" data-a="react" data-v="${x}" aria-label="表情 ${x}">${x}</button>`).join('');
    $('#tyGame').appendChild(box);
    const w = box.offsetWidth;
    box.style.left = Math.round(clamp((col ? r.right + 10 : r.left) - g.left, 8, g.width - w - 8)) + 'px';
    box.style.top = Math.round((col ? r.top : r.bottom + 8) - g.top) + 'px';
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* 略過 */ }
    app.reactOff = (e) => { if (!e.target.closest('#tyReact')) closeReact(); };
    setTimeout(() => { if (app.reactOff) document.addEventListener('pointerdown', app.reactOff, true); }, 0);
  }
  function closeReact() { const b = $('#tyReact'); if (b) b.remove(); if (app.reactOff) { document.removeEventListener('pointerdown', app.reactOff, true); app.reactOff = null; } }
  function sendEmote(v) {
    if (!v || !app.S) return;
    const me = app.S.players.find((p) => p.kind === 'human'); if (me && app.scene) app.scene.emote(me.id, v);
    const ais = app.S.players.filter((p) => p.kind === 'ai' && !p.out);
    if (ais.length && Math.random() < 0.7) { const q = ais[Math.floor(Math.random() * ais.length)]; setTimeout(() => app.scene && app.scene.emote(q.id, { '😆': '😆', '😭': '🙏', '👏': '😊', '😤': '😅', '❤️': '❤️' }[v] || '😊'), 700); }
  }
  function onChange(e) {
    const t = e.target, a = t.dataset.a, L = app.lobby; if (!a || !L) return;
    if (a === 'linked') { L.linked = t.checked; lobbyUI(); }
    else if (a === 'goal') { L.goal = t.value; lobbyUI(); }
    else if (a === 'rounds') L.rounds = +t.value;
    else if (a === 'bankrupt') L.bankrupt = t.value;
    else if (a === 'renderer') { renderPref = t.value; ls(RENDERER, renderPref); }
    else if (a === 'surface') L.surface = t.value;
    else if (a === 'arch') L.seats[+t.dataset.i].arch = t.value;
    else if (a === 'diff') L.seats[+t.dataset.i].diff = +t.value;
  }
  function onInput(e) { if (e.target.id === 'tyMe' && app.lobby) app.lobby.seats[0].name = e.target.value.trim() || '你'; }
  // 圖示：建設按鈕用的房子
  if (!document.getElementById('i-house')) void 0;
  window.addEventListener('resize', () => { requestAnimationFrame(insets); if (app.screen === 'menu' && app.menuUpd) app.menuUpd(); closeReact(); });

  shellHooks();
  window.TycoonApp = {
    mount,
    show() { app.visible = true; worldAttr(); if (app.screen === 'game') { document.documentElement.classList.add('ty-playing'); if (app.scene) app.scene.stage.start(); if (!app.looping && app.S && !app.S.over) loop(); } },
    hide() { save(); app.visible = false; worldAttr(); document.documentElement.classList.remove('ty-playing'); if (app.scene) app.scene.stage.stop(); },
    state: app, begin, save, menu
  };
})();
