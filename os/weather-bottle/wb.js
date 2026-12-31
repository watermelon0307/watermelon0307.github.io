/* WEATHER BOTTLE｜天氣瓶 — 對外的入口（os/weather-bottle/wb.js，window.WeatherBottle）
   任何頁面只要載這一支，就能在自己的元素裡放一顆跟著真實天氣走的瓶子：

     <script src="weather-bottle/wb.js"></script>
     var b = WeatherBottle.mount(el, { interactive: true });
     // 之後：b.preview('snow')、b.update({ skin: 'wish' })、b.pause()、b.resume()、b.destroy()

   mount 的選項（都可以不給）：
     city        { name, lat, lon }；不給＝用「天氣瓶」App 裡選的城市（slot:2＝雙城的第二座）
     source      'real'（預設，Open-Meteo）｜'neon'（餘溫裡的虛構城市新霓市，永遠標示為虛構）
     skin / biome / residents   外觀與小世界；不給＝跟著 App 的設定走（設定改了會自己更新）
     interactive 能不能摸（點、拖、搖、擦霧、長按）；預設 false＝純擺飾
     quality     'auto'｜'high'｜'eco'；不給＝跟著設定。瓶子只有 3D（以前存的 '2d' 當成 'eco'）
     maxTier     'eco'：最多開到省電 3D（小組件用）
     sound       這顆瓶子可不可以出聲（還要設定裡的「環境音」打開，而且使用者點過）
     onView(info)、onTap()、onLongPress()   資料／狀態變了、被點、被長按

   資料誠實：這裡畫的只有三種來源——Open-Meteo 回來的資料（含存下來的那份，會標離線與時間）、新霓市的遊戲狀態、
   以及使用者自己按的「預覽」（有期限、時間到自動回即時）。沒有資料時畫一顆安靜的中性瓶子，絕不隨機生一種天氣。 */
