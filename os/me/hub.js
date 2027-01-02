/* 「我的」首頁（window.WarmthMe，畫在 os/Settings.dc.html 的 #sthub）
   由上到下：標題 → 搜尋 → 個人資料與四個數字 → 會員｜錢包 → 目前身份 → 十個分類 → 頁尾。
   這裡只管首頁長什麼樣子和資料從哪裡讀；分類裡有哪些列、怎麼切換在 os/settings-hub.js。
   數字都是真的：好友＝沒有封鎖的角色，動態＝朋友圈裡你發的，訪客＝看過、按讚、留言過你動態的角色，收藏＝收藏夾；讀不到就顯示「—」。 */
(function () {
  'use strict';
  const W = window.WOS;
  if (!W || window.WarmthMe) return;

  // g：首頁第幾張卡片（-1＝不在清單裡，從別的入口進去）
  const CATS = [
    { k: 'friends', g: 0, d: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.8 19.5a6.2 6.2 0 0 1 12.4 0M15.8 4.9a3.5 3.5 0 0 1 0 6.3M18 13.9a6.2 6.2 0 0 1 3.2 5.6' },
    { k: 'collect', g: 0, d: 'M6.5 4h11v16L12 16.2 6.5 20z' },
    { k: 'desk', g: 0, d: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM16.5 13.5v6M13.5 16.5h6' },
    { k: 'look', g: 1, d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01' },
    { k: 'notify', g: 1, d: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4' },
    { k: 'companion', g: 1, d: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5zM9 10.5h.01M12 10.5h.01M15 10.5h.01' },
    { k: 'account', g: 2, d: 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6zM9 12l2.2 2.2L15.5 10' },
    { k: 'service', g: 2, d: 'M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0zM12 16v5' },
    { k: 'device', g: 2, d: 'M4.5 6.5C4.5 5 7.9 3.8 12 3.8s7.5 1.2 7.5 2.7S16.1 9.2 12 9.2 4.5 8 4.5 6.5zM4.5 6.5v11c0 1.5 3.4 2.7 7.5 2.7s7.5-1.2 7.5-2.7v-11M4.5 12c0 1.5 3.4 2.7 7.5 2.7s7.5-1.2 7.5-2.7' },
    { k: 'help', g: 2, d: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.6M12 17h.01' },
    { k: 'profile', g: -1, d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0' },
    { k: 'wallet', g: -1, d: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5A2.5 2.5 0 0 0 6.5 10H20v9H6.5A2.5 2.5 0 0 1 4 16.5zM16.5 14.5h.01' }
  ];

  const T = (k, vars) => { const s = window.WarmthI18n ? window.WarmthI18n.t(k) : k; return vars ? String(s).replace(/\{(\w)\}/g, (_, x) => vars[x]) : s; };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const icon = (d, n = 20, w = 1.6) => '<svg aria-hidden="true" width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const CHEV = '<svg class="sh-chev" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  /** 一列：圖示、標題、說明、箭頭。o：keys 搜尋用的其他說法、popup 開的是小面板、end 右邊放什麼（預設箭頭）、href 外部連結、box 右邊有開關所以整列不是按鈕 */
  function line(id, d, title, sub, run, o = {}) {
    const b = document.createElement(o.href ? 'a' : o.box ? 'div' : 'button');
    if (o.href) { b.href = o.href; b.target = '_blank'; b.rel = 'noopener'; } else if (!o.box) b.type = 'button';
    b.className = 'row'; b.dataset.wos = id;
    if (o.keys) b.dataset.shKeys = o.keys;
    if (o.popup) b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<span class="tile">' + icon(d) + '</span><span style="flex:1;min-width:0"><span class="rt"></span><span class="rs"></span></span>' + (o.end == null ? CHEV : o.end);
    b.querySelector('.rt').textContent = title;
    b.querySelector('.rs').textContent = sub || '';
    if (run) b.addEventListener('click', () => run(b));
    return b;
  }
  const say = (row, s) => { const el = row && row.querySelector('.rs'); if (el && el.textContent !== s) el.textContent = s; };
  /** 開關。flip(想要的值) 回 false 代表沒有存成，開關留在原位 */
  function knob(label, on, flip) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'wk-switch'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', label);
    b.set = (v) => b.setAttribute('aria-checked', String(!!v));
    b.set(on);
    b.addEventListener('click', async () => { const v = b.getAttribute('aria-checked') !== 'true'; b.set(v); if (await flip(v) === false) b.set(!v); });
    return b;
  }
  const json = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const host = () => { try { return window.top; } catch (e) { return window; } };
  const name = (k) => T('set.cat.' + k);

  // ---------- 身份：真的身份清單（window.YWIdn，多重身份），沒登入就只有主帳號 ----------
  const COL = [['var(--me-av,#D5E0EC)', 'var(--me-avk,#3E5A7A)'], ['#6E6A8A', '#F4F1FA'], ['#E8DFD3', '#343230'], ['#C99A6E', '#2A1A0C'], ['#7FA59B', '#0E2420'], ['#D6B8C0', '#3A2228'], ['#9C93B8', '#1A1630'], ['#7FA6B3', '#0B2229']];
  const TYPES = ['daily', 'oc', 'dream', 'creator', 'anon', 'story', 'standalone'];
  function idnApi() { try { if (window.top.YWIdn) return window.top.YWIdn; } catch (e) { /* 用這一頁自己的 */ } return window.YWIdn || null; }
  function identity() {
    const Y = idnApi();
    let cur = null;
    try { cur = Y && Y.online && Y.online() && Y.active ? Y.active() : null; } catch (e) { cur = null; }
    if (!cur) return { id: '', name: (json('warmth.profile') || {}).name || (json('yowen_session') || {}).nick || T('nav.me'), handle: '', role: T('me.idn.acct'), img: '', c: COL[0] };
    let h = 0;
    for (const x of String(cur.identity_id || '')) h = (h * 31 + x.charCodeAt(0)) >>> 0;
    const u = typeof cur.avatar === 'string' ? cur.avatar.trim() : '';
    return { id: cur.identity_id, main: !!cur.is_primary, name: cur.nickname || T('nav.me'), handle: cur.handle || '', img: /^(https:\/\/|data:image\/(png|jpe?g|webp|gif|avif);)/i.test(u) ? u : '', c: COL[h % COL.length],
      role: cur.is_primary ? T('me.idn.main') : TYPES.indexOf(cur.identity_type) >= 0 ? T('me.idn.' + cur.identity_type) : T('me.idn.main') };
  }
  /** 頭像：有圖用圖，沒有就用名字的第一個字 */
  function face(el, who) {
    el.style.background = who.c ? who.c[0] : ''; el.style.color = who.c ? who.c[1] : '';
    if (who.img) {
      let im = el.querySelector('img');
      if (!im) { im = new Image(); im.alt = ''; im.draggable = false; el.replaceChildren(im); }
      if (im.getAttribute('src') !== who.img) {
        im.onerror = () => { if (im.parentNode === el) face(el, { ...who, img: '' }); };
        im.src = who.img;
      }
    } else {
      const mark = Array.from(who.mark || who.name || '')[0] || '';
      if (el.firstElementChild || el.textContent !== mark) el.textContent = mark;
    }
  }

  // ---------- 動態與訪客：朋友圈存在這台的那一份 ----------
  // 設計稿附的示範貼文（數字編號 50 以內、沒有上過伺服器）不算
  function feed(known) {
    const m = json('warmth.moments'), P = m && Array.isArray(m.posts) ? m.posts : null;
    if (!P) return null;
    const mine = P.filter((p) => p && p.by === 'me' && !(!p.srv && typeof p.id === 'number' && p.id <= 50)), who = new Map();
    const add = (k, f) => { if (!k || k === 'me' || (known && !known.has(k))) return; const v = who.get(k) || { key: k, see: 0, like: 0, cm: 0 }; v[f]++; who.set(k, v); };
    for (const p of mine) {
      const likes = Array.isArray(p.likes) ? p.likes : [];
      const cms = Array.isArray(p.comments) ? p.comments.map((c) => c && c.by) : [];
      const seen = Array.isArray(p.seen) ? p.seen : [];
      for (const k of new Set([...seen, ...likes, ...cms])) add(k, 'see');
      for (const k of likes) add(k, 'like');
      for (const k of cms) add(k, 'cm');
    }
    return { posts: mine.length, visits: [...who.values()].sort((a, b) => b.see + b.like + b.cm - a.see - a.like - a.cm) };
  }
  const favs = () => { const a = json('warmth.favorites.v1'); return Array.isArray(a) ? a.length : 0; };

  // ---------- 會員與虹幣：餘溫官方帳號（yw-official.js） ----------
  const official = () => { try { return host().YWOfficial || null; } catch (e) { return null; } };
  const PLAN = { free: '初見', lite: '晨曦', plus: '微光', twilight: '暮光', premium: '星語', pro: '星環', infinity: '無垠' };
  function plan() { const O = official(); try { return O && O.signedIn ? PLAN[O.tierCached()] || '' : ''; } catch (e) { return ''; } }
  // A single, read-only balance for the profile tile and the wallet pane.
  // Legacy local points belong to other features. No wallet data on disk.
  const balance = (() => {
    const blank = status => ({ status, coins: null, paid: null, bonus: null });
    let state = blank(''), stamp = 0, client, owner, epoch = 0, reading;
    let visible = true, mounted = false, retired = false;
    const account = () => W.draftOwner?.();
    const valid = o => !retired && !!o && o.signedIn && W.isCurrentProfile?.() !== false;
    const current = () => client === official() && owner === account() && valid(client);
    function show(next) {
      state = next;
      document.dispatchEvent(new Event('me:balance'));
    }
    function clear(status = '') {
      ++epoch;
      reading = null;
      stamp = 0;
      client = official();
      owner = account();
      show(blank(status));
    }
    function read(force = false) {
      mounted = true;
      if (!current()) clear();
      if (!visible || !W.live || !current() || !client.wallet || reading) return;
      if (!force && state.status === 'pending') return;
      const age = Date.now() - stamp;
      if (!force && state.coins != null && age >= 0 && age < 15000) return;
      const id = ++epoch;
      const active = () => id === epoch && current();
      const job = Promise.resolve().then(() => active() && visible ? client.wallet(40,{summary:true}) : null)
        .then(w => {
          if (!active()) return;
          if (!Number.isSafeInteger(w?.coins) || w.coins < 0) { clear('bad'); return; }
          const split = Number.isSafeInteger(w.paid) && Number.isSafeInteger(w.bonus) &&
            w.paid >= 0 && w.bonus >= 0 && w.paid + w.bonus === w.coins;
          stamp = Date.now();
          show({ status: '', coins: w.coins, paid: split ? w.paid : null, bonus: split ? w.bonus : null });
        }, () => { if (active()) clear('bad'); })
        .finally(() => { if (reading === job) reading = null; });
      reading = job;
      show({ ...state, status: 'load' });
    }
    function receipt(e) {
      const value = e.detail?.coins;
      const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
      if (!Number.isSafeInteger(n) || n < 0) {
        if (e.type === 'yw-official-wallet-updated' || Number(e.detail?.rc) > 0) {
          clear();
          if (mounted) read();
        }
        return;
      }
      ++epoch;
      reading = null;
      client = official();
      owner = account();
      stamp = Date.now();
      show({ ...blank(''), coins: n });
    }
    W.listenHost('yw-len-paid', receipt);
    W.listenHost('yw-official-wallet-updated', receipt);
    W.listenHost('yw-official-settlement-pending', () => clear('pending'));
    W.listenHost('yw-official-account', () => clear());
    W.onOwnerChange?.(() => { retired = true; clear(); });
    W.onVisibility?.(on => {
      visible = on;
      if (on && mounted) read();
    });
    return { read, snapshot: () => current() ? state : blank('') };
  })();
  function coins() { return balance.snapshot().coins; }

  /** 畫出首頁。o：{ hub, open(分類), query(字)→結果列, idn(), prev() } */
  function build(o) {
    const { hub } = o, group = (g) => CATS.filter((c) => c.g === g);
    hub.innerHTML = '<header class="me-top"><button type="button" class="me-exit" aria-label="' + esc(T('me.back')) + '">' + icon('M15 6l-6 6 6 6', 19, 2) + '</button><h1>' + esc(T('nav.settings')) + '</h1></header>' +
      '<label class="sh-search sh-hub">' + icon('M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4', 17, 2) + '<input type="search" enterkeyhint="search" autocomplete="off" placeholder="' + esc(T('me.search')) + '" aria-label="' + esc(T('me.search')) + '">' +
      '<button type="button" class="sh-x" aria-label="' + esc(T('set.search.clear')) + '" hidden>' + icon('M7 7l10 10M17 7L7 17', 14, 2.2) + '</button></label>' +
      '<div class="me-hits" role="status" hidden></div><div class="me-body">' +
      '<section class="gc me-card"><div class="me-who"><button type="button" class="me-face me-av" data-a="face"></button>' +
      '<button type="button" class="me-id" data-a="profile"><span class="me-name"><b></b><i></i></span><small></small><span class="me-edit">' + esc(T('me.edit')) + icon('M9 6l6 6-6 6', 13, 2.2) + '</span></button></div>' +
      '<div class="me-nums">' + ['friends', 'posts', 'visits', 'favs'].map((k) => '<button type="button" data-a="n-' + k + '"><b>—</b><small>' + esc(T('me.n.' + k)) + '</small></button>').join('') + '</div></section>' +
      '<div class="me-pair"><button type="button" class="gc me-tile" data-a="member"><b>' + icon('M4 8l4.2 3.4L12 5.5l3.8 5.9L20 8l-1.6 10H5.6z', 18) + esc(T('me.member')) + '</b><small></small></button>' +
      '<button type="button" class="gc me-tile" data-a="wallet"><b>' + icon(CATS[11].d, 18) + esc(T('me.wallet')) + '</b><small></small></button></div>' +
      '<button type="button" class="gc me-idn" data-a="idn"><span class="me-idn-h"><span>' + esc(T('me.idn')) + '</span><span>' + esc(T('me.idn.go')) + icon('M9 6l6 6-6 6', 13, 2.2) + '</span></span>' +
      '<span class="me-idn-b"><span class="me-face"></span><span><b></b><small><i></i><span></span></small></span></span></button>' +
      [0, 1, 2].map((g) => '<div class="sh-grid">' + group(g).map((c) => '<button type="button" class="sh-cat" data-cat="' + c.k + '"><span class="tile">' + icon(c.d) + '</span><span class="sh-tx"><b>' + esc(c.k === 'collect' ? T('set.cat.collect.l') : name(c.k)) + '</b><small>' + esc(T('set.cat.' + c.k + '.s')) + '</small></span>' + CHEV + '</button>').join('') + '</div>').join('') +
      '<p class="me-foot"></p></div>';

    const $ = (s) => hub.querySelector(s), body = $('.me-body'), hits = $('.me-hits'), input = $('input'), clear = $('.sh-x'), av = $('.me-av');
    let mode = '', friends = null, known = null, label = null, space = null, photo = '', turn = 0;
    const put = (el, v) => { v = String(v); if (el.textContent !== v) el.textContent = v; };
    const num = (k, v) => put($('[data-a="n-' + k + '"] b'), v == null ? '—' : v > 9999 ? '9999+' : v);

    // 同一輪頭像、身份、好友、在線狀態分別回來。只留統計，不複製朋友圈正文與收藏。
    let activity = null, savedCount = 0, visitors = 0, retired = false;
    function filterVisitors() {
      visitors = 0;
      if (activity) for (const v of activity.visits) if (!known || known.has(v.key)) visitors++;
    }
    function refreshCounts(key) {
      if (retired) return;
      if (!key || key.endsWith('warmth.moments')) {
        activity = feed();
        filterVisitors();
      }
      if (!key || key.endsWith('warmth.favorites.v1')) {
        savedCount = favs();
        if (o.onSavedCount) o.onSavedCount(savedCount);
      }
    }
    function paint() {
      if (retired) return;
      const me = identity(), c = coins(), p = plan(), acc = label, nick = acc && acc.name !== '我' ? acc.name : me.name, B = window.WarmthBadge, sku = B && B.shown();
      face(av, Object.assign({}, me, { img: photo || me.img, name: nick }));
      const avatarLabel = T('me.p.avatar');
      if (av.getAttribute('aria-label') !== avatarLabel) av.setAttribute('aria-label', avatarLabel);
      put($('.me-name b'), nick);
      const mark = $('.me-name i'); if (mark.dataset.sku !== (sku || '')) { mark.dataset.sku = sku || ''; mark.innerHTML = sku ? B.svg(sku, 22) : ''; }
      put($('.me-id small'), acc ? acc.handle : me.handle ? '@' + me.handle : '');
      num('friends', friends); num('posts', activity ? activity.posts : 0); num('visits', visitors); num('favs', savedCount);
      put($('[data-a="member"] small'), p ? T('me.member.now', { n: p }) : T('me.member.s'));
      put($('[data-a="wallet"] small'), c == null ? T('me.wallet.s') : c.toLocaleString('en-US'));
      face($('.me-idn-b .me-face'), me);
      put($('.me-idn-b b'), me.name);
      put($('.me-idn-b small span'), me.role + (mode ? T('me.sep') + T(mode === 'none' ? 'me.off' : 'me.on') : ''));
      const dot = $('.me-idn-b small i'), status = mode && mode !== 'none' ? 'on' : '';
      if (dot.hidden !== !mode) dot.hidden = !mode;
      if (dot.className !== status) dot.className = status;
    }
    // 名字、帳號名稱、頭像、好友數要問後端；換身份或中途又問一次時，舊的回覆不算
    // 首頁只需要訪客的既有代號及好友數。角色卡、封鎖原因與頭像留給需要的子頁。
    let revision = '', reading, visible = !W.onVisibility, deferred = false, queued = false;
    let refreshJob = 0, profileChanged = false;
    function cancelRead() {
      reading?.abort();
      reading = null;
    }
    async function readIndex() {
      cancelRead();
      const ticket = reading = new AbortController();
      try {
        const result = await W.api('/api/characters?view=friend-index' + (revision ? '&since=' + encodeURIComponent(revision) : ''), { signal: ticket.signal });
        if (reading !== ticket || retired || !visible || !result || result.unchanged) return;
        if (Array.isArray(result)) {
          // The previous local engine ignores the projection. Match the list's
          // first entry for each key, including a blocked former visitor.
          if (!window.WarmthChars) return;
          const keys = new Set();
          let total = 0;
          for (const c of result) {
            if (!c?.id || !c.name || c.kind === 'npc') continue;
            const key = window.WarmthChars.key(c);
            if (keys.has(key)) continue;
            keys.add(key);
            if (!c.data?.blocked) total++;
          }
          revision = '';
          known = keys;
          friends = total;
        } else {
          if (!Array.isArray(result.keys) || !Number.isSafeInteger(result.friends) ||
              result.friends < 0 || result.friends > result.keys.length) return;
          known = new Set(result.keys);
          friends = result.friends;
          revision = result.revision || '';
        }
        filterVisitors();
        paint();
      } catch { /* 保留上一次數字，回到此頁或名單有變動時再讀。 */ }
      finally { if (reading === ticket) reading = null; }
    }
    W.onVisibility?.(on => {
      visible = on;
      if (!on) { ++turn; deferred = true; stopRefresh(); }
      else if (deferred) load();
    });
    function load() {
      if (retired || queued) return;
      if (!visible) { deferred = true; return; }
      deferred = false;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (!retired && visible) reload();
      });
    }
    function reload() {
      refreshCounts();
      paint();
      const t = ++turn, ok = () => t === turn;
      if (!W.live) return;
      // 完整名片只在打開個人主頁時讀取。較晚抵達的舊摘要不能蓋掉剛改好的名字。
      const before = space;
      W.api('/api/an/space?view=identity').then((r) => {
        if (!ok() || space !== before || !r || !r.account) return;
        label = r.account;
        if (space && (space.account.name !== label.name || space.account.handle !== label.handle)) space = null;
        paint();
      }, () => { /* 顯示身份的名字 */ });
      if (window.WarmthAvatar) window.WarmthAvatar.profile().then((r) => { if (ok()) { photo = r.src || ''; paint(); } });
      readIndex();
      balance.read();
    }

    // ---------- 頭像：點一下看主頁，長按切換身份，點兩下回到上一個身份 ----------
    let hold = 0, tap = 0, held = false, at = null;
    const stop = () => { clearTimeout(hold); hold = 0; };
    av.addEventListener('pointerdown', (e) => {
      stop(); held = false; at = [e.clientX, e.clientY];
      hold = setTimeout(() => { held = true; clearTimeout(tap); tap = 0; try { if (navigator.vibrate) navigator.vibrate(12); } catch (x) { /* 略過 */ } o.idn(); }, 520);
    });
    ['pointercancel', 'pointerleave'].forEach((n) => av.addEventListener(n, stop));
    av.addEventListener('contextmenu', (e) => e.preventDefault());
    av.addEventListener('click', (e) => {
      stop();
      if (held) { held = false; return; }
      if (!e.detail) { o.open('profile'); return; }   // 鍵盤、讀屏
      if (at && Math.abs(e.clientX - at[0]) + Math.abs(e.clientY - at[1]) > 14) return;
      if (tap) { clearTimeout(tap); tap = 0; o.prev(); return; }
      tap = setTimeout(() => { tap = 0; o.open('profile'); }, 280);
    });

    // ---------- 搜尋：結果直接列在首頁 ----------
    function search() {
      const q = input.value.trim(), list = q ? o.query(q) : [];
      clear.hidden = !input.value; hits.hidden = !q; body.hidden = !!q;
      hits.replaceChildren();
      if (!q) return;
      if (!list.length) { const p = document.createElement('p'); p.className = 'sh-none'; p.textContent = T('set.none'); hits.append(p); return; }
      const box = document.createElement('div');
      box.className = 'gc';
      for (const r of list) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'row'; b.dataset.hit = r.id;
        b.innerHTML = '<span class="tile">' + r.icon + '</span><span style="flex:1;min-width:0"><span class="rt"></span><span class="rs"></span></span>' + CHEV;
        b.querySelector('.rt').textContent = r.title; b.querySelector('.rs').textContent = r.sub;
        b.addEventListener('click', () => r.run(b));
        box.append(b);
      }
      hits.append(box);
      hub.scrollTop = 0;
    }
    const reset = () => { if (input.value) { input.value = ''; search(); } };
    input.addEventListener('input', search);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && input.value) { e.preventDefault(); reset(); } else if (e.key === 'Enter' && !e.isComposing) input.blur(); });
    clear.addEventListener('click', () => { reset(); input.focus(); });

    hub.addEventListener('click', (e) => {
      const c = e.target.closest('.sh-cat');
      if (c) { o.open(c.dataset.cat); return; }
      const b = e.target.closest('[data-a], .me-exit');
      if (!b) return;
      if (b.classList.contains('me-exit')) { try { W.host.back(); } catch (x) { W.go('Home.dc.html'); } return; }
      const a = b.dataset.a;
      if (a === 'profile') o.open('profile');
      else if (a === 'wallet') o.open('wallet');
      else if (a === 'n-friends') o.open('friends');
      else if (a === 'n-visits') o.open('profile', 'visits');
      else if (a === 'n-favs') W.go('Favorites.html', b);
      else if (a === 'n-posts') W.go('Moments.dc.html', b);
      else if (a === 'member') W.go('Store.html#member', b);
      else if (a === 'idn') o.idn();
    });

    window.addEventListener('storage', (e) => {
      const key = e.key || '';
      if (!key || /(?:^|:)(?:yw\.idn|yowen_session|warmth\.local\.meav\.at)$/.test(key)) return load();
      if (!/(?:^|:)warmth\.(?:moments|favorites\.v1|owned|badge\.show)$/.test(key)) return;
      refreshCounts(key);
      if (visible && key.endsWith('warmth.moments')) o.onVisitors?.();
      paint();
    });
    window.addEventListener('warmth-badge', paint);
    try { const Y = idnApi(); if (Y && Y.on) W.bindHost(() => Y.on(load)); } catch (e) { /* 略過 */ }
    if (W.onOwnerChange) W.onOwnerChange(() => {
      // 舊 iframe 不能再讀新帳號。新頁面會從自己的儲存空間重新計算。
      retired = true;
      stopRefresh();
      revision = '';
      ++turn;
      mode = photo = '';
      friends = known = label = space = activity = null;
      visitors = savedCount = 0;
      for (const key of ['friends', 'posts', 'visits', 'favs']) num(key, null);
      if (o.onSavedCount) o.onSavedCount(0);
      face(av, {});
      face($('.me-idn-b .me-face'), {});
      for (const sel of ['.me-name b','.me-name i','.me-id small','.me-idn-b b','.me-idn-b small span']) $(sel).replaceChildren();
      $('.me-idn-b small i').hidden = true;
    });
    // Each host notification may arrive in a separate task. Combine a burst
    // and cancel its previous read immediately, including on frame eviction.
    function stopRefresh() {
      clearTimeout(refreshJob);
      refreshJob = 0;
      profileChanged = false;
      cancelRead();
    }
    W.on((ev) => {
      if (retired || !visible || !W.live || ev?.type !== 'refresh') return;
      const scope = ev.scope;
      if (scope && !/^(all$|user$|characters?($|:))/.test(scope)) return;
      cancelRead();
      if (!scope || scope === 'all' || scope === 'user') profileChanged = true;
      if (!refreshJob) refreshJob = setTimeout(() => {
        refreshJob = 0;
        if (retired || !visible) return;
        if (profileChanged) load();
        else readIndex();
        profileChanged = false;
        o.onRoster?.();
      }, 80);
    });
    document.addEventListener('me:balance', () => {
      const c = coins();
      put($('[data-a="wallet"] small'), c == null ? T('me.wallet.s') : c.toLocaleString('en-US'));
    });
    W.listenHost('yw-official-account', load);
    W.listenHost('yw-user-changed', load);

    return {
      input, body, load, paint, reset, activity: () => activity,
      space: (v) => { if (!retired && v && v.space && v.account) { space = v; label = v.account; paint(); } return space; },
      online: (v) => { mode = v || ''; paint(); },
      foot: (v) => put($('.me-foot'), v),
      select: (k) => {
        hub.querySelectorAll('.sh-cat').forEach((c) => {
          const current = String(c.dataset.cat === k);
          if (c.getAttribute('aria-current') !== current) c.setAttribute('aria-current', current);
        });
      }
    };
  }
  window.WarmthMe = { CATS, T, esc, icon, CHEV, line, say, knob, name, json, host, identity, face, feed, official, plan, balance, coins, build };
})();
