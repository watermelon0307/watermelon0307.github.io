/* WARMTH OS 桌面桌寵（外殼層，疊在所有畫面上面）：最多三隻精靈同時在桌面上，各自有自己的動作狀態。
   角色、動畫、資料在 os/pet-rig.js、pet-props.js、pet-anims.js、pet-store.js（和「桌寵小屋」共用）。
   動作跟著 App 真的狀態走：聊天對象在輸入、收到訊息、計時器（爬山，紅點是進度，時間到登頂）、碼錶（運動）、
   網易雲在播（聽歌）、在信箱／手帳／備忘錄／論壇／朋友圈／相簿／設定／各個工作室；沒事時依性格和狀態自己找事做、走來走去。
   陪伴值：每天第一次打開、摸頭、一起聽歌 3 分鐘、計時完成、備忘錄完成待辦、寫手帳（由 adapters.js 呼叫 WarmthPet.earn）。
   點一下＝摸摸頭（旁邊會出現選單鈕）；按住或拖曳＝拎起來移動；兩指捏合＝調整大小；方向鍵可以移動、Enter 打開選單。
   開關：localStorage warmth.fx 的 pet；顯示設定：warmth.pet2.cfg（在桌寵小屋的「桌寵」分頁調整）。 */
export function create({foreground, busy}) {
  const OS = () => window.WarmthOS || null;
  const ST = () => window.PetStore || null, AN = () => window.PetAnims || null, RG = () => window.PetRig || null;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // 設定由儲存通知及 reload 更新，避免每隻、每一幀都解析 localStorage。
  let config, batterySaver = false;
  const C = () => config || (config = ST()?.cfg() || { size: 64, opacity: 1 });
  const lowPower = () => C().low || batterySaver || window.WarmthFluid?.policy.lowQuality;
  const reduced = () => C().reduced || motionQuery?.matches || window.WarmthFluid?.policy.motion === false;
  // 畫布只畫設計座標（512）裡這一塊：角色腳底在 (256, 448)
  const X0 = -40, Y0 = 8, CW = 592, CH = 476;

  // ---------------------------------------------------------------- 動作表（用名稱找動畫編號）
  let byName = null;
  const anim = (n) => { if (!byName) { byName = {}; AN().list.forEach((d) => { byName[d.n] = d.id; }); } return byName[n] || n; };
  const CTX = {
    wait: ['陪你等回覆', '思考', '查資料'], msg: ['收到新訊息', '驚訝', '打招呼'], busy: ['施工中', '打字工作', '戴耳機寫程式'],
    focus: ['專注爬山', '專注計時', '看書'], summit: ['計時完成登頂', '慶祝', '拍手'], sport: ['碼錶運動', '伏地挺身', '跳繩'],
    listen: ['一起聽歌', '聽音樂', '唱歌'], letter: ['一起看信', '讀信', '思考'], diary: ['陪你寫手帳', '寫手帳', '畫畫'],
    notes: ['做筆記', '寫字', '思考'], forum: ['逛論壇', '讀漫畫', '大笑'], moments: ['逛朋友圈', '拍照打卡', '比愛心'],
    album: ['翻相簿', '拍照', '感動'], settings: ['研究設定', '算數學', '查資料'], theme: ['換主題刷油漆', '畫畫', '施工中'],
    studio: ['施工中', '戴耳機寫程式', '打字工作'], night: ['夜深了', '打哈欠', '抱枕頭']
  };
  const PAGE = { Letters: 'letter', Diary: 'diary', Notes: 'notes', Forum: 'forum', Moments: 'moments', Photos: 'album', Settings: 'settings', Studio: 'theme', StudioPro: 'theme', IconStudio: 'studio', Components: 'studio', Keyboard: 'studio', Frames: 'studio' };
  const PAGE_TEXT = { letter: '陪你看信', diary: '陪你寫手帳', notes: '一起整理備忘錄', forum: '一起逛論壇', moments: '偷看朋友圈', album: '一起翻相簿', settings: '研究設定中', theme: '幫你刷油漆換主題', studio: '工作室施工中' };
  const PAGE_GROW = { letter: 'read', notes: 'read', forum: 'read', settings: 'read', diary: 'create', theme: 'create', studio: 'create', album: 'create', moments: 'wander' };
  const FOOD_ANIM = { cake: '吃蛋糕', onigiri: '吃飯糰', strawberry: '吃草莓', cookie: '吃餅乾', fish: '吃魚', icecream: '吃冰淇淋', watermelon: '吃西瓜', donut: '吃甜甜圈', pudding: '吃布丁', tea: '喝熱茶', candy: '吃糖果', mooncake: '吃月餅' };
  const LIKES = { foodie: 'cake', chill: 'tea', scholar: 'cookie', artsy: 'donut', explorer: 'onigiri', tidy: 'strawberry', dreamer: 'pudding', shy: 'icecream', tsun: 'candy', prank: 'watermelon', lively: 'icecream', curious: 'mooncake' };
  const PAT_LINES = ['嘿嘿', '好舒服～', '再摸一下', '喜歡你', '呼嚕嚕', '頭毛亂了啦'];

  // ---------------------------------------------------------------- 訊號
  const typing = new Map(), chars = new Map();
  let stopwatch = false, musicSt = null, lastActive = Date.now(), kbd = false, lastTimer = null, flashAll = null;
  let musicRun = 0, musicTick = 0, ctxSince = 0, ctxKey = '';
  let charRead=null, charSeq=0, labelsDirty=true;
  function loadChars(force=false) {
    if (force) labelsDirty = true;
    if (!foreground() || layer.hidden || !sprites.size || window.YWIdn?.isCurrent?.()===false) return Promise.resolve();
    if (charRead && !force) return charRead;
    const seq=++charSeq;
    charRead=window.fetch('/api/characters?view=labels',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(list=>{
      if (seq!==charSeq || !Array.isArray(list) || window.YWIdn?.isCurrent?.()===false) return;
      labelsDirty = false;
      chars.clear();
      for (const c of list) if (c && c.id) chars.set(c.id,String(c.name||''));
    }).catch(()=>{}).finally(()=>{ if (seq===charSeq) charRead=null; });
    return charRead;
  }
  const nameOf = (id) => chars.get(id) || 'TA';
  function onEvent(ev) {
    if (!ev?.type) return;
    if (!running) { if (ev.type === 'refresh') labelsDirty = true; return; }
    if (ev.type === 'typing' && ev.sender) { if (ev.on) typing.set(ev.sender, Date.now()); else typing.delete(ev.sender); kick(); }
    else if (ev.type === 'message' && ev.message) {
      const m = ev.message;
      if (m.sender && m.sender !== 'user' && m.sender !== 'system' && /^(text|voice|image|sticker)$/.test(String(m.kind))) {
        typing.delete(m.sender);
        if (!chars.has(m.sender)) loadChars();
        flashAll = { key: 'msg', text: nameOf(m.sender) + ' 傳訊息來了', until: Date.now() + 2200, bubble: true }; kick();
      }
    } else if (ev.type === 'refresh' && (ev.scope === 'characters' || ev.scope === 'all')) loadChars(true);
  }
  const timerNow = () => { try { const T = window.WarmthIsland && window.WarmthIsland.timer; return T ? T.get() : null; } catch { return null; } };
  const lateNight = () => { const h = new Date().getHours(); return h >= 0 && h < 6; };

  // 大家共同的情境：{ key, text, q, still }
  function context(now) {
    if (flashAll && now < flashAll.until) return flashAll;
    flashAll = null;
    for (const [id, at] of typing) { if (now - at < 45000) return { key: 'wait', text: nameOf(id) + ' 正在輸入，我陪你等' }; typing.delete(id); }
    for (const [, label] of busy) return { key: 'busy', text: label || '忙碌中' };
    const tm = timerNow();
    if (tm && tm.total > 0) {
      lastTimer = { at: now, left: tm.left };
      const q = clamp(1 - tm.left / tm.total, 0, 1);
      return { key: 'focus', q, still: !!tm.paused, text: tm.paused ? '計時暫停，在山腰休息' : '陪你專注，爬到山頂就到點' };
    }
    if (lastTimer && now - lastTimer.at < 3000 && lastTimer.left < 2500) {
      lastTimer = null;
      const got = earnAll('focus', '計時完成'); ST().care('focus', null, { desk: true });
      flashAll = { key: 'summit', text: '到山頂了！時間到' + (got ? '　陪伴值 +' + got : ''), until: now + 6500, bubble: true };
      return flashAll;
    }
    lastTimer = null;
    if (stopwatch) return { key: 'sport', text: '碼錶在跑，一起練' };
    if (musicSt && musicSt.playing && musicSt.song) { const n = musicSt.song.name || musicSt.song.title || ''; return { key: 'listen', text: n ? '一起聽《' + n + '》' : '一起聽歌' }; }
    const page = (OS() && OS().current) || '';
    if (PAGE[page]) return { key: PAGE[page], text: PAGE_TEXT[PAGE[page]] };
    return null;
  }

  // ---------------------------------------------------------------- 精靈
  const sprites = new Map();   // id → 桌面上的一隻
  let layer = null, menu = null, scrim = null, tickT = 0, menuFor = '';
  function css() {
    if (document.getElementById('wosPetCss')) return;
    const st = document.createElement('style');
    st.id = 'wosPetCss';
    st.textContent = `
#wos-pets{position:fixed;inset:0;z-index:10020;pointer-events:none}
#wos-pets[hidden],#wos-pets [hidden]{display:none!important}
.wpt{position:absolute;left:0;top:0;pointer-events:none;will-change:transform;transition:opacity .25s ease}
.wpt canvas{position:absolute;left:0;top:0;display:block}
.wpt .wpt-hit{position:absolute;pointer-events:auto;border:0;padding:0;margin:0;background:transparent;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent;border-radius:40% 40% 30% 30%}
.wpt .wpt-hit:active{cursor:grabbing}
.wpt .wpt-hit:focus-visible{outline:2px solid var(--pa,#FF8FB8);outline-offset:3px}
.wpt-plate{position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;white-space:nowrap;padding:2px 9px 3px;border-radius:999px;font:700 11px/1.35 "Huninn",-apple-system,"PingFang TC","Noto Sans TC",sans-serif;letter-spacing:.02em;pointer-events:none}
.wpt-plate i{font-style:normal;font-weight:600;opacity:.72;font-size:10px}
.wpt-plate.soft{color:#4A3550;background:rgba(255,250,246,.92);box-shadow:0 1px 0 rgba(120,80,110,.18),0 3px 10px rgba(60,30,70,.12)}
.wpt-plate.night{color:#EDE6FF;background:rgba(26,20,44,.78);box-shadow:inset 0 0 0 1px rgba(200,180,255,.25)}
.wpt-plate.glass{color:#2D2540;background:rgba(255,255,255,.42);-webkit-backdrop-filter:blur(10px) saturate(1.4);backdrop-filter:blur(10px) saturate(1.4);box-shadow:inset 0 0 0 1px rgba(255,255,255,.6)}
.wpt-plate.tint{color:#fff;background:var(--pa,#FF8FB8);box-shadow:0 2px 8px rgba(0,0,0,.18)}
.wpt-bars{position:absolute;left:50%;transform:translateX(-50%);display:grid;grid-template-columns:repeat(4,16px);gap:3px;pointer-events:none}
.wpt-bars b{height:4px;border-radius:2px;background:rgba(40,30,60,.18);overflow:hidden;position:relative}
.wpt-bars b::after{content:"";position:absolute;inset:0;width:var(--v);background:var(--c)}
.wpt-bub{position:absolute;left:50%;transform:translate(-50%,4px);width:max-content;max-width:200px;padding:6px 11px 7px;border-radius:14px;font:600 12.5px/1.4 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#3B2B48;background:#FFFCF8;box-shadow:0 4px 14px rgba(50,25,60,.18),inset 0 0 0 1px rgba(150,110,160,.18);opacity:0;transition:opacity .18s ease,transform .18s ease;pointer-events:none;text-align:center}
.wpt-bub.on{opacity:1;transform:translate(-50%,0)}
.wpt-bub::after{content:"";position:absolute;left:calc(50% + var(--ax,0px));top:100%;width:10px;height:10px;margin:-6px 0 0 -5px;background:#FFFCF8;transform:rotate(45deg);box-shadow:2px 2px 2px rgba(150,110,160,.12)}
.wpt-more{position:absolute;width:30px;height:30px;border-radius:50%;border:0;padding:0;pointer-events:auto;background:rgba(255,252,248,.95);color:#4A3550;box-shadow:0 2px 10px rgba(50,25,60,.2);display:grid;place-items:center;cursor:pointer;animation:wptPop .22s cubic-bezier(.2,1.4,.5,1)}
.wpt-more svg{width:16px;height:16px;fill:currentColor}
.wpt-more:focus-visible{outline:2px solid var(--pa,#FF8FB8);outline-offset:2px}
.wpt-plus{position:absolute;left:50%;font:800 13px/1 "Huninn",-apple-system,"PingFang TC",sans-serif;color:var(--pa,#FF6F9F);text-shadow:0 1px 0 #fff,0 0 6px #fff;pointer-events:none;animation:wptUp 1.4s ease-out forwards;white-space:nowrap}
@keyframes wptUp{from{opacity:0;transform:translate(-50%,6px)}15%{opacity:1}to{opacity:0;transform:translate(-50%,-34px)}}
@keyframes wptPop{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:none}}
#wos-pet-menu{position:fixed;z-index:10030;width:min(300px,calc(100vw - 24px));padding:14px 14px 12px;box-sizing:border-box;color:#33263F;background:#FFFBF7;border-radius:22px;box-shadow:0 18px 44px rgba(40,20,60,.32),inset 0 0 0 1px rgba(150,110,160,.16);font:500 13px/1.45 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;transform-origin:var(--ox,50%) var(--oy,100%);animation:wptMenu .22s cubic-bezier(.2,1.3,.5,1)}
#wos-pet-menu[hidden]{display:none}
@keyframes wptMenu{from{opacity:0;transform:scale(.88)}to{opacity:1;transform:none}}
#wos-pet-menu .wm-h{display:flex;align-items:baseline;gap:8px}
#wos-pet-menu .wm-h b{font:800 17px/1.2 "Huninn",-apple-system,"PingFang TC",sans-serif}
#wos-pet-menu .wm-h span{font-size:12px;color:#7B6684}
#wos-pet-menu .wm-lv{margin-left:auto;font:800 12px/1 "Huninn",sans-serif;color:var(--pa,#FF6F9F)}
#wos-pet-menu .wm-why{margin:4px 0 10px;font-size:12.5px;color:#5E4C68}
#wos-pet-menu .wm-st{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
#wos-pet-menu .wm-st div{font-size:10.5px;color:#7B6684}
#wos-pet-menu .wm-st i{display:block;height:6px;margin-top:3px;border-radius:3px;background:#EFE6F0;overflow:hidden}
#wos-pet-menu .wm-st i::after{content:"";display:block;height:100%;width:var(--v);background:var(--c);border-radius:3px}
#wos-pet-menu .wm-acts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
#wos-pet-menu button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#wos-pet-menu .wm-acts button{min-height:44px;border:0;border-radius:14px;background:#F6EEF4;font-size:12.5px;font-weight:700;transition:transform .12s ease}
#wos-pet-menu .wm-acts button:active{transform:scale(.96)}
#wos-pet-menu .wm-acts button.pri{background:var(--pa,#FF8FB8);color:#fff}
#wos-pet-menu button:focus-visible{outline:2px solid var(--pa,#FF8FB8);outline-offset:2px}
#wos-pet-scrim{position:fixed;inset:0;z-index:10029}
#wos-pet-scrim[hidden]{display:none}
@media (prefers-reduced-motion:reduce){#wos-pet-menu,.wpt-more{animation:none}.wpt-bub{transition:none}.wpt-plus{animation-duration:.01s}}`;
    document.head.appendChild(st);
  }
  function build() {
    css();
    layer = document.createElement('div'); layer.id = 'wos-pets'; layer.hidden = true; document.body.appendChild(layer);
    scrim = document.createElement('div'); scrim.id = 'wos-pet-scrim'; scrim.hidden = true; document.body.appendChild(scrim);
    scrim.addEventListener('pointerdown', (e) => { e.preventDefault(); closeMenu(); });
    menu = document.createElement('section'); menu.id = 'wos-pet-menu'; menu.hidden = true; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', '桌寵選單');
    document.body.appendChild(menu);
    menu.addEventListener('click', onMenu);
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const s = sprites.get(menuFor); closeMenu(); if (s) s.hit.focus(); } });
    window.addEventListener('resize', () => {
      if (!foreground() || resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        sprites.forEach((s) => { size(s); place(s); });
        kick();
      });
    });
  }

  // 一隻精靈的 DOM
  function make(p, i) {
    const el = document.createElement('div'); el.className = 'wpt';
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="wpt-bars" aria-hidden="true" hidden></div><div class="wpt-plate" aria-hidden="true"></div>' +
      '<button type="button" class="wpt-hit" aria-haspopup="dialog"></button><div class="wpt-bub" role="status" aria-live="polite"></div>';
    layer.appendChild(el);
    const s = { id: p.id, p, el, cv: el.querySelector('canvas'), hit: el.querySelector('.wpt-hit'), plate: el.querySelector('.wpt-plate'), bars: el.querySelector('.wpt-bars'), bub: el.querySelector('.wpt-bub'),
      cx: 0, by: 0, face: 1, slot: i, anim: anim('自然呼吸'), t0: performance.now(), until: 0, kind: 'auto', walk: null, drag: null, bubT: 0, more: null, flash: null, sleepFrom: 0, sleptOk: false, last: '', ctxText: '' };
    s.ctx = s.cv.getContext('2d');
    wire(s);
    return s;
  }
  function dims(s) { const R = RG().resolve(ST().spec(s.p)); return { W: 292 * R.scale, H: 250 * R.scale, float: !!R.parts.float, P: R.P }; }
  let sizeOverride = 0;
  function size(s) {
    s.still = '';
    const c = C(), k = clamp(sizeOverride || Number(c.size) || 64, 32, 512) / 250, dpr = clamp(window.devicePixelRatio || 1, 1, 3), cw = CW * k, ch = CH * k;
    const de = Math.min(dpr, 2048 / Math.max(cw, ch));
    s.k = k; s.de = de; s.cw = cw; s.ch = ch;
    const bw = Math.round(cw * de), bh = Math.round(ch * de);
    if (s.cv.width !== bw || s.cv.height !== bh) { s.cv.width = bw; s.cv.height = bh; }
    s.cv.style.width = cw + 'px'; s.cv.style.height = ch + 'px';
    s.el.style.width = cw + 'px'; s.el.style.height = ch + 'px';
    const d = dims(s); s.d = d;
    const lift = d.float ? 34 : 0, x0 = 256 - d.W * 0.5, y0 = 448 - d.H * 1.02 - lift;
    s.hit.style.left = (x0 - X0) * k + 'px'; s.hit.style.top = (y0 - Y0) * k + 'px';
    s.hit.style.width = d.W * k + 'px'; s.hit.style.height = (d.H * 1.02 + lift + 6) * k + 'px';
    s.headY = (448 - d.H * 1.18 - lift - Y0) * k;   // 頭頂（泡泡在這上面）
    s.footY = (452 - Y0) * k;
    s.bub.style.bottom = (s.ch - s.headY + 4) + 'px';
    s.plate.style.top = (s.footY + 3) + 'px'; s.bars.style.top = (s.footY + 3 + (c.plate ? 20 : 0)) + 'px';
    s.el.style.setProperty('--pa', d.P.accent);
    s.el.style.opacity = clamp(Number(c.opacity) || 1, 0.2, 1);
    s.hit.setAttribute('aria-label', s.p.name + '：點一下摸摸頭，Enter 打開選單，按住可以拖曳，兩指捏合調整大小，方向鍵可以移動');
  }
  function home(s) {
    const c = C(), p = (c.pos || {})[s.id], vw = window.innerWidth, vh = window.innerHeight;
    if (p && isFinite(p.fx) && isFinite(p.fy)) return [p.fx * vw, p.fy * vh];
    const bw = (s.d ? s.d.W : 260) * s.k * 1.1, y = vh - 212;
    return s.slot === 1 ? [14 + bw / 2, y] : s.slot === 2 ? [vw / 2, y - 46] : [vw - 14 - bw / 2, y];
  }
  function bounds(s) { const half = (s.d ? s.d.W : 260) * s.k * 0.5, vw = window.innerWidth, vh = window.innerHeight; return [half + 4, vw - half - 4, Math.max(60, (s.d ? s.d.H : 240) * s.k * 1.1 + 44), vh - 10]; }
  function place(s) {
    const b = bounds(s);
    s.cx = clamp(s.cx, b[0], Math.max(b[0], b[1])); s.by = clamp(s.by, b[2], Math.max(b[2], b[3]));
    s.el.style.transform = `translate3d(${Math.round(s.cx - (256 - X0) * s.k)}px, ${Math.round(s.by - (448 - Y0) * s.k)}px, 0)`;
    if (s.more) posMore(s);
  }
  function savePos(s) { const c = C(), pos = Object.assign({}, c.pos || {}); pos[s.id] = { fx: +(s.cx / window.innerWidth).toFixed(4), fy: +(s.by / window.innerHeight).toFixed(4) }; ST().setCfg({ pos }); }
  function plate(s) {
    const c = C(), p = s.p, show = c.plate !== false;
    s.plate.hidden = !show;
    if (show) { s.plate.className = 'wpt-plate ' + (p.plate || 'soft'); s.plate.innerHTML = esc(p.nick || p.name) + '<i>Lv.' + ST().lv(p) + '</i>'; }
    s.bars.hidden = !c.stats;
    if (c.stats) { const st = p.st, col = ['#FF9E6B', '#FF7FB0', '#7FC8FF', '#7FD9A8']; s.bars.innerHTML = ['full', 'mood', 'energy', 'clean'].map((k, i) => `<b style="--v:${Math.round(st[k])}%;--c:${col[i]}"></b>`).join(''); }
  }

  // 說話
  function say(s, text, ms) {
    clearTimeout(s.bubT);
    if (!text) { s.bub.classList.remove('on'); return; }
    s.bub.textContent = text; s.bub.style.marginLeft = '0px'; s.bub.style.setProperty('--ax', '0px'); s.bub.classList.add('on');
    const r = s.bub.getBoundingClientRect(), vw = window.innerWidth; let dx = 0;
    if (r.right > vw - 6) dx = vw - 6 - r.right; if (r.left + dx < 6) dx = 6 - r.left;
    if (dx) { s.bub.style.marginLeft = dx + 'px'; s.bub.style.setProperty('--ax', (-dx) + 'px'); }
    s.bubT = setTimeout(() => s.bub.classList.remove('on'), ms || 3200);
  }
  function plus(s, text) {
    const e = document.createElement('div'); e.className = 'wpt-plus'; e.textContent = text;
    e.style.top = (s.headY + 4) + 'px'; e.style.left = 'calc(50% + ' + Math.round((s.d ? s.d.W : 260) * s.k * 0.34) + 'px)'; s.el.appendChild(e); setTimeout(() => e.remove(), 1500);
  }
  function flash(s, name, ms, text, opt) { s.flash = Object.assign({ anim: anim(name), until: Date.now() + ms, t0: performance.now() }, opt || {}); if (text && (C().bubbles || (opt && opt.force))) say(s, text, Math.min(ms + 600, 4200)); kick(); }
  function earnAll(src, note) {
    const r = ST().earn(src, null, note); let max = 0;
    r.forEach((x) => { const s = sprites.get(x.id); if (x.got > max) max = x.got; if (s && x.got) { plus(s, '+' + x.got + ' 陪伴值'); if (x.ready && !s.p.readyTold) tellReady(s); } });
    return max;
  }
  function tellReady(s) { ST().update(s.id, { readyTold: 1 }); setTimeout(() => flash(s, '星星眼', 3200, '陪伴值夠了，可以進化！到桌寵小屋看看', { force: true }), 1800); }

  // ---------------------------------------------------------------- 每一格：決定動作、移動、畫
  function choose(s, now, cx) {
    const p = s.p, c = C();
    if (s.drag && s.drag.on) return { a: anim('緊張'), text: '' };
    if (s.flash && now < s.flash.until) return { a: s.flash.anim, q: s.flash.q, hk: s.flash.hk };
    s.flash = null;
    if (cx) {
      const list = CTX[cx.key] || [], i = [...sprites.keys()].indexOf(s.id);
      return { a: anim(list[i % Math.max(1, list.length)] || '自然呼吸'), q: cx.q, still: cx.still, text: cx.text, ctx: cx.key };
    }
    // 睡覺：一段時間沒碰（半夜更快睡著）
    const idle = Date.now() - lastActive;
    if (idle > 3 * 60000 || (lateNight() && idle > 45000) || p.st.energy < 12) {
      if (!s.sleepFrom) s.sleepFrom = Date.now();
      if (!s.sleptOk && Date.now() - s.sleepFrom > 10 * 60000) { s.sleptOk = true; ST().care('sleep', s.id); }
      return { a: anim(lateNight() ? '睡覺' : '打呼'), text: lateNight() ? '好晚了，睡一下…' : '好睏…點我叫醒', sleep: true };
    }
    if (s.sleepFrom) { s.sleepFrom = 0; s.sleptOk = false; flash(s, '起床', 2200, '醒來了！'); return { a: anim('起床') }; }
    // 走路
    if (s.walk) return { a: anim('走路'), walk: true };
    if (now >= s.until) {
      s.until = now + 5000 + Math.random() * 6000;
      if (c.move === 'free' && !reduced() && Math.random() < 0.32 && startWalk(s)) return { a: anim('走路'), walk: true };
      s.auto = pickAuto(s);
    }
    return { a: s.auto || anim('自然呼吸') };
  }
  function pickAuto(s) {
    const p = s.p, st = p.st, r = Math.random();
    if (reduced()) return anim(['自然呼吸', '自然眨眼', '輕輕搖晃', '歪頭'][Math.floor(r * 4)]);
    if (st.full < 35 && r < 0.35) return anim('餓肚子');
    if (st.energy < 30 && r < 0.35) return anim(r < 0.17 ? '打哈欠' : '揉眼睛');
    if (st.clean < 30 && r < 0.3) return anim('抖動身體');
    if (st.mood > 85 && r < 0.2) return anim(r < 0.1 ? '開心' : '蹦蹦跳');
    return AN().pick(p.sp, p.pers, s.auto);
  }
  function startWalk(s) {
    const b = bounds(s), dist = 60 + Math.random() * 120;
    for (let i = 0; i < 6; i++) {
      const dir = Math.random() < 0.5 ? -1 : 1, to = clamp(s.cx + dir * dist, b[0], b[1]);
      const ty = clamp(s.by + (Math.random() - 0.5) * 60, Math.max(b[2], window.innerHeight * 0.45), b[3]);
      if (Math.abs(to - s.cx) < 30) continue;
      if (crowded(s, to, ty)) continue;
      if (C().avoidBtn && blocked(s, to, ty)) continue;
      const v = 62 * clamp(Number(C().speed) || 1, 0.4, 2.5);
      s.walk = { fx: s.cx, fy: s.by, tx: to, ty, t0: Date.now(), dur: Math.hypot(to - s.cx, ty - s.by) / v * 1000 };
      s.face = to > s.cx ? 1 : -1;
      return true;
    }
    return false;
  }
  // 不要走到別隻身上
  function crowded(s, x, y) {
    const mine = (s.d ? s.d.W : 260) * s.k;
    for (const o of sprites.values()) {
      if (o === s) continue;
      const ow = (o.d ? o.d.W : 260) * o.k, gap = (mine + ow) * 0.5;
      const ox = o.walk ? o.walk.tx : o.cx, oy = o.walk ? o.walk.ty : o.by;
      if (Math.abs(x - ox) < gap && Math.abs(y - oy) < Math.max(50, ow * 0.6)) return true;
    }
    return false;
  }
  function stepWalk(s) {
    const w = s.walk; if (!w) return;
    const k = clamp((Date.now() - w.t0) / w.dur, 0, 1);
    s.cx = w.fx + (w.tx - w.fx) * k; s.by = w.fy + (w.ty - w.fy) * k; place(s);
    if (k >= 1) { s.walk = null; s.until = 0; savePos(s); }
  }
  // 身體底下是不是有按鈕、連結、輸入框（含 App 頁面裡面的）
  const CLICKY = 'button,a[href],input,select,textarea,label,[role="button"],[role="tab"],[role="switch"],[role="link"],[role="checkbox"],[onclick],[tabindex]:not([tabindex="-1"]),.app,.tap,[data-a],[data-go]';
  // 有些畫面把介面放在 shadow root 裡（例如新霓市入境）：一路往裡找到真正被點到的元素
  function deepAt(doc, x, y) {
    let el = doc.elementFromPoint(x, y), guard = 0;
    while (el && el.shadowRoot && guard++ < 4) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el;
  }
  function blocked(s, cx, by) {
    const d = s.d || { W: 260, H: 230 }, k = s.k, pts = [];
    // 身體、腳底和名牌都算：名牌蓋住勾選框一樣點不到
    for (let i = 0; i < 3; i++) { const x = cx + (i - 1) * d.W * k * 0.4; [0.78, 0.45, 0.12].forEach((f) => pts.push([x, by - d.H * k * f])); pts.push([x, by + 12]); }
    layer.style.visibility = 'hidden';
    let hit = false;
    try {
      for (const [x, y] of pts) {
        let el = deepAt(document, x, y);
        if (el && el.tagName === 'IFRAME') { try { const r = el.getBoundingClientRect(), dd = el.contentDocument; el = dd && deepAt(dd, x - r.left, y - r.top); } catch { el = null; } }
        if (el && el.closest && el.closest(CLICKY)) { hit = true; break; }
      }
    } finally { layer.style.visibility = ''; }
    return hit;
  }
  function nudge(s) {
    if (!C().avoidBtn || !blocked(s, s.cx, s.by)) return;
    const b = bounds(s), tries = [[0, -60], [-70, 0], [70, 0], [0, -120], [-140, 0], [140, 0], [-70, -80], [70, -80]];
    for (const [dx, dy] of tries) { const x = clamp(s.cx + dx, b[0], b[1]), y = clamp(s.by + dy, b[2], b[3]); if (!blocked(s, x, y)) { s.cx = x; s.by = y; place(s); return; } }
  }

  function draw(s, ch, now) {
    const c = C(), still = ch.still || reduced(), t = still ? 0.6 : (performance.now() - (s.flash ? s.flash.t0 : 0)) / 1000;
    // 自訂圖層可能尚在解碼，保留重畫機會。靜態姿勢只在動作、方向、進度改變時重畫。
    const key = still && !s.p.look ? [ch.a, ch.q, s.face, !!ch.walk, !!lowPower()].join('|') : '';
    if (key && key === s.still) return;
    s.still = key;
    const g = s.ctx, sc = s.k * s.de;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s.cv.width, s.cv.height);
    g.setTransform(sc, 0, 0, sc, -X0 * sc, -Y0 * sc);
    const lp = lowPower();
    AN().draw(g, ST().spec(s.p), ch.a, t, { q: ch.q, wear: s.p.wear || '', face: ch.walk ? 0 : s.face, faceAbs: ch.walk ? s.face : 0, inPlace: true, noShadow: c.shadow === false, glow: c.glow !== false && !lp, fxk: lp || reduced() ? 0 : clamp(Number(c.fx) || 0, 0, 1.6), noScene: lp });
  }

  let lastStats = 0, lastDay = '', lastPage = '', relocT = 0, lastBlk = 0;
  let animationFrame = 0, resizeFrame = 0, returnTimer = 0, nextDraw = 0;
  let running = false;
  function allowedHere() {
    const page = OS()?.current;
    if (page === 'Pet' || page === 'PetMaker') return false;
    return !C().homeOnly || !page || page === 'Home' || page === 'Abyss';
  }
  // 換畫面之後站在按鈕上：找最近的空位走過去（找不到就留在原地，可以拖走或在設定改成只在主畫面出現）
  function relocate(s) {
    const b = bounds(s), cand = [];
    for (let x = b[0]; x <= b[1]; x += 36) for (let y = b[2]; y <= b[3]; y += 44) cand.push([x, y, Math.hypot(x - s.cx, y - s.by)]);
    cand.sort((a, c) => a[2] - c[2]);
    for (let i = 0; i < Math.min(cand.length, 160); i++) {
      const [x, y] = cand[i];
      if (crowded(s, x, y) || blocked(s, x, y)) continue;
      if (reduced()) { s.cx = x; s.by = y; place(s); savePos(s); return true; }
      const v = 90 * clamp(Number(C().speed) || 1, 0.4, 2.5);
      s.walk = { fx: s.cx, fy: s.by, tx: x, ty: y, t0: Date.now(), dur: Math.max(300, Math.hypot(x - s.cx, y - s.by) / v * 1000) }; s.face = x > s.cx ? 1 : -1;
      return true;
    }
    return false;
  }
  function tick() {
    animationFrame = 0;
    if (!foreground() || layer.hidden) return;
    const now = Date.now();
    // 狀態依 seen 補算。隱藏時不寫入存檔，也不累積背景播放、停留時間。
    if (now - lastStats > 60000) { lastStats = now; ST().mutate((d) => d.pets.forEach((p) => ST().tickStats(p)), 'tick'); if (ST().today() !== lastDay) { lastDay = ST().today(); login(); } }
    const cx = context(now);
    trackGrowth(cx, now);
    const page = (OS() && OS().current) || '';
    // 畫面自己換頁、開場動畫結束後才出現的按鈕：每幾秒看一次，站在按鈕上就走開
    if (now - lastBlk > 3200 && C().avoidBtn) { lastBlk = now; sprites.forEach((s) => { if (!s.drag && !s.walk && !s.more && blocked(s, s.cx, s.by)) relocate(s); }); }
    if (page !== lastPage) { const first = !lastPage; lastPage = page; clearTimeout(relocT); if (!first) relocT = setTimeout(() => sprites.forEach((s) => { if (C().avoidBtn && !s.drag && blocked(s, s.cx, s.by)) relocate(s); }), 1100); }
    let first = true;
    for (const s of sprites.values()) {
      stepWalk(s);
      const ch = choose(s, now, cx), key = ch.a + '|' + (ch.ctx || '');
      if (key !== s.last) {
        const prev = s.last; s.last = key;
        // 大家共同的情境只由第一隻說，泡泡才不會疊在一起
        if (ch.text && !s.flash && (!ch.ctx || first) && (C().bubbles || ch.ctx === 'summit' || ch.ctx === 'msg') && (prev.split('|')[1] !== (ch.ctx || ''))) say(s, ch.text);
      }
      first = false;
      draw(s, ch, now);
    }
    // 一條可取消的繪製鏈。狀態更新可能在 tick 內同步觸發 kick。
    if (animationFrame || layer.hidden) return;
    const fps = reduced() ? 4 : lowPower() ? 8 : 24;
    const frameTime = 1000 / fps;
    // 以目標時間對齊下一次重繪，避免每一格又多等一次螢幕更新。
    const clock = performance.now();
    nextDraw = nextDraw && Math.abs(nextDraw - clock) < frameTime / 2 ? nextDraw + frameTime : clock + frameTime;
    tickT = setTimeout(kick, Math.max(0, nextDraw - clock - 8));
  }
  function kick() {
    clearTimeout(tickT);
    if (animationFrame || layer.hidden || !foreground()) return;
    animationFrame = requestAnimationFrame(tick);
  }
  function pause() {
    clearTimeout(tickT); clearTimeout(relocT);
    cancelAnimationFrame(animationFrame); cancelAnimationFrame(resizeFrame);
    nextDraw = animationFrame = resizeFrame = musicTick = 0;
    ctxKey = '';
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    closeMenu();
    pinchOff?.();
    sprites.forEach(rest);
  }
  function rest(s) {
    cancelHit(s); hideMore(s); say(s, '');
    clearTimeout(s.nudgeT);
  }

  // 跟著 App 的時間：一起聽歌 3 分鐘、在某個情境待 5 分鐘（成長方向）
  function trackGrowth(cx, now) {
    const listening = !!(musicSt && musicSt.playing);
    if (listening) { musicRun += musicTick ? now - musicTick : 0; musicTick = now; if (musicRun >= 180000) { musicRun = 0; earnAll('music', '一起聽歌'); ST().care('music', null, { desk: true }); } }
    else { musicTick = 0; musicRun = Math.min(musicRun, 120000); }
    const key = cx ? cx.key : '';
    if (key !== ctxKey) { ctxKey = key; ctxSince = now; }
    else if (key && PAGE_GROW[key] && now - ctxSince > 5 * 60000) { ctxSince = now; ST().care(PAGE_GROW[key], null, { desk: true, passive: true }); }
  }
  function login() {
    const r = ST().dailyLogin(); if (!r.length) return;
    const hr = new Date().getHours();
    r.forEach((x) => {
      const s = sprites.get(x.id); if (!s || !x.got) return;
      if (x.special) flash(s, '慶祝', 4200, (x.special === 'bday' ? '今天是我的生日！' : '今天是我們的領養紀念日！') + ' +' + x.got, { force: true });
      else flash(s, hr < 11 ? '早安' : '打卡簽到', 3200, (hr < 11 ? '早安！' : '今天也來了！') + ' 每日陪伴 +' + x.got);
      plus(s, '+' + x.got + ' 陪伴值');
    });
  }
  function settle() {
    const r = ST().settle(); if (!r.length) return;
    sync();
    r.forEach((x) => { const s = sprites.get(x.id); if (s) flash(s, '發現寶物', 4200, '探險回來了，帶回「' + x.item[1] + '」' + (x.isNew ? '（新收藏！）' : ''), { force: true }); if (s && x.got) plus(s, '+' + x.got + ' 陪伴值'); });
  }

  // ---------------------------------------------------------------- 點、拖、捏、鍵盤
  function wire(s) {
    const hit = s.hit;
    hit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || pinchOff || pinch || s.drag) return;
      e.preventDefault(); awake();
      try { hit.setPointerCapture(e.pointerId); } catch { /* 略過 */ }
      s.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at: performance.now(), on: false, ox: s.cx - e.clientX, oy: s.by - e.clientY };
      s.drag.t = setTimeout(() => { if (s.drag && !s.drag.on && !pinch) startDrag(s); }, 400);
      pinchWatch(s, e);
    });
    hit.addEventListener('pointermove', (e) => {
      if (!s.drag || e.pointerId !== s.drag.id || pinch) return;
      if (!s.drag.on && Math.hypot(e.clientX - s.drag.x0, e.clientY - s.drag.y0) > 8) startDrag(s);
      if (s.drag.on) { s.cx = e.clientX + s.drag.ox; s.by = e.clientY + s.drag.oy; s.walk = null; place(s); }
    });
    const end = (e) => {
      if (!s.drag || e.pointerId !== s.drag.id) return;
      clearTimeout(s.drag.t);
      const was = s.drag.on, quick = performance.now() - s.drag.at < 400, pin = !!pinch || s.drag.pinched;
      s.drag = null;
      if (e.type === 'lostpointercapture' && !pin) pinchOff?.();
      if (pin || e.type === 'pointercancel' || e.type === 'lostpointercapture') return;
      if (was) { nudge(s); savePos(s); flash(s, '開心', 1300, '放這裡就好'); return; }
      if (e.type === 'pointerup' && quick) pat(s);
    };
    hit.addEventListener('pointerup', end);
    hit.addEventListener('pointercancel', end);
    hit.addEventListener('lostpointercapture', end);
    hit.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 40 : 12;
      if (e.key === 'Enter') { e.preventDefault(); openMenu(s); }
      else if (e.key === ' ') { e.preventDefault(); pat(s); }
      else if (/^Arrow/.test(e.key)) {
        e.preventDefault(); s.walk = null;
        if (e.key === 'ArrowLeft') { s.cx -= step; s.face = -1; } else if (e.key === 'ArrowRight') { s.cx += step; s.face = 1; } else if (e.key === 'ArrowUp') s.by -= step; else s.by += step;
        place(s); savePos(s); kick();
      }
    });
  }
  function startDrag(s) {
    if (!s.drag) return;
    s.drag.on = true; s.walk = null; closeMenu(); say(s, ''); hideMore(s);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* 不支援 */ }
    kick();
  }
  // 兩指捏合改大小：按著精靈的時候整個圖層暫時接手觸控，第二根手指才收得到
  let pinch = null, pinchOff = null;
  function pinchWatch(s, e0) {
    const pts = new Map([[e0.pointerId, [e0.clientX, e0.clientY]]]), dist = (a) => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
    layer.style.pointerEvents = 'auto';
    const down = (e) => {
      if (pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && !pinch) { pinch = { s, d0: dist([...pts.values()]) || 1, z0: Number(C().size) || 64, z: 0 }; if (s.drag) { clearTimeout(s.drag.t); s.drag.on = false; s.drag.pinched = true; } say(s, ''); }
    };
    const move = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pinch.s === s && pts.size >= 2) { const z = clamp(Math.round(pinch.z0 * dist([...pts.values()]) / pinch.d0), 32, 512); if (z !== pinch.z) { pinch.z = z; sizeOverride = z; sprites.forEach((x) => { size(x); place(x); }); } }
    };
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pinch && pinch.s === s && pts.size < 2) { const z = pinch.z; pinch = null; sizeOverride = 0; if (e.type === 'pointercancel') sync(); else if (z) { ST().setCfg({ size: z }); say(s, '大小 ' + z + ' px', 1400); } }
      if (!pts.size) off();
    };
    const off = () => { pinchOff = null; clearTimeout(safe); layer.style.pointerEvents = ''; ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n, i) => window.removeEventListener(n, [down, move, up, up][i], true)); };
    pinchOff = () => { pinch = null; sizeOverride = 0; off(); };
    pinchOff.owner = s;
    const safe = setTimeout(() => { cancelHit(s); sync(); }, 15000);
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n, i) => window.addEventListener(n, [down, move, up, up][i], true));
  }
  function awake() { lastActive = Date.now(); }

  function pat(s) {
    const r = ST().earn('pat', s.id); ST().care('pat', s.id);
    const got = r[0] ? r[0].got : 0;
    s.p = ST().pet(s.id) || s.p; plate(s);
    flash(s, s.p.pers === 'tsun' ? '鼓臉' : '摸頭回應', 1700, got ? PAT_LINES[Math.floor(Math.random() * PAT_LINES.length)] : '今天摸好多次了，最喜歡你');
    if (got) plus(s, '+' + got + ' 陪伴值');
    if (r[0] && r[0].ready && !s.p.readyTold) tellReady(s);
    showMore(s);
  }
  // 摸頭之後旁邊出現一顆選單鈕
  function showMore(s) {
    hideMore(s);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wpt-more'; b.setAttribute('aria-label', s.p.name + ' 的選單');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
    b.addEventListener('click', () => { hideMore(s); openMenu(s); });
    s.el.appendChild(b); s.more = b; posMore(s);
    s.moreT = setTimeout(() => hideMore(s), 3800);
  }
  function posMore(s) {
    if (!s.more) return;
    const d = s.d || { W: 260 }, cx0 = (256 - X0) * s.k, off = d.W * s.k * 0.55, right = s.cx + off + 30 < window.innerWidth - 4;
    s.more.style.left = (right ? cx0 + off : cx0 - off - 30) + 'px'; s.more.style.top = (s.headY + 6) + 'px';
  }
  function hideMore(s) { clearTimeout(s.moreT); if (s.more) { s.more.remove(); s.more = null; } }

  // ---------------------------------------------------------------- 選單
  function openMenu(s) {
    if (!menu) return;
    const p = ST().pet(s.id) || s.p, R = RG(), f = R.FORM_BY[p.form], st = p.st, S = ST();
    menuFor = s.id;
    menu.style.setProperty('--pa', s.d.P.accent);
    const why = s.flash ? '' : (s.last.split('|')[1] ? (context(Date.now()) || {}).text || '' : '');
    const bar = (k, n, c) => `<div>${n}<i style="--v:${Math.round(st[k])}%;--c:${c}"></i></div>`;
    menu.innerHTML = `<div class="wm-h"><b>${esc(p.nick || p.name)}</b><span>${esc(f ? f.n : '')}・${esc(S.STAGES[S.stageOf(p)].n)}</span><span class="wm-lv">Lv.${S.lv(p)}</span></div>` +
      `<p class="wm-why">${esc(why || (S.canEvolve(p) ? '陪伴值夠了，可以進化囉' : '陪伴值 ' + p.comp + (S.nextAt(p) != null ? '，下一階段 ' + S.nextAt(p) : '')))}</p>` +
      `<div class="wm-st">${bar('full', '飽食', '#FF9E6B')}${bar('mood', '心情', '#FF7FB0')}${bar('energy', '活力', '#7FC8FF')}${bar('clean', '清潔', '#7FD9A8')}</div>` +
      `<div class="wm-acts"><button type="button" data-p="pat">摸摸頭</button><button type="button" data-p="feed">餵點心</button><button type="button" data-p="bath">洗香香</button>` +
      `<button type="button" data-p="hide">先收起來</button><button type="button" data-p="club" class="pri" style="grid-column:span 2">打開桌寵小屋</button></div>`;
    menu.hidden = false; scrim.hidden = false;
    const r = s.hit.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    const left = clamp(r.left + r.width / 2 - mw / 2, 10, vw - mw - 10);
    let top = r.top - mh - 10, oy = '100%';
    if (top < 54) { top = Math.min(vh - mh - 10, r.bottom + 10); oy = '0%'; }
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
    menu.style.setProperty('--ox', clamp(r.left + r.width / 2 - left, 0, mw) + 'px'); menu.style.setProperty('--oy', oy);
    s.hit.setAttribute('aria-expanded', 'true');
    const b = menu.querySelector('button'); if (b) b.focus({ preventScroll: true });
  }
  function closeMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true; scrim.hidden = true;
    const s = sprites.get(menuFor); if (s) s.hit.setAttribute('aria-expanded', 'false');
  }
  function onMenu(e) {
    const b = e.target.closest && e.target.closest('[data-p]'); if (!b) return;
    const a = b.getAttribute('data-p'), s = sprites.get(menuFor); if (!s) return;
    closeMenu();
    if (a === 'pat') { pat(s); hideMore(s); }
    else if (a === 'feed') {
      const food = LIKES[s.p.pers] || 'cookie', r = ST().earn('feed', s.id); ST().care('feed', s.id);
      const got = r[0] ? r[0].got : 0, name = (ST().FOODS.find((x) => x[0] === food) || [0, '點心'])[1];
      flash(s, FOOD_ANIM[food] || '吃餅乾', 4200, got ? '是' + name + '！謝謝' : '吃飽飽了，今天的餵食陪伴值滿囉'); if (got) plus(s, '+' + got + ' 陪伴值');
    } else if (a === 'bath') { ST().care('bath', s.id); flash(s, '洗澡', 4800, '洗香香～'); }
    else if (a === 'club') { const O = OS(); if (O) O.nav(new URL('os/Pet.html?pet=' + encodeURIComponent(s.id), document.baseURI).href); }
    else if (a === 'hide') {
      ST().update(s.id, { desk: false }); sync();
      try { window.WarmthIsland && window.WarmthIsland.note(s.p.name + ' 回小屋休息了：在桌寵小屋可以再叫出來'); } catch { /* 略過 */ }
    }
    if (a !== 'club' && a !== 'hide') s.hit.focus({ preventScroll: true });
  }

  // 只在前景頁或輸入狀態改變時檢查。捨棄視窗時釋放文件參照。
  const docs = new Map();
  let blurT = 0, panelWatcher = null;
  function cancelHit(s) {
    if (s.drag) {
      const { t, id } = s.drag;
      clearTimeout(t); s.drag = null;
      try { s.hit.releasePointerCapture(id); } catch { /* 已經結束 */ }
    }
    if (pinch?.s === s || pinchOff?.owner === s) pinchOff?.();
  }
  function editing(t) {
    return t && (t.tagName === 'TEXTAREA' || t.isContentEditable ||
      (t.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|color|file)$/i.test(t.type)));
  }
  function checkFocus() {
    clearTimeout(blurT);
    let t = document.activeElement;
    try { if (t?.tagName === 'IFRAME') t = docs.has(t.contentDocument) && t.contentDocument.activeElement; } catch { t = null; }
    while (t?.shadowRoot?.activeElement) t = t.shadowRoot.activeElement;
    kbd = !!editing(t);
    display();
  }
  function onFocus(e) {
    clearTimeout(blurT);
    if (editing(e.composedPath?.()[0] || e.target)) { kbd = true; display(); }
    else checkFocus();
  }
  function onBlur() { clearTimeout(blurT); blurT = setTimeout(checkFocus, 120); }
  function hookDoc(d) {
    if (!d || docs.has(d)) return;
    const input = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    const w = d.defaultView;
    const off = () => {
      docs.delete(d);
      input.forEach(ev => d.removeEventListener(ev, awake, true));
      d.removeEventListener('focusin', onFocus, true);
      d.removeEventListener('focusout', onBlur, true);
      if (w && d !== document) { try { w.removeEventListener('pagehide', off); w.removeEventListener('wos:discard', off); } catch { /* 跨網域導覽 */ } }
    };
    docs.set(d, off);
    input.forEach(ev => d.addEventListener(ev, awake, { passive: true, capture: true }));
    d.addEventListener('focusin', onFocus, true);
    d.addEventListener('focusout', onBlur, true);
    if (w && d !== document) { w.addEventListener('pagehide', off); w.addEventListener('wos:discard', off); }
  }
  function watchFrames() {
    const current = new Set([document]);
    document.querySelectorAll('iframe').forEach(f => {
      if (f.closest('[hidden], [inert], .wos-win.hid')) return;
      try { if (f.contentDocument) current.add(f.contentDocument); } catch { /* 略過跨網域 */ }
    });
    docs.forEach((off, d) => { if (!current.has(d)) off(); });
    current.forEach(hookDoc);
    checkFocus();
  }
  function frameLoaded(e) { if (e.target?.tagName === 'IFRAME' && docs.size) watchFrames(); }
  function stopWatching() {
    docs.forEach(off => off());
    document.removeEventListener('load', frameLoaded, true);
    clearTimeout(blurT); kbd = false;
    panelWatcher?.disconnect(); panelWatcher = null;
  }
  function display() {
    const mp = document.getElementById('wos-music');
    if (!foreground() || !sprites.size || !allowedHere() ||
        (kbd && C().avoidKb !== false) || (mp && !mp.hidden)) { pause(); return; }
    if (layer.hidden) {
      layer.hidden = false;
      if (labelsDirty) loadChars();
      sprites.forEach(s => { size(s); place(s); });
    }
    kick();
  }
  function reconcile(rescan = false) {
    if (!foreground() || !sprites.size || !allowedHere()) {
      stopWatching(); pause(); return;
    }
    if (!panelWatcher) {
      // 只等面板建立，建立之後僅觀察它的 hidden 屬性。
      panelWatcher = new MutationObserver(() => {
        const panel = document.getElementById('wos-music');
        if (!panel || !panelWatcher) return;
        panelWatcher.disconnect();
        panelWatcher.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
        display();
      });
      const panel = document.getElementById('wos-music');
      if (panel) panelWatcher.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
      else panelWatcher.observe(document.body, { childList: true });
      document.addEventListener('load', frameLoaded, true);
    }
    if (rescan || !docs.size) watchFrames();
    else display();
  }

  // ---------------------------------------------------------------- 資料同步
  let nextReturn = Infinity;
  function planReturn(d) {
    if (d) nextReturn = d.pets.reduce((at, p) => p.away > 0 ? Math.min(at, p.away) : at, Infinity);
    clearTimeout(returnTimer);
    if (!foreground() || OS().current === 'Pet') return; // 小屋自行處理
    const due = nextReturn;
    if (Number.isFinite(due)) returnTimer = setTimeout(() => {
      if (!foreground() || OS().current === 'Pet') return;
      if (Date.now() >= due) settle();
      else planReturn(ST().load());
    }, clamp(due - Date.now(), 16, 2147483647));
  }
  function sync(d = ST().load()) {
    if (!foreground()) return;
    planReturn(d);
    const want = d.pets.filter((p) => p.desk && !p.away).slice(0, 3);
    for (const [id, s] of sprites) if (!want.some((p) => p.id === id)) { rest(s); s.el.remove(); sprites.delete(id); }
    want.forEach((p, i) => {
      let s = sprites.get(p.id);
      const fresh = !s;
      if (!s) { s = make(p, i); sprites.set(p.id, s); }
      s.p = p; s.slot = i;
      size(s); plate(s);
      const pos = C().pos?.[p.id];
      const saved = pos ? pos.fx + ',' + pos.fy : '';
      if ((fresh || saved !== s.saved) && !s.drag) {
        const [x, y] = home(s);
        s.cx = x; s.by = y; s.saved = saved; s.walk = null;
      }
      place(s);
      if (fresh && C().avoidBtn && !(C().pos || {})[s.id]) s.nudgeT = setTimeout(() => { if (!layer.hidden) nudge(s); }, 400);
    });
    reconcile();
  }

  // ---------------------------------------------------------------- 開始
  function hookStore() {
    ST().subscribe((d, why) => {
      if (why === 'cfg' || why === 'storage') config = null;
      if (!foreground()) return;
      if (why === 'tick' || why === 'earn:pat' || why === 'care:pat') {
        sprites.forEach(s => { const p = d.pets.find(x => x.id === s.id); if (p) { s.p = p; plate(s); } });
        return;
      }
      if (why !== 'cfg' || !pinch) sync(d);
    });
  }
  function policyChanged() {
    if (!running) return;
    try { batterySaver = localStorage.getItem('warmth.lowpower') === '1'; } catch { batterySaver = false; }
    sprites.forEach(s => { if (reduced()) s.walk = null; s.still = ''; });
    kick();
  }
  function suspend(clear) {
    running = false;
    clearTimeout(returnTimer);
    stopWatching(); pause();
    if (clear) {
      labelsDirty = true; ++charSeq; charRead = null;
      chars.clear(); typing.clear(); flashAll = null;
      sprites.forEach(s => { rest(s); s.el.remove(); });
      sprites.clear();
    }
  }
  function refresh() {
    config = null;
    running = true;
    policyChanged();
    sync();
    if (ST().today() !== lastDay) { lastDay = ST().today(); login(); }
  }
  build();
  hookStore();
  const O = OS();
  O.subscribe(onEvent);
  if (O.music && O.music.on) { O.music.on((st) => { musicSt = st; kick(); }); musicSt = O.music.state; }
  window.addEventListener('wos:front', () => {
    if (!foreground()) return;
    planReturn();
    reconcile(true);
  });
  window.addEventListener('warmth:fluid', policyChanged);
  motionQuery?.addEventListener?.('change', policyChanged);
  return Object.freeze({
    refresh, suspend, kick,
    /** 其他訊號：stopwatch（碼錶在跑） */
    signal(name, value) { if (name === 'stopwatch') { stopwatch = !!value; kick(); } },
    /** 陪伴值來源（todo：備忘錄完成待辦、diary：寫手帳） */
    earn(src, note) { const got = earnAll(src, note); if (src === 'todo' || src === 'diary') ST().care(src, null, { desk: true }); if (got) { const s = sprites.values().next().value; if (s) flash(s, src === 'todo' ? '拍手' : '寫手帳', 2400, src === 'todo' ? '完成一件事了！' : '今天也寫了手帳'); } return got; },
    /** 現在的動作 */
    get state() { return [...sprites.values()].map((s) => ({ id: s.id, name: s.p.name, anim: (AN() && AN().by(s.last.split('|')[0]) || {}).n || '' })); },
    get visible() { return !!(layer && !layer.hidden); },
    open() { const s = sprites.values().next().value; if (s && !layer.hidden) openMenu(s); },
  });
}