(function () {
  'use strict';
  if (window.WeatherBottle) return;
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : '', BASE = here.replace(/[^/]*$/, '');
  var C = null, SH = null, store = null, wx = null, W3 = null, w3p = null, deps = null;
  // The bridge can cover Home while this script is still downloading.
  var rootClasses = document.documentElement.classList;
  var all = [], raf = 0, parked = rootClasses.contains('wos-parked'),
    covered = rootClasses.contains('wos-covered'), away = false;

  function loadScript(name, test) {
    if (test()) return Promise.resolve();
    if (window.WOS?.weatherPart) return window.WOS.weatherPart(name);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + name;
      s.onload = function () { if (test()) resolve(); else s.onerror(); };
      s.onerror = function () { s.remove(); reject(new Error(name)); };
      document.head.appendChild(s);
    });
  }
  const current = () => (window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) !== false;
  function ready() {
    if (deps) return deps;
    deps = loadScript('wb-core.js', function () { return !!window.WBCore; })
      .then(function () { return loadScript('wb-shapes.js', function () { return !!window.WBShapes; }); })
      // Drop failed imports only. A retry must not attach the listeners twice.
      .catch(function (error) { deps = null; throw error; })
      .then(function () {
        C = window.WBCore; SH = window.WBShapes;
        store = C.makeStore(window.localStorage, current);
        wx = C.makeWeather({
          // 只送經緯度（兩位小數）出去：不帶 cookie、不帶來源頁
          current: current,
          fetch: function (url, options) { return window.fetch(url, { signal: options?.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); },
          located: function () { const c = C.locatedCity(window.localStorage); return c ? C.locKey(c) : ''; },
          now: function () { return Date.now(); }, store: store, online: function () { return navigator.onLine !== false; }
        });
        // 別的頁面（例如主畫面和 App 是兩個 iframe）更新了設定或天氣 → 這邊也跟上
        window.addEventListener('storage', function (e) {
          if (e.key === C.WX_KEY || e.key === null) { wx._reset(); all.forEach(function (b) { b.compute(); }); }
          if (e.key === C.CFG_KEY || e.key === 'warmth.lowpower' || e.key === 'warmth.neon.save') all.forEach(function (b) { b.applyCfg(); });
          if (e.key === C.LOCATE_KEY) relocate();
        });
        // 自動定位換了城市（yw-locate.js）：跟過去，那座城市還沒有天氣就查一次
        var relocate = function () { all.forEach(function (b) { b.applyCfg(); b.refresh(false); }); };
        window.addEventListener('yw:locate', relocate);
        wx.on(function () { all.forEach(function (b) { b.compute(); }); });
        return C;
      });
    return deps;
  }
  // 有些瀏覽器連載入失敗的模組也會記住。只替失敗的那份換模組識別，
  // # 後面的字串不會送上網，仍沿用原有的離線檔與版本檢查。
  var missing = new Map(), loadError = null;
  function part(name) {
    var attempt = missing.get(name) || 0;
    return import(BASE + name + (attempt ? '#wb-' + attempt : '')).catch(function (err) {
      missing.set(name, attempt + 1);
      throw err;
    });
  }
  function load3d() {
    if (w3p) return w3p;
    loadError = null;
    w3p = Promise.all([part('wb-3d.js'), part('../../vendor/three/three.min.js'),
      part('wb-3d-glsl.js'), part('wb-3d-parts.js')]).then(function (mods) {
      W3 = mods[0].initialize(mods[1], mods[2], mods[3]);
      W3.onLost(function () { all.forEach(function (b) { if (!b.r?.remote) b.lost(); }); });
      return W3;
    });
    w3p.catch(function (err) { loadError = err; w3p = null; });
    return w3p;
  }
  function thumbnailEngine() {
    // 斷線時避免每款小圖各重送一次。主瓶重試後再一起補圖。
    if (loadError) throw loadError;
    return load3d();
  }
  /* 外觀商店的小圖：同一個 3D 引擎，一款畫一格就收掉。排隊畫、一格一款，不會卡住畫面；畫過的留著 */
  var thumbs = new Map(), thumbQ = Promise.resolve();
  function thumb(cv, o) {
    var key = [o.skin, o.biome, (o.residents || []).join('+'), o.dark ? 1 : 0, o.look || 'clear', cv.width, cv.height].join('|');
    var put = function (src) { var x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(src, 0, 0); return true; };
    if (thumbs.has(key)) return Promise.resolve(put(thumbs.get(key)));
    var run = thumbQ.then(ready).then(thumbnailEngine).then(function () { return new Promise(function (r) { setTimeout(r, 16); }); }).then(function () {
      if (thumbs.has(key)) return put(thumbs.get(key));
      if (!cv.isConnected || document.hidden || parked || away) return false;
      var r = W3.create({ skin: o.skin, biome: o.biome, residents: o.residents, tier: 'eco', dark: !!o.dark }); if (!r) return false;
      try {
        var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; r.size(c.width, c.height);
        if (!r.frame(c.getContext('2d'), C.lookFor(o.look || 'clear', { live: false, moonPhase: 0.6 }), { t: 3, dt: 0, yaw: 0, pitch: 0.12, cover: 0, flash: 0, bolt: null, boltA: 0, met: null, mask: null, maskV: 0, grav: [0, 0], kick: null, kickX: 0, reduced: true })) return false;
        if (thumbs.size >= 32) thumbs.delete(thumbs.keys().next().value);
        thumbs.set(key, c); return put(c);
      } finally { r.dispose(); }
    });
    thumbQ = run.catch(function () {});
    return run;
  }
  function ls(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function prefersReduce() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function isDark() { var c = document.documentElement.classList; return c.contains('wk-night') || c.contains('dark'); }

  /* ───────── 全部瓶子共用一個 requestAnimationFrame ───────── */
  // The Home tile can hold a still frame without pausing the data clock
  // or the interactive bottle. Read the initial flag even on a late load.
  var wakeTimer=0, homeRest=document.documentElement.hasAttribute('data-wos-home-rest');
  function homeTile(b) { return b.o.homeTile === true && !b.o.interactive; }
  function still(b) { return homeTile(b) && (homeRest || b.reduced); }
  // Keep an OS preference change live without waiting for a settings edit.
  try {
    var motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    function motionChanged() {
      for (const b of all) {
        if (homeTile(b) && b.cfg.reduce === 'auto' && !b.dead) b.applyCfg();
      }
    }
    if (motionMedia.addEventListener) motionMedia.addEventListener('change',motionChanged);
    else motionMedia.addListener(motionChanged);
  } catch { /* Older embedded browsers can lack media query listeners. */ }
  document.addEventListener('wos:home-rest',function(){
    homeRest=document.documentElement.hasAttribute('data-wos-home-rest');
    if (homeRest) {
      if (!all.some(b=>b.running && !still(b))) {
        if (raf) cancelAnimationFrame(raf);
        clearTimeout(wakeTimer);
        raf=wakeTimer=0;
      }
      return;
    }
    for (const b of all) {
      if (b.running && homeTile(b) && !still(b)) {
        b.last=0;
        kickLoop();
      }
    }
  });
  function loop(now) {
    raf=0;
    let next=Infinity;
    for (const b of all) {
      if (!b.running || still(b)) continue;
      if (now-b.last>=b.gap-2) b.tick(now);
      next=Math.min(next,b.last+b.gap-now);
    }
    if(next===Infinity) return;
    if(next>36) wakeTimer=setTimeout(kickLoop,next-12);
    else kickLoop();
  }
  function kickLoop() {
    clearTimeout(wakeTimer);
    wakeTimer=0;
    if(!raf) raf=requestAnimationFrame(loop);
  }
  window.addEventListener('wos:fluid',function(){
    for(const b of all) { if(!b.dead) {b.applyCfg(); b.resize(true);} }
  });
  function syncAll() {
    if (document.hidden || parked || covered || away) {
      wx?.cancel?.();
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(wakeTimer);
      raf = wakeTimer = 0;
    }
    all.forEach(function (b) { b.sync(); });
  }
  document.addEventListener('wos:home-library', syncAll);
  document.addEventListener('visibilitychange', syncAll);
  window.addEventListener('pagehide', function () { away = true; syncAll(); });
  window.addEventListener('pageshow', function () { away = false; syncAll(); });
  window.addEventListener('wos:discard', function () {
    away = true; syncAll();
    all.slice().forEach(function (b) { b.destroy(); });
  });
  window.addEventListener('wos:park', function () { parked = true; syncAll(); });
  window.addEventListener('wos:unpark', function () { parked = false; syncAll(); });
  window.addEventListener('wos:cover', function () { covered = true; syncAll(); });
  window.addEventListener('wos:uncover', function () { covered = false; syncAll(); });
  window.addEventListener('online', function () { all.forEach(function (b) { if (b.running) { b.refresh(false); if (!b.r) b.pick(); } }); });

  /* ───────── 一顆瓶子 ───────── */
  // One worker per Home document. Keep 2D canvas ownership here for snapshots
  // and for fallback on web views with incomplete OffscreenCanvas support.
  let tileWorker = null, tileDisabled = false, tileNext = 0;
  const tileClients = new Map();
  const colorKeys = 'top mid hor sunc light amb ccol cshade fogc'.split(' ');
  const numberKeys = 'ambI beads cloud cspeed dust fog gfog glow halo leaves lightI moon moonPhase rain rainbow ripple snow stars sun sunEl sunX thunder wet wind'.split(' ');
  function tileData(b, look, s) {
    // Do not forward a view, storage, account, city, DOM node or callback.
    const numeric = x => Number.isFinite(x) ? x : 0;
    const vector = (v,n) => v && Array.from({length:n},(_,i) => numeric(v[i]));
    const palette = {};
    for (const key of colorKeys) palette[key] = vector(look[key],3);
    for (const key of numberKeys) palette[key] = numeric(look[key]);
    const choice = (list,id) => (list.find(row => row[0] === id) || list[0])[0];
    const options = {
      skin:choice(C.SKINS,b.skin), biome:choice(C.BIOMES,b.biome),
      residents:C.RESIDENTS.map(row=>row[0]).filter(id => Array.isArray(b.residents) && b.residents.includes(id)),
      dark:b.o.dark == null ? isDark() : !!b.o.dark
    };
    const state = {
      t:s.t, dt:s.dt, yaw:s.yaw, pitch:s.pitch, cover:s.cover, flash:s.flash,
      bolt:vector(s.bolt,8), boltA:s.boltA, mask:null,
      met:s.met && {x:s.met.x,y:s.met.y,ang:s.met.ang,p:s.met.p},
      grav:vector(s.grav,2), kick:vector(s.kick,3), kickX:s.kickX, reduced:!!s.reduced
    };
    return {options, look:palette, state};
  }
  function stopTiles() {
    tileWorker?.terminate();
    tileWorker = null;
  }
  function fallbackTiles(worker) {
    if (tileWorker !== worker) return;
    tileDisabled = true;
    stopTiles();
    for (const client of [...tileClients.values()]) {
      const b = client.b;
      b.drop();
      b.mode = ''; b.tier = '';
      if (b.running && !b.dead) b.pick();
    }
  }
  function startTiles() {
    const worker = new Worker(BASE+'wb-tile-worker.js',{type:'module',name:'warmth-home-bottle'});
    tileWorker = worker;
    worker.onerror = e => { e.preventDefault(); fallbackTiles(worker); };
    worker.addEventListener('messageerror', () => fallbackTiles(worker));
    worker.onmessage = ({data}) => {
      try {
        if (tileWorker !== worker) return;
        if (data.type === 'ready') {
          worker.settings = {dpr:data.dpr, soft:data.soft};
          for (const client of tileClients.values()) client.ready();
        } else if (data.type === 'paint') {
          tileClients.get(data.id)?.receive(data);
        } else fallbackTiles(worker);
      } catch { fallbackTiles(worker); }
      finally { data?.bitmap?.close(); }
    };
    return worker;
  }
  function makeTile(b) {
    const id = ++tileNext, worker = tileWorker || startTiles();
    let timer = 0, seq = 0, busy = false, dirty = false, animate = false;
    function watch() {
      if (!timer && b.running) timer = setTimeout(() => fallbackTiles(worker), 18000);
    }
    function clear() { clearTimeout(timer); timer = 0; }
    const client = {
      b, remote:true, width:0, height:0,
      ready() {
        clear();
        if (!worker.settings) watch();
        else if (b.running) b.resize(true);
      },
      pause() {
        // Discard the pending bitmap even if the page is visible again on receipt.
        clear();
        dirty = true;
      },
      size(width,height) {
        this.width = width; this.height = height;
      },
      canDraw(dt) {
        if (!b.running || !current()) return false;
        if (!worker.settings) { watch(); return false; }
        if (!this.width || !this.height) return false;
        if (!busy) return true;
        // Ignore extra animation ticks, coalesce explicit changes into one redraw.
        if (!dt) dirty = true;
        watch();
        return false;
      },
      frame(ctx,look,s) {
        busy = true; dirty = false; animate = s.dt > 0;
        watch();
        try {
          worker.postMessage({type:'frame', id, seq:++seq, width:this.width, height:this.height, ...tileData(b,look,s)});
        } catch { fallbackTiles(worker); }
      },
      receive(data) {
        if (!busy || data.seq !== seq) return;
        clear(); busy = false;
        if (b.dead || !b.running || b.r !== this || !current()) return;
        if (dirty) { b.draw(0); return; }
        const {bitmap} = data;
        if (!bitmap || bitmap.width !== this.width || bitmap.height !== this.height) throw new Error('bitmap');
        if (b.cv.width !== bitmap.width) b.cv.width = bitmap.width;
        if (b.cv.height !== bitmap.height) b.cv.height = bitmap.height;
        b.ctx.clearRect(0,0,bitmap.width,bitmap.height);
        b.ctx.drawImage(bitmap,0,0);
        if (animate && !still(b)) b.recordFrame(data.ms);
        if (!b.mode) {
          b.mode = '3d'; b.note(''); b.emit('mode', b.info());
        }
      },
      dispose() {
        clear();
        tileClients.delete(id);
        if (!tileClients.size) stopTiles();
        else if (tileWorker === worker) {
          try { worker.postMessage({type:'drop',id}); }
          catch { fallbackTiles(worker); }
        }
      }
    };
    tileClients.set(id,client);
    if (!worker.settings) watch();
    return client;
  }
  function pickTile(b) {
    if (tileDisabled || !homeTile(b) || b.o.maxTier !== 'eco' ||
        !/^https?:$/.test(location.protocol) || !window.Worker ||
        !window.OffscreenCanvas || !window.ImageBitmap) return false;
    if (!b.running) return true;
    if (!b.r) {
      try { b.r = makeTile(b); }
      catch { tileDisabled = true; return false; }
      b.tier = 'eco'; b.tries = 0; b.note('loading');
    }
    if (!b.r.remote) return false;
    if (tileWorker.settings) b.resize(true);
    return true;
  }
  // WebKit and embedded browsers may only provide WebGL on the page.
  // Share the module load, yield to Home and input, then build each scene once.
  let tileQuietAt = 0;
  function inputFirst() { tileQuietAt = performance.now() + 300; }
  for (const event of ['pointerdown','pointerup','keydown','wheel']) {
    document.addEventListener(event, inputFirst, {capture:true, passive:true});
  }
  function stopPageStart(b) {
    if (b.pageFrame) cancelAnimationFrame(b.pageFrame);
    clearTimeout(b.pageTimer);
    b.pageTimer = b.pageFrame = 0;
  }
  function startOnPage(b) {
    if (!b.running || b.waiting || b.pageTimer || b.pageFrame) return;
    b.note('loading');
    const allowed = () => b.running && !b.dead && !b.r && current();
    const yieldFrame = () => {
      b.pageTimer = 0;
      if (!allowed()) return;
      b.pageFrame = requestAnimationFrame(() => {
        b.pageFrame = 0;
        if (!allowed()) return;
        // A script running in a frame callback blocks that frame's paint.
        b.pageTimer = setTimeout(() => {
          b.pageTimer = 0;
          if (!allowed()) return;
          const delay = tileQuietAt-performance.now();
          if (delay > 0) {
            b.pageTimer = setTimeout(yieldFrame,delay);
            return;
          }
          b.pageStarting = true;
          try { b.pick(); }
          finally { b.pageStarting = false; }
        },0);
      });
    };
    b.waiting = true;
    load3d().then(() => {
      b.waiting = false;
      if (allowed()) b.pageTimer = setTimeout(yieldFrame,350);
    }, () => {
      b.waiting = false;
      if (allowed()) b.note('fail');
    });
  }

  function Bottle(el, o) {
    var self = this;
    this.el = el; this.o = o || {}; this.dead = false; this.running = false; this.userPaused = false; this.inView = true; this.last = 0; this.gap = 33;
    this.t = Math.random() * 40; this.cur = null; this.from = null; this.to = null; this.fade = 1; this.sig = '';
    this.view = null; this.neon = null; this.cover = -1; this.yaw = 0; this.yawV = 0; this.yawBase = 0; this.grav = [0, 0]; this.gravT = [0, 0]; this.kick = null; this.kickX = 0;
    this.flash = 0; this.boltA = 0; this.bolt = null; this.nextBolt = 0; this.met = null; this.nextMet = 0; this.maskV = 0; this.maskLive = 0; this.maskAt = 0;
    this.r = null; this.mode = ''; this.subs = { view: [], tap: [], longpress: [], shake: [], mode: [] }; this.ms = 0; this.frames = 0; this.msSum = 0;
    this.cv = document.createElement('canvas'); this.cv.className = 'wb-canvas'; this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', '天氣瓶');
    this.cv.style.cssText = 'display:block;width:100%;height:100%;' + (this.o.interactive ? 'touch-action:pan-y;cursor:grab;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;' : 'pointer-events:none;');
    el.appendChild(this.cv); this.ctx = this.cv.getContext('2d');
    this.preview = C.makePreview(function () { return Date.now(); });
    this.mask = document.createElement('canvas'); this.mask.width = 96; this.mask.height = 120; this.mctx = this.mask.getContext('2d');
    if (window.ResizeObserver) { this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(el); }
    if (window.IntersectionObserver) { this.io = new IntersectionObserver(function (es) { self.inView = es[es.length - 1].isIntersecting; self.sync(); }, { threshold: 0.01 }); this.io.observe(el); }
    if (this.o.interactive) this.bind();
    this.minute = 0; this.tries = 0; this.noteK = '';
    this.applyCfg(); this.resize(); this.sync();
  }
  Bottle.prototype = {
    emit: function (k, v) { (this.subs[k] || []).slice().forEach(function (fn) { try { fn(v); } catch (e) { /* 略過 */ } }); var cb = this.o['on' + k.charAt(0).toUpperCase() + k.slice(1)]; if (k === 'longpress') cb = this.o.onLongPress; if (typeof cb === 'function') { try { cb(v); } catch (e) { /* 略過 */ } } },
    /* 設定 → 這顆瓶子該長什麼樣 */
    applyCfg: function () {
      if (this.dead) return;
      var cfg = store.cfg(), o = this.o, wasStill = still(this);
      this.cfg = cfg;
      this.src = o.source || cfg.src;
      this.city = o.city ? C.cleanCity(o.city) : o.slot === 2 ? cfg.city2 : cfg.city;
      this.skin = o.skin || cfg.skin; this.biome = o.biome || cfg.biome; this.residents = o.residents || cfg.residents;
      var red = cfg.reduce === 'auto' ? prefersReduce() : !!cfg.reduce; this.reduced = window.WarmthFluid?.policy.motion===false || (o.reduced == null ? red : !!o.reduced);
      // 瓶子只有 3D。系統的「低效能」＝省電 3D（30 幀、解析度低一點）
      var q = o.quality || cfg.quality, low = ls('warmth.lowpower') === '1' || ls('warmth.3d.quality') === 'low';
      this.want = q === 'high' ? 'high' : q === 'eco' || q === '2d' || low ? 'eco' : 'auto';
      if (this.want === 'high' && o.maxTier === 'eco') this.want = 'eco';
      this.pick(); this.compute();
      if (wasStill && !still(this) && this.running) { this.last = 0; kickLoop(); }
    },
    /* 開 3D：程式另外載。載好之前是空的，慢了才寫「載入中」，不拿別的畫法墊 */
    pick: function () {
      var self = this, dark = this.o.dark == null ? isDark() : !!this.o.dark, F = window.WarmthFluid && window.WarmthFluid.policy, tier = this.want;
      if (pickTile(this)) return;
      if (this.r?.remote) { this.drop(); this.mode = ''; this.tier = ''; }
      if (homeTile(this) && !this.r && !this.pageStarting) { startOnPage(this); return; }
      if (!W3) { if (!this.r) this.note('loading'); load3d().then(function () { if (!self.dead) self.pick(); }, function () { if (!self.dead) self.note('fail'); }); return; }
      if (!this.r && !W3.ok) { if (W3.none) this.note('none'); else this.again(); return; }
      // 自動：軟體繪圖、記憶體或核心少、整體畫質設成中 → 省電 3D；其餘 → 高
      if (tier === 'auto') tier = W3.soft || F?.software || F?.lowQuality || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || ls('warmth.3d.quality') === 'mid' || this.o.maxTier === 'eco' ? 'eco' : 'high';
      if (this.r && this.tier === tier) { this.r.setSkin(this.skin); this.r.setWorld(this.biome, this.residents); this.r.setDark(dark); return; }
      var r = W3.create({ skin: this.skin, biome: this.biome, residents: this.residents, tier: tier, dark: dark });
      if (!r) { if (!this.r) this.again(); return; }
      this.drop(); this.r = r; this.mode = '3d'; this.tier = tier; this.tries = 0; this.note(''); this.resize(true); this.emit('mode', this.info());
    },
    drop: function () { if (this.r) { try { this.r.dispose(); } catch (e) { /* 略過 */ } this.r = null; } },
    /* 顯示卡被系統收走：畫布上留著最後一格，等它還回來再重建 */
    lost: function () { if (this.dead || !this.r) return; this.drop(); this.mode = ''; this.tier = ''; this.again(); },
    again: function () {
      var self = this; clearTimeout(this.retryT);
      if (this.tries >= 4) { this.note('fail'); return; }
      this.retryT = setTimeout(function () { self.retryT = 0; if (!self.dead && !self.r && self.running) self.pick(); }, 4300 + 3000 * this.tries++);
    },
    /* 瓶子還出不來時說一句：載入中（慢了才說）、沒載到（可以點再試）、這台裝置開不了 3D。畫得出來就收掉 */
    note: function (k) {
      var self = this; if (this.noteK === k) return; this.noteK = k; clearTimeout(this.noteT);
      if (this.noteEl) { this.noteEl.remove(); this.noteEl = null; }
      if (k) this.noteT = setTimeout(function () {
        if (self.dead || self.mode) return;
        var can = k === 'fail' && self.o.interactive, n = document.createElement(can ? 'button' : 'span');
        if (can) { n.type = 'button'; n.addEventListener('click', function () { self.tries = 0; self.note(''); self.pick(); }); } else n.setAttribute('role', 'status');
        n.className = 'wb-note'; n.textContent = k === 'loading' ? '瓶子載入中…' : k === 'none' ? '這台裝置開不了 3D 瓶子' : can ? '瓶子沒載到，點這裡再試' : '瓶子還沒載到';
        n.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:92%;box-sizing:border-box;border:0;background:none;color:inherit;opacity:.72;text-align:center;font:500 12.5px/1.45 var(--wk-sans,-apple-system,"PingFang TC","Noto Sans TC",sans-serif);' + (can ? 'min-height:44px;padding:8px 14px;cursor:pointer;' : 'pointer-events:none;');
        if (getComputedStyle(self.el).position === 'static') self.el.style.position = 'relative';
        self.el.appendChild(n); self.noteEl = n;
      }, k === 'loading' ? 900 : 0);
      this.emit('mode', this.info());
    },
    resize: function (force) {
      if (this.dead || !this.r) return;
      var w = this.el.clientWidth, h = this.el.clientHeight; if (w < 4 || h < 4) return;
      const r = this.r, cfg = r.remote ? tileWorker?.settings : W3.TIERS[this.tier];
      if (!cfg || (homeTile(this) && !this.running)) return;
      const d = Math.min(window.devicePixelRatio || 1, cfg.dpr);
      const pw = Math.max(8,Math.round(w*d)), ph = Math.max(8,Math.round(h*d));
      // A resize clears a canvas. Leave the previous frame until the bitmap arrives.
      const target = r.remote ? r : this.cv;
      if (!force && pw === target.width && ph === target.height) return;
      if (!r.remote) {
        if (this.cv.width !== pw) this.cv.width = pw;
        if (this.cv.height !== ph) this.cv.height = ph;
      }
      r.size(pw, ph);
      const soft = r.remote ? cfg.soft : W3.soft;
      this.gap = this.reduced ? 100 : soft ? 200 : !this.o.interactive && window.WarmthFluid?.policy.lowQuality ? 83 : this.tier === 'high' && !this.o.maxTier ? 16 : 33;
      this.draw(0);
    },
    /* 現在該顯示什麼天氣 */
    compute: function () {
      if (this.dead) return;
      var now = Date.now(), pv = this.preview.active(), target, v = null, moon = C.moon(now).phase, info;
      if (this.src === 'neon') {
        var sv = null; try { sv = JSON.parse(ls('warmth.neon.save') || 'null'); } catch (e) { sv = null; }
        v = C.neonView(sv); this.view = v;
        target = v.status === 'live' ? C.lookFor(v.state.id, { k: v.state.k, night: v.night, live: true, sunF: v.sunF, sunEl: v.sunEl, moonPhase: ((v.day || 1) % 28) / 28 }) : C.neutralLook();
      } else {
        v = this.city ? wx.view(this.city, this.cfg.refresh) : C.view(null, now); this.view = v;
        if (v.status === 'empty' || !v.state) target = C.neutralLook();
        else { var sn = v.snap, sun = C.sun(now, sn.sunrise, sn.sunset); target = C.lookFor(v.state.id, { k: v.state.k, night: sn.isDay == null ? sun.night : (sn.isDay ? Math.min(sun.night, 0.4) : Math.max(sun.night, 0.6)), live: true, sunF: sun.f, sunEl: sun.el, wind: sn.wind, cloud: sn.cloud, temp: sn.temp, keepSnow: true, moonPhase: moon }); }
      }
      if (pv) target = C.lookFor(pv, { live: false, night: 0, moonPhase: this.src === 'neon' ? 0.5 : moon });
      var sig = (pv ? 'p:' + pv : (v.state ? v.state.id + ':' + v.state.k.toFixed(2) : 'none')) + '|' + Math.round(target.sunX * 40) + '|' + Math.round(target.wind * 10) + '|' + Math.round(target.moon * 4) + Math.round(target.stars * 4) + '|' + Math.round((target.top[0] + target.top[2]) * 30);
      if (sig !== this.sig) {
        this.sig = sig;
        if (!this.cur || still(this)) { this.from = null; this.cur = target; this.to = target; this.fade = 1; this.cover = target.cover * 0.8; }
        else { this.from = C.cloneLook(this.cur); this.from.moonPhase = this.cur.moonPhase; this.to = target; this.fade = 0; }
        this.nextBolt = 0; this.nextMet = 0;
        if (!this.running || still(this)) this.draw(0);
      }
      info = this.info();
      var key = [info.status, info.stateId, info.preview, info.temp, info.at, info.err, info.cityName, info.source].join('|');
      if (key !== this.infoKey) { this.infoKey = key; this.cv.setAttribute('aria-label', info.label); this.emit('view', info); }
      this.audio();
    },
    /* 給外面看的摘要（文字都是從資料算出來的，沒有資料就是空的） */
    info: function () {
      var v = this.view || { status: 'empty' }, pv = this.preview.active(), now = Date.now(), neon = this.src === 'neon', sn = v.snap || null, id = v.state ? v.state.id : null;
      var o = { source: neon ? 'neon' : 'real', fictional: neon, status: v.status, preview: pv || null, previewLeft: this.preview.left(), stateId: id, stateName: id ? C.STATE_NAME[id] : '', showId: pv || id, showName: pv ? C.STATE_NAME[pv] : id ? C.STATE_NAME[id] : '',
        temp: sn && sn.temp != null ? Math.round(sn.temp) : null, feels: sn && sn.feels != null ? Math.round(sn.feels) : null, hum: sn && sn.hum != null ? Math.round(sn.hum) : null, wind: sn && sn.wind != null ? Math.round(sn.wind) : null,
        code: sn ? sn.code : null, codeName: sn ? C.wmoName(sn.code) : '', tip: v.tip || '', at: v.at || 0, err: v.err || '', dataFrom: v.source || null, hourly: v.hourly || [], daily: v.daily || [], off: v.off == null ? null : v.off, sunrise: sn ? sn.sunrise : 0, sunset: sn ? sn.sunset : 0,
        city: neon ? null : this.city, cityName: neon ? '新霓市' : C.cityLabel(this.city), mode: this.mode, tier: this.tier, reduced: this.reduced, skin: this.skin, moon: C.moon(now), clock: neon ? v.clock : '', day: neon ? v.day : 0 };
      o.statusText = neon ? (v.status === 'live' ? '新霓市 · 虛構的城市' : '新霓市還沒開始') : !this.city ? '還沒選城市' : C.statusLine(v, now);
      o.label = '天氣瓶：' + (pv ? '示意預覽 ' + o.showName : o.status === 'empty' ? o.statusText : o.cityName + ' ' + o.stateName + (o.temp == null ? '' : ' ' + o.temp + ' 度') + (o.status === 'offline' ? '（離線）' : ''));
      return o;
    },
    refresh: function (force) {
      var self = this;
      if (this.dead || this.src === 'neon' || !this.city) return Promise.resolve(this.info());
      if (document.hidden || parked || covered || away || (homeTile(this) && !this.running)) return Promise.resolve(this.info());
      var requested = C.locKey(this.city);
      return wx.refresh(this.city, { force: !!force, interval: this.cfg.refresh }).then(function () {
        if (!self.dead && self.city && requested === C.locKey(self.city)) self.compute();
        return self.info();
      });
    },
    /* 要不要動 */
    sync: function () {
      if (this.dead) return;
      const library = homeTile(this) && document.documentElement.hasAttribute('data-wos-home-library');
      var run = !this.userPaused && !document.hidden && !parked && !covered && !away && this.inView && !library;
      if (run === this.running) return;
      this.running = run;
      if (this.motionWanted || this.mh) this.motion(this.motionWanted);
      clearInterval(this.minute);
      this.minute = 0;
      if (run) {
        this.last = 0;
        if (!this.r) { this.tries = 0; this.pick(); }
        else if (this.r.remote) this.r.ready();
        else if (homeTile(this)) this.resize(true);
        this.compute(); this.refresh(false); if (!still(this)) kickLoop();
        this.minute = setInterval(() => {
          if (this.running) { this.compute(); this.refresh(false); }
        },60000);
      } else {
        stopPageStart(this);
        if (this.r?.remote) this.r.pause();
        this.cancelPointer?.();
        this.audio();
      }
    },
    tick: function (now) {
      var dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016; this.last = now;
      if (homeTile(this) && !this.r?.remote && now < tileQuietAt) return;
      this.draw(dt);
    },
    draw: function (dt) {
      if (this.dead || !this.r || !this.cur || (homeTile(this) && !this.running)) return;
      if (this.r.remote && !this.r.canDraw(dt)) return;
      var self = this, look = this.cur, calm = this.reduced, t0 = performance.now();
      this.t += dt;
      // 預覽時間到 → 回即時
      if (this.pvOn && !this.preview.active()) { this.pvOn = false; this.compute(); }
      // 換天氣：一點六秒慢慢過去
      if (this.fade < 1 && this.from) {
        this.fade = Math.min(1, this.fade + dt / 1.6); var e = this.fade * this.fade * (3 - 2 * this.fade);
        look = C.blendLook(this.from, this.to, e); look.moonPhase = this.to.moonPhase; this.cur = look;
        if (this.fade >= 1) { this.cur = this.to; this.from = null; }
      }
      // 積雪：下雪時慢慢堆起來；雪停了慢慢化；搖一搖會抖掉一些
      var ct = look.cover * C.clamp(0.45 + look.snow * 0.7, 0, 1); if (look.cover > 0 && look.snow < 0.05) ct = look.cover;
      if (this.cover < 0) this.cover = ct * 0.8;
      this.cover += (ct > this.cover ? Math.min(ct - this.cover, dt / 45) : Math.max(ct - this.cover, -dt / 5));
      // 轉動的慣性＋很慢的呼吸擺動
      if (!this.drag) { this.yaw += this.yawV * dt; this.yawV *= Math.pow(0.04, dt); }
      var sway = calm ? 0 : Math.sin(this.t * 0.22) * 0.07;
      // 傾斜（重力）：慢慢追上目標
      this.grav[0] += (this.gravT[0] - this.grav[0]) * Math.min(1, dt * 6); this.grav[1] += (this.gravT[1] - this.grav[1]) * Math.min(1, dt * 6);
      if (!this.tiltOn && !this.drag) { this.gravT[0] *= Math.pow(0.02, dt); this.gravT[1] *= Math.pow(0.02, dt); }
      // 閃電
      if (look.thunder > 0.5 && !calm) {
        if (!this.nextBolt) this.nextBolt = this.t + 1.5 + Math.random() * 4;
        if (this.t >= this.nextBolt) {
          var side = Math.random() < 0.5 ? -1 : 1, x = side * (0.74 + Math.random() * 0.14), pts = [], i;
          for (i = 0; i < 8; i++) { x += (Math.random() - 0.5) * 0.16; x = side * C.clamp(Math.abs(x), 0.62, 0.95); pts.push(x); }
          this.bolt = pts; this.boltT = 0; this.nextBolt = this.t + 4 + Math.random() * 7;
          if (this.canSound() && window.WBAudio) { var k = 0.4 + Math.random() * 0.4; setTimeout(function () { if (self.running && self.canSound()) window.WBAudio.thunder(k); }, 500 + Math.random() * 900); }
        }
      } else this.nextBolt = 0;
      if (this.bolt) { this.boltT += dt; var bt = this.boltT; this.boltA = bt < 0.07 ? 1 : bt < 0.13 ? 0.25 : bt < 0.2 ? 0.9 : Math.max(0, 0.9 - (bt - 0.2) * 3.2); this.flash = this.boltA * 0.5; if (bt > 0.5) { this.bolt = null; this.boltA = 0; this.flash = 0; } }
      // 流星
      if (look.meteor > 0.5 && !calm) {
        if (!this.nextMet) this.nextMet = this.t + 2.5 + Math.random() * 6;
        if (!this.met && this.t >= this.nextMet) { this.met = { x: Math.random() * 1.2 - 0.3, y: 0.45 + Math.random() * 0.5, ang: -2.36 - Math.random() * 0.4, p: 0 }; this.nextMet = this.t + (this.view && this.view.meteor ? 3 : 8) + Math.random() * 12; }
      } else { this.nextMet = 0; }
      if (this.met) { this.met.p += dt / 0.85; if (this.met.p >= 1) this.met = null; }
      // 擦掉的霧慢慢回來
      if (this.maskLive > 0 && this.t - this.maskAt > 0.12) {
        this.maskAt = this.t; this.maskLive -= 0.12;
        if (this.maskLive <= 0) this.mctx.clearRect(0, 0, this.mask.width, this.mask.height);
        else if (!this.wiping) { this.mctx.globalCompositeOperation = 'destination-out'; this.mctx.fillStyle = 'rgba(0,0,0,0.045)'; this.mctx.fillRect(0, 0, this.mask.width, this.mask.height); this.mctx.globalCompositeOperation = 'source-over'; }
        this.maskV++;
      }
      this.kickX *= Math.pow(0.02, dt);
      var S = { t: this.t, dt: dt, yaw: this.yaw + sway, pitch: 0.12, cover: C.clamp(this.cover, 0, 1), flash: this.flash, bolt: this.bolt, boltA: this.boltA, met: this.met, mask: this.maskLive > 0 ? this.mask : null, maskV: this.maskV,
        grav: this.grav, kick: this.kick, kickX: this.kickX, reduced: calm };
      const remote = this.r.remote;
      var ok = this.r.frame(this.ctx, look, S);
      this.kick = null;
      if (ok === false) { this.lost(); return; }
      if (!remote) {
        const cost = performance.now()-t0;
        if (dt > 0) this.recordFrame(cost);
        if (homeTile(this)) {
          // Space slow fallback frames from completion, not their start.
          this.last = performance.now();
          if (cost > 28) this.gap = Math.max(this.gap,Math.min(400,Math.ceil(cost*3)));
        }
      }
    },
    recordFrame: function (ms) {
      this.msSum += ms; this.frames++; this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms;
      // 沒有真的顯示卡、或畫一格就很久：放慢幾格，不拖住整個畫面
      if (this.frames % 12 === 0 && this.ms > 28) this.gap = Math.max(this.gap, Math.min(this.o.interactive ? 140 : 400, Math.round(this.ms * 3)));
    },
    /* 聲音：只有被允許出聲的那顆（App 裡的大瓶子），而且設定打開、使用者點過、畫面看得到 */
    canSound: function () { return !!this.o.sound && !!this.cfg.sound && this.running && !!window.WBAudio && window.WBAudio.ready; },
    audio: function () {
      var A = window.WBAudio; if (!A || !this.o.sound) return;
      if (!this.canSound() || !this.to) { if (A.on) A.stop(); return; }
      var L = this.to, day = L.sun > 0.4 && L.rain < 0.05 && L.snow < 0.05 && L.fog < 0.5 && L.dust < 0.3;
      A.ambient({ rain: L.rain, wind: C.clamp((L.wind - 0.25) * 1.2, 0, 1) + L.snow * 0.12, birds: day ? C.clamp(0.75 - L.wind * 0.5, 0.15, 0.75) : 0 });
    },
    /* ── 互動 ── */
    shake: function (kx, ky, power) {
      if (this.reduced) return;
      power = C.clamp(power, 0.15, 1.6);
      this.kick = [kx * 0.9, ky * 0.6, power * 0.55]; this.kickX += kx; this.cover = Math.max(0, this.cover - 0.22 * power);
      this.emit('shake', power);
      if (this.cfg.clink && window.WBAudio && window.WBAudio.ready && power > 0.5) window.WBAudio.swish(power);
    },
    tap: function () {
      if (this.cfg.clink && window.WBAudio) { window.WBAudio.unlock(); window.WBAudio.clink(0.6 + Math.random() * 0.25); }
      if (this.cfg.haptic && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* 略過 */ } }
      if (!this.reduced) { this.kickX += (Math.random() < 0.5 ? -1 : 1) * 0.35; this.kick = [0, 0.05, 0.1]; }
      this.audio(); this.emit('tap');
    },
    wipe: function (x0, y0, x1, y1) {
      var r = this.cv.getBoundingClientRect(), m = this.mask, c = this.mctx, sx = m.width / r.width, sy = m.height / r.height;
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = Math.max(9, 34 * sx); c.filter = 'blur(2px)';
      c.beginPath(); c.moveTo((x0 - r.left) * sx, (y0 - r.top) * sy); c.lineTo((x1 - r.left) * sx + 0.01, (y1 - r.top) * sy); c.stroke(); c.filter = 'none';
      this.maskLive = 9; this.maskV++;
    },
    bind: function () {
      var self = this, cv = this.cv, P = null, lp = 0;
      var up = function (e, cancel) {
        if (!P || (e && e.pointerId !== P.id)) return;
        clearTimeout(lp); cv.style.cursor = 'grab'; self.drag = false; self.wiping = false;
        var p = P; P = null;
        if (cancel) return;
        var dtm = performance.now() - p.t0;
        if (!p.moved && !p.long && dtm < 450) { self.tap(); return; }
        // 放手時還在快速移動 → 甩一下
        if (p.moved && !p.wipe && Math.abs(p.vx) > 0.9) { self.shake(C.clamp(p.vx * 0.5, -1.2, 1.2), 0.3, Math.abs(p.vx) * 0.5); }
      };
      this.cancelPointer = function () { up(null, true); };
      cv.addEventListener('pointerdown', function (e) {
        if (!self.running || self.dead) return;
        if (P || (e.pointerType === 'mouse' && e.button !== 0)) return;
        P = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), tm: performance.now(), vx: 0, moved: false, long: false, wipe: false, flips: 0, lastSign: 0 };
        try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
        lp = setTimeout(function () { if (P && !P.moved) { P.long = true; if (self.cfg.haptic && navigator.vibrate) { try { navigator.vibrate(12); } catch (er) { /* 略過 */ } } self.emit('longpress'); } }, 520);
      });
      cv.addEventListener('pointermove', function (e) {
        if (!P || e.pointerId !== P.id || P.long) return;
        var now = performance.now(), dx = e.clientX - P.x, dy = e.clientY - P.y, dtm = Math.max(1, now - P.tm);
        if (!P.moved && Math.hypot(e.clientX - P.x0, e.clientY - P.y0) > 7) { P.moved = true; clearTimeout(lp); cv.style.cursor = 'grabbing'; self.drag = true; P.wipe = !!self.cur && self.cur.gfog > 0.08; self.wiping = P.wipe; }
        if (P.moved) {
          var v = dx / dtm; P.vx = P.vx * 0.6 + v * 0.4;
          if (P.wipe) { self.wipe(P.x, P.y, e.clientX, e.clientY); self.yaw += dx * 0.0012; }
          else { self.yaw += dx * 0.0085; self.yawV = P.vx * 8.5; self.gravT[0] = C.clamp(P.vx * 0.9, -1, 1); }
          // 來回快速甩 → 搖晃
          var sg = Math.abs(P.vx) > 0.55 ? (P.vx > 0 ? 1 : -1) : 0;
          if (sg && sg !== P.lastSign) { if (P.lastSign) self.shake(sg * Math.min(1.2, Math.abs(P.vx)), 0.4, Math.abs(P.vx) * 0.6); P.lastSign = sg; }
        }
        P.x = e.clientX; P.y = e.clientY; P.tm = now;
      });
      cv.addEventListener('pointerup', function (e) { up(e, false); });
      cv.addEventListener('pointercancel', function (e) { up(e, true); });
      cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    },
    /* 手機的搖晃與傾斜（要使用者自己在設定裡打開；iOS 會再問一次權限） */
    motion: function (on) {
      var self = this;
      if (this.mh) { window.removeEventListener('devicemotion', this.mh); this.mh = null; }
      this.motionWanted = !!on && !this.dead;
      this.tiltOn = false; if (!this.motionWanted || !this.running) return;
      var lastMag = 0, lastKick = 0;
      this.mh = function (e) {
        var g = e.accelerationIncludingGravity, a = e.acceleration; if (!g || g.x == null) return;
        // 螢幕直立拿著時：x 是左右傾，z 是前後傾
        self.tiltOn = true; self.gravT[0] = C.clamp(-g.x / 7, -1, 1) * (/iP(hone|ad|od)/.test(navigator.userAgent) ? -1 : 1); self.gravT[1] = C.clamp((g.z || 0) / 12, -0.6, 0.6);
        var m = a && a.x != null ? Math.hypot(a.x, a.y, a.z) : Math.abs(Math.hypot(g.x, g.y, g.z) - 9.8), now = performance.now();
        if (m > 9 && m - lastMag > 2 && now - lastKick > 220) { lastKick = now; self.shake(C.clamp((a && a.x || g.x) / 9, -1.2, 1.2), 0.5, C.clamp(m / 16, 0.4, 1.5)); }
        lastMag = m;
      };
      window.addEventListener('devicemotion', this.mh);
    },
    destroy: function () {
      if (this.dead) return;
      stopPageStart(this);
      this.dead = true; this.running = false; clearInterval(this.minute); this.motion(false);
      this.cancelPointer?.();
      clearTimeout(this.retryT); clearTimeout(this.noteT); if (this.noteEl) this.noteEl.remove();
      if (this.ro) this.ro.disconnect(); if (this.io) this.io.disconnect();
      this.drop(); if (this.o.sound && window.WBAudio) window.WBAudio.stop();
      if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
      var i = all.indexOf(this); if (i >= 0) all.splice(i, 1);
      if (!all.length) wx?.cancel?.();
    }
  };

  function handle(b) {
    return {
      /** 預覽某一種天氣（示意，不是即時資料）。ms 後自動回到即時；傳 null 立刻回去 */
      preview: function (id, ms) { if (id) { if (!b.preview.start(id, ms)) return false; b.pvOn = true; } else { b.preview.stop(); b.pvOn = false; } b.compute(); if (b.running) kickLoop(); else b.draw(0); return true; },
      setState: function (id, ms) { return this.preview(id, ms); },
      /** 改選項（city、source、skin、biome、residents、quality、reduced…）；沒給的照舊 */
      update: function (patch) { for (var k in patch) b.o[k] = patch[k]; b.sig = b.sig + '~'; b.applyCfg(); b.resize(true); b.refresh(false); },
      setSkin: function (id) { this.update({ skin: id }); },
      refresh: function (force) { return b.refresh(force !== false); },
      info: function () { return b.info(); },
      on: function (k, fn) { if (b.subs[k]) b.subs[k].push(fn); return function () { var i = b.subs[k].indexOf(fn); if (i >= 0) b.subs[k].splice(i, 1); }; },
      pause: function () { b.userPaused = true; b.sync(); },
      resume: function () { b.userPaused = false; b.sync(); },
      shake: function (p) { b.shake((Math.random() - 0.5) * 2, 0.5, p || 1); },
      motion: function (on) { b.motion(on); },
      /** 把現在的樣子存成一張小圖（dataURL），給收藏用 */
      snapshot: function (maxW) {
        if (!b.r || !b.mode) throw new Error('not ready');   // 瓶子還沒畫出來：不存一張空白的
        if (!b.r.remote) b.draw(0);
        if (!b.r) throw new Error('not ready');  // 這一格剛好失去顯示卡
        // 瓶子在畫布正中間；畫布比較寬的時候（App 裡的大瓶子）只留中間直立的那一塊，小圖裡的瓶子才不會縮得小小的
        var w = b.cv.width, h = b.cv.height, cw = Math.min(w, Math.round(h * 0.88)), k = Math.min(1, (maxW || 300) / cw), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(b.cv, Math.round((w - cw) / 2), 0, cw, h, 0, 0, c.width, c.height);
        var u = ''; try { u = c.toDataURL('image/webp', 0.86); } catch (e) { u = ''; } if (u.indexOf('data:image/webp') !== 0) u = c.toDataURL('image/png');
        return u;
      },
      /** 目前的運作狀況：模式、每格花多少毫秒、有沒有在跑（看不到時是 false） */
      stats: function () { return { mode: b.mode, renderer: b.r ? b.r.remote ? 'worker' : 'page' : '', tier: b.tier, running: b.running, frames: b.frames, ms: b.ms, avg: b.frames ? b.msSum / b.frames : 0, gap: b.gap }; },
      destroy: function () { b.destroy(); },
      canvas: b.cv
    };
  }

  window.WeatherBottle = {
    /** 相依的程式（wb-core 等）載好了沒；resolve 的值是 WBCore */
    ready: ready,
    /** 在 el 裡放一顆瓶子。回傳 Promise<handle> */
    mount: function (el, opts) {
      return ready().then(function () { var b = new Bottle(el, opts || {}); all.push(b); b.sync(); if (b.running && !still(b)) kickLoop(); return handle(b); });
    },
    /** 在 cv 畫一張靜態的瓶子小圖（3D）。{ skin, biome, residents, dark, look }；resolve true＝畫好了 */
    thumb: thumb,
    /** 共用的天氣資料層與設定（App 用） */
    weather: function () { return wx; },
    store: function () { return store; },
    count: function () { return all.length; },
    base: BASE
  };
})();
