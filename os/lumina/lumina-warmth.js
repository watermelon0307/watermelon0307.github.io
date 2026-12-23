/* 流光畫室 × 餘溫：把流光畫室接上餘溫（lumina.js 之後載入，最後才打開作品庫）
   1. 存到手機：App 裡用系統的分享面板（可以存到相簿或檔案），瀏覽器裡用分享或下載
   2. 返回：手機的返回鍵、左上角的返回，先關對話框、再回上一層，最後存好作品回到餘溫
   3. 字型：畫面先用系統字開起來，有網路時才在背景下載手寫字、藝術字（沒網路照樣能畫）
   4. 商城筆刷：粉彩、奶油水彩、星塵光筆、厚塗油彩放進「餘溫商城」分類；畫法和商城預覽共用 brush-engine.js，
      買了才能用，也可以試用 24 小時（brush-trial.js），試用到期只鎖回筆刷，已經畫好的作品不受影響
   5. 網址 #brush=butter（商城的「去流光畫室畫畫看」）：打開最近的畫、選好那支筆
   6. 舊畫室的作品：第一次打開時複製一份到作品庫（舊的資料庫原封不動留著，不會刪）
   資料：作品庫 IndexedDB lumina-art-studio；舊畫室 IndexedDB warmth-paint（只讀）；搬過的舊作品記在 localStorage lumina-warmth-imported；
   每個身分各自一份（yw-idn.js 會自動分開）。 */
(() => {
  "use strict";
  const WB = window.WarmthBrush || null, TR = window.WarmthTrial || null;
  const wos = () => window.WOS || null;
  const pad = n => (n < 10 ? "0" : "") + n;
  const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 存不下就算了 */ } };
  const SVG = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";

  /* ================= 1. 存到手機 ================= */
  function toBase64(blob){ return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
  function nativeCap(){ try { const C = window.top.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() ? C : null; } catch (e) { return null; } }
  const declined = () => ({ code: "declined" });
  async function saveToDevice(blob, filename){
    const name = String(filename || "lumina").replace(/[\\/:*?"<>|]+/g, "_");
    const C = nativeCap(), plug = n => { try { return (C.Plugins && C.Plugins[n]) || (C.registerPlugin ? C.registerPlugin(n) : null); } catch (e) { return null; } };
    const FS = C && plug("Filesystem"), SH = C && plug("Share");
    if (FS && SH) {
      /* App：先寫進暫存資料夾，再打開系統分享面板（存到相簿、檔案或傳給朋友）；外殼（index.app.js）存聊天截圖也是這樣 */
      const r = await FS.writeFile({ path: name, data: await toBase64(blob), directory: "CACHE" });
      try { await SH.share({ title: name, dialogTitle: "存到手機", files: [r.uri] }); return; }
      catch (e) { if (/cancel/i.test(String(e && e.message || e))) throw declined(); throw e; }
    }
    /* 手機瀏覽器：能分享檔案就用分享面板（iPhone 可以直接存到照片） */
    const touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.share && navigator.canShare && typeof File === "function") {
      const f = new File([blob], name, { type: blob.type || "application/octet-stream" });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: name }); return; }
        catch (e) { if (e && e.name === "AbortError") throw declined(); }
      }
    }
    throw new Error("download");   /* 其他：交回給畫室自己的「下載」 */
  }
  dl = { save: o => saveToDevice(o.data, o.filename) };

  /* ================= 2. 返回 ================= */
  let exiting = false;
  function leave(){
    if (exiting) return; exiting = true; setTimeout(() => { exiting = false; }, 2000);
    flushSave().then(ok => { if (ok === false) { exiting = false; return; } const w = wos(); if (w && w.back) w.back(); else history.back(); });
  }
  const BACKBTN = { studio: "pe-home", pixel: "px-home", atx: "at-home", puri: "pk-home", journal: "jn-back", bookv: "bk-back", goods: "gd-back" };
  /* 往回一層；回到最外層（桌面）時回傳 false */
  function stepBack(){
    if (!$("pop").hidden || document.querySelector(".viewer.open")) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; }
    const tb = $("pmhome");
    if (tb && !tb.hidden) { const sh = tb.querySelector(".tbsheet"); if (sh && !sh.hidden && typeof tbDecoClose === "function") { tbDecoClose(); return true; } return false; }
    if (SCREEN === "studio" && W.full && typeof toggleFull === "function") { toggleFull(); return true; }
    const b = BACKBTN[SCREEN] && $(BACKBTN[SCREEN]); if (b) { b.click(); return true; }
    if (SCREEN === "gallery" && tbWantHome()) { showScreen("pmhome"); return true; }
    return false;
  }
  const w0 = wos();
  if (w0) {
    const base = w0.handleBack;
    w0.handleBack = function(){
      if (base && base.call(w0)) return true;
      if (exiting) return false;
      if (!stepBack()) leave();
      return true;
    };
  }
  $("wm-back").addEventListener("click", () => { if (!(SCREEN === "gallery" && tbWantHome() && stepBack())) leave(); });
  /* 平板桌面左上角也放一顆返回 */
  function tbBackBtn(){
    const st = document.querySelector("#pmhome .tbstatus"); if (!st || st.querySelector(".wm-tbback")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "wm-tbback"; b.setAttribute("aria-label", "回到餘溫");
    b.innerHTML = SVG('<path d="M14.5 5.5 8 12l6.5 6.5"/>'); b.addEventListener("click", leave); st.insertBefore(b, st.firstChild);
  }
  tbRender = (base => function(){ const r = base.apply(this, arguments); tbBackBtn(); return r; })(tbRender);
  document.addEventListener("wos:hidden", () => flushSave());
  document.addEventListener("wos:shown", () => { exiting = false; refreshShop(); });

  /* ================= 3. 字型：有網路才在背景下載，不擋畫面 ================= */
  const FONTS = [
    "https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&family=Silkscreen:wght@400;700&family=Zen+Maru+Gothic:wght@700;900&family=Hachi+Maru+Pop&family=Yusei+Magic&family=Dela+Gothic+One&family=Mochiy+Pop+One&family=Kaisei+Decol:wght@700&family=DotGothic16&display=swap",
    "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700&family=Noto+Sans+SC:wght@700&family=Noto+Sans+JP:wght@700&family=Noto+Sans+KR:wght@700&family=Noto+Serif+TC:wght@700&family=Noto+Serif+JP:wght@700&family=Gamja+Flower&family=Noto+Naskh+Arabic:wght@700&family=Noto+Sans+Devanagari:wght@700&family=Noto+Sans+Thai:wght@700&family=Noto+Sans+Hebrew:wght@700&family=Playfair+Display:wght@800&family=Cinzel:wght@700&family=Cormorant+Garamond:wght@700&family=Pacifico&family=Dancing+Script:wght@700&family=Bebas+Neue&family=Orbitron:wght@800&family=Press+Start+2P&family=Kosugi+Maru&family=Rampart+One&family=Reggae+One&family=Zen+Old+Mincho:wght@700&family=Yuji+Syuku&family=Ma+Shan+Zheng&display=swap"
  ];
  function loadFonts(){
    if (navigator.onLine === false) { window.addEventListener("online", loadFonts, { once: true }); return; }
    FONTS.forEach((u, i) => {
      if (document.getElementById("wm-font" + i)) return;
      const l = document.createElement("link"); l.id = "wm-font" + i; l.rel = "stylesheet"; l.href = u; l.media = "print";
      l.onload = () => { l.media = "all"; }; l.onerror = () => { l.remove(); };
      document.head.appendChild(l);
    });
  }
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(loadFonts, { timeout: 5000 });

  /* ================= 4. 商城筆刷 ================= */
  /* [商城的筆, 卡片上的筆圖, 預設粗細] */
  const SHOP = [["pastel", "s_cpencil", 18], ["butter", "s_water", 22], ["glow", "neon", 14], ["oil", "s_brush", 20]];
  let OWNED = {}; try { OWNED = JSON.parse(lsGet("warmth.store.owned", "{}")) || {}; } catch (e) { OWNED = {}; }
  const shopKey = id => "wb_" + id;
  const shopId = k => (WB && typeof k === "string" && k.slice(0, 3) === "wb_" && WB.BY[k.slice(3)] && WB.BY[k.slice(3)].sku) ? k.slice(3) : "";
  function shopState(k){
    const id = shopId(k); if (!id) return { use: true, kind: "free" };
    const b = WB.BY[id]; if (OWNED[b.sku]) return { use: true, kind: "owned" };
    const u = TR ? TR.until(b.sku) : 0; if (u) return { use: true, kind: "trial", until: u };
    return { use: false, kind: "locked" };
  }
  const fallbackBrush = () => (BR.pb_gpen ? "pb_gpen" : "s_round");
  /* 在畫室的座標裡畫一筆：商城筆刷的粗細、顆粒都以螢幕像素為準，所以換到裝置像素再畫 */
  const PIECEWISE = { pastel: 1, oil: 1 };   /* 一般疊色的筆：正在畫的那一筆分段接著畫（結果和整筆重畫一樣，長筆畫才不會越畫越卡） */
  function drawShop(c, st){
    const id = shopId(st.b), P = st.pts; if (!id || !P || !P.length) return;
    const m = c.getTransform(), k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
    const at = i => { const p = P[i]; return { x: m.a * p[0] + m.c * p[1] + m.e, y: m.b * p[0] + m.d * p[1] + m.f, t: (st.len && st.len[i] || 0) * 2, pr: st.pr ? (st.pr[i] || 0) : 0 }; };
    const one = (x, s, a, b) => { if (a) WB.stroke(x, id, a, b, s); else WB.stroke(x, id, b, { x: b.x + .01, y: b.y + .01, t: b.t + 16, pr: b.pr }, s); };   /* 第一點：點一下也有一點 */
    const live = PIECEWISE[id] && W.curs && W.curs.some(q => q.st === st);
    if (!live && st._wb) delete st._wb;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    if (live) {
      const key = [m.a, m.b, m.c, m.d, m.e, m.f, c.canvas.width, c.canvas.height].join(",");
      let K = st._wb;
      if (!K || K.n > P.length) K = st._wb = { key, cv: mkCanvas(c.canvas.width, c.canvas.height), n: 0, a: null, s: { color: st.c, size: st.s, dpr: k, rnd: WB.rng(st.seed | 0) } };
      if (K.key === key) {
        const x = K.cv.getContext("2d");
        for (; K.n < P.length; K.n++) { const b = at(K.n); one(x, K.s, K.a, b); K.a = b; }
        c.drawImage(K.cv, 0, 0); c.restore(); return;
      }
    }
    const s = { color: st.c, size: st.s, dpr: k, rnd: WB.rng(st.seed | 0) };
    let a = null; for (let i = 0; i < P.length; i++) { const b = at(i); one(c, s, a, b); a = b; }
    c.restore();
  }
  if (WB) {
    const cat = ["shop", "餘溫商城", "商城的筆：買了就能一直用，也可以先免費試用 24 小時"], fi = CATS.findIndex(q => q[0] === "find");
    CATS.splice(fi < 0 ? CATS.length : fi, 0, cat); CATNAME.shop = cat[1];
    BRUSHES.shop = SHOP.map(([id]) => [shopKey(id), WB.BY[id].name, WB.BY[id].desc + "。"]);
    SHOP.forEach(([id, pen, size]) => { const b = WB.BY[id], k = shopKey(id); regBrush(k, b.name, b.desc + "。", "shop", { size, shop: id }); DRAW[k] = drawShop; if (PEN[pen]) PEN[k] = PEN[pen]; });
    /* 商城筆刷畫出來不會抖 */
    startStroke = (base => function(){ base.apply(this, arguments); for (const q of W.curs) if (shopId(q.st.b)) q.st.still = true; })(startStroke);
    /* 還沒解鎖的筆：點了先看試用／購買 */
    const pick = selectBrush;
    selectBrush = function(k){ if (shopId(k) && !shopState(k).use) { lockSheet(k); return; } return pick.apply(this, arguments); };
    canDraw = (base => function(){ if (W.tool === "draw" && shopId(W.brush) && !shopState(W.brush).use) { lockSheet(W.brush); return false; } return base.apply(this, arguments); })(canDraw);
    loadPrefs = (base => function(){ const r = base.apply(this, arguments); if (shopId(W.brush) && !shopState(W.brush).use) W.brush = fallbackBrush(); return r; })(loadPrefs);
    buildPens = (base => function(){ const r = base.apply(this, arguments); markPens(); return r; })(buildPens);
    /* 試用到期：鎖回去，已經畫好的不受影響 */
    setInterval(() => {
      if (!paintBuilt) return;
      if (shopId(W.brush) && !shopState(W.brush).use) { const nm = BNAME[W.brush]; pick(fallbackBrush()); flash(nm + "的試用到期了，已經畫好的不受影響"); }
      markPens();
    }, 30000);
    window.addEventListener("storage", e => { if (e.key && /warmth\.store\.(owned|trials)/.test(e.key)) refreshShop(); });
    refreshShop();
  }
  function refreshShop(){
    if (!WB || !TR) return;
    TR.owned().then(m => { OWNED = m || {}; markPens(); }, () => {});
  }
  /* 卡片右上角：價錢、已擁有、試用到幾點 */
  function markPens(){
    if (!WB) return;
    PENS_UI.forEach(it => {
      const id = shopId(it.k); if (!id) return;
      const st = shopState(it.k), b = WB.BY[id];
      let tag = it.b.querySelector(".wm-tag"); if (!tag) { tag = el("span", "wm-tag"); it.b.appendChild(tag); }
      tag.textContent = st.kind === "owned" ? "已擁有" : st.kind === "trial" ? "試用到 " + hhmm(st.until) : "¥" + b.price;
      it.b.classList.toggle("wm-locked", !st.use);
      it.b.setAttribute("aria-label", b.name + "。" + b.desc + "。" + (st.use ? (st.kind === "owned" ? "已擁有。" : "試用到 " + hhmm(st.until) + "。") : "還沒解鎖，點一下可以試用或購買。"));
    });
  }
  let lockDlg = null;
  function lockSheet(k){
    const id = shopId(k); if (!id) return; const b = WB.BY[id];
    if (lockDlg && !lockDlg.closed) lockDlg.close();
    lockDlg = pmDialog(b.name, (body, api) => {
      body.classList.add("wm-lock");
      body.appendChild(el("p", "wm-sub", b.en + " · " + b.desc));
      const cv = document.createElement("canvas"); cv.className = "wm-big" + (id === "glow" ? " night" : ""); body.appendChild(cv);
      const pr = el("div", "wm-price"); pr.append(el("b", null, "¥" + b.price), el("span", null, "永久解鎖 · " + (b.price * 500).toLocaleString("en-US") + " 虹幣")); body.appendChild(pr);
      const box = el("div", "wm-trial"); box.appendChild(el("p", "wm-wait", "看看你能怎麼試用…")); body.appendChild(box);
      pmBtn(body, "購買 ¥" + b.price + " · 永久解鎖", () => { api.close(); flushSave().then(ok => { if (ok === false) { exiting = false; return; } const w = wos(); if (w && w.go) w.go("Store.html#item=" + b.sku); }); }, "btn go wm-buy");
      const ol = el("ol", "wm-rules"); ["試用 24 小時，期間可以正常畫、存檔、匯出。", "到期後筆刷鎖回去，已經畫好的作品不受影響。", "不會自動扣款，也不強制購買。"].forEach(t => ol.appendChild(el("li", null, t))); body.appendChild(ol);
      requestAnimationFrame(() => requestAnimationFrame(() => { try { const dark = /^#(0|1|2|3)/i.test(W.color); WB.swatch(cv, id, id === "glow" && dark ? "#FFE3A0" : W.color, id === "glow" ? "night" : "cream"); } catch (e) { /* 預覽畫不出來就空著 */ } }));
      const how = TR ? TR.how() : Promise.resolve("none");
      how.then(h => {
        if (api.closed) return; box.textContent = "";
        const label = h === "member" ? "會員免廣告 · 直接試用 24 小時" : h === "ad" ? "看一支廣告 · 免費試用 24 小時" : h === "free" ? "免廣告試用 24 小時（今天 1 次）" : "今天的免費試用用完了，明天再來";
        const btn = pmBtn(box, label, () => startTrial(k, btn, api), "btn wm-try");
        if (h === "none") btn.disabled = true;
      }, () => { if (!api.closed) box.textContent = "現在沒辦法試用，等一下再試"; });
    }, { cls: "wdlg wm-lockdlg" });
  }
  function startTrial(k, btn, api){
    const b = WB.BY[shopId(k)], span = btn.querySelector("span");
    btn.disabled = true; span.textContent = "準備中…";
    TR.start(b.sku, b.name).then(r => {
      if (!r.ok) { flashAny(r.msg || "沒有試用成功"); btn.disabled = false; span.textContent = "再試一次"; return; }
      api.close(); if (paintBuilt) { selectBrush(k); markPens(); }
      flashAny((r.msg ? r.msg + "：" : "") + b.name + "可以用到明天 " + hhmm(r.until));
    }, () => { btn.disabled = false; span.textContent = "再試一次"; flashAny("沒有試用成功"); });
  }
  const flashAny = t => { const w = wos(); if (SCREEN === "studio") flash(t); else if (SCREEN === "pmhome" && w && w.toast) w.toast(t); else gflash(t); };

  /* ================= 5. 網址 #brush=… ================= */
  /* 舊畫室的免費筆 → 流光畫室裡最像的那支 */
  const OLDFREE = { round: "s_round", pencil: "s_pencil", marker: "s_marker", crayon: "crayon", airbrush: "s_air" };
  let booted = null;
  async function hashBrush(){
    const m = /brush=(\w+)/.exec(location.hash || ""); if (!m) return;
    const k = shopId(shopKey(m[1])) ? shopKey(m[1]) : OLDFREE[m[1]] || m[1]; if (!BR[k]) return;
    await booted;
    if (SCREEN !== "studio") {
      const last = G.list.find(x => x.mode === "paint" && !x.trash);
      if (last) await openWork(last.id);
      else {
        const now = Date.now(), meta = { id: uid(), name: "試畫", mode: "paint", kind: "illust", w: 1200, h: 1200, created: now, updated: now, thumb: "" };
        try { await STORE.save(meta); } catch (e) { gflash("存不了新作品：裝置空間可能不夠"); return; }
        galleryTouch(meta); renderGallery(); paintOpen(meta, null);
      }
    }
    if (SCREEN !== "studio") return;
    if (BR[k].cat === "shop") setCat("shop");
    selectBrush(k);
  }
  window.addEventListener("hashchange", hashBrush);
  /* #work=<作品代號>：從「我的空間」的作品集過來，直接打開那一張；同一個網址不會再開第二次 */
  let workSeen = "";
  async function hashWork(){
    const m = /[#&]work=([\w.:-]{1,80})/.exec(location.hash || ""); if (!m) { workSeen = ""; return; }
    await booted;
    if (workSeen === m[1]) return; workSeen = m[1];
    await openWork(m[1]);
  }
  window.addEventListener("hashchange", hashWork);

  /* ================= 6. 舊畫室的作品：複製一份到作品庫 ================= */
  const OLD_STAGE_W = 366;   /* 舊畫室畫布在 390 寬的畫面上是 366 寬：筆的粗細以它為準 */
  function oldWorks(){
    return new Promise(res => {
      let r; try { r = indexedDB.open("warmth-paint"); } catch (e) { res([]); return; }
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) { /* 沒有舊資料庫：不要建一個空的 */ } };
      r.onerror = () => res([]); r.onblocked = () => res([]);
      r.onsuccess = () => {
        const db = r.result;
        try { const q = db.transaction("works").objectStore("works").getAll(); q.onsuccess = () => { res(q.result || []); db.close(); }; q.onerror = () => { res([]); db.close(); }; }
        catch (e) { res([]); db.close(); }
      };
    });
  }
  function imgSize(src){ return new Promise(res => { if (!src) { res(null); return; } const im = new Image(); im.onload = () => res(im.naturalWidth && im.naturalHeight ? [im.naturalWidth, im.naturalHeight] : null); im.onerror = () => res(null); im.src = src; }); }
  async function migrateOld(){
    if (!WB) return;
    let done = []; try { done = JSON.parse(lsGet("lumina-warmth-imported", "[]")) || []; } catch (e) { done = []; }
    const works = (await oldWorks()).filter(w => w && w.id && Array.isArray(w.strokes) && w.strokes.length && !done.includes(w.id));
    if (!works.length) return;
    const have = new Set(G.list.map(m => m.from).filter(Boolean)); let n = 0;
    works.sort((a, b) => (a.updated || 0) - (b.updated || 0));
    for (const w of works) {
      try {
        if (!have.has("warmth-paint:" + w.id)) {
          const sz = await imgSize(w.thumb), asp = sz ? sz[1] / sz[0] : 546 / OLD_STAGE_W;
          let cw = 1080, ch = Math.round(cw * asp);
          if (ch > 2000) { ch = 2000; cw = Math.round(ch / asp); }
          if (cw * ch > MAXAREA * .98) { const s = Math.sqrt(MAXAREA * .98 / (cw * ch)); cw = Math.floor(cw * s); ch = Math.floor(ch * s); }
          cw = clamp(cw, 200, 2000); ch = clamp(ch, 200, 2000);
          const dpr = cw / OLD_STAGE_W, cv = mkCanvas(cw, ch), x = cv.getContext("2d"), ink = mkCanvas(cw, ch), xi = ink.getContext("2d"), tmp = document.createElement("canvas");
          WB.paper(x, cw, ch, WB.PAPERS[w.paper] ? w.paper : "cream", dpr);
          w.strokes.forEach(s => { try { if (s && Array.isArray(s.pts) && (WB.BY[s.b] || s.b === "eraser")) WB.replay(xi, s, cw, ch, dpr, tmp); } catch (e) { /* 壞掉的一筆略過 */ } });
          x.drawImage(ink, 0, 0);
          let im = cv.toDataURL("image/webp", .9); if (im.indexOf("data:image/webp") !== 0) im = cv.toDataURL("image/jpeg", .92);
          const s = Math.min(1, 360 / Math.max(cw, ch)), tc = mkCanvas(cw * s, ch * s); tc.getContext("2d").drawImage(cv, 0, 0, tc.width, tc.height);
          const d = new Date(w.created || w.updated || Date.now()), now = Date.now();
          const meta = { id: uid(), name: "舊畫室 " + (d.getMonth() + 1) + "/" + d.getDate(), mode: "paint", kind: "illust", w: cw, h: ch, created: w.created || now, updated: w.updated || now, thumb: tc.toDataURL("image/jpeg", .82), from: "warmth-paint:" + w.id, opened: 1 };
          const L = n2 => ({ n: n2, v: 1, o: 1, m: "source-over", c: 0, k: 0, fx: null });
          const data = { v: 3, w: cw, h: ch, idx: 0, cur: 1, layers: [L("原本的畫"), L("圖層 2")], bps: [], strokes: [{ b: "hc_auto", c: "#000000", s: 1, w: 0, d: 0, u: 0, n: 1, p: [0, 0], im, dw: cw, dh: ch }], frames: [[[0], []]] };
          await STORE.save(meta, data); galleryTouch(meta); n++;
        }
        done.push(w.id); lsSet("lumina-warmth-imported", JSON.stringify(done));
      } catch (e) { console.warn("[流光畫室] 舊作品搬不過來", w.id, e); }
    }
    if (n) { if (SCREEN === "gallery") renderGallery(); else if (SCREEN === "pmhome") tbRender(); flashAny("舊畫室的 " + n + " 張作品已經放進作品庫"); }
  }

  /* ================= 開機 ================= */
  try { booted = Promise.resolve(luminaBoot()).catch(e => { console.error(e); }); }
  catch (e) { console.error(e); booted = Promise.resolve(); }
  booted.then(() => { tbBackBtn(); return migrateOld(); }).catch(e => console.warn(e)).then(hashBrush).then(hashWork).catch(e => console.warn(e));
})();
