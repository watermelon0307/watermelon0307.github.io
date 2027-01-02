/* 餘溫通話：視訊時的畫面（window.YWCallExtra；樣式 yw-call-extras.css）
   ── 只在開著鏡頭時出現，掛在通話畫面 .call 裡，不改 App 本體的元件 ──
   彈幕：TA 說的每一句從按鍵上方慢慢往上飄（外語角色原文小字＋中文），你說的在右邊。
         取代原本那一塊字幕（字幕還在，只是看不見，讀螢幕的人照樣聽得到）。設定 → 聲音與通話可以關（yw_call_danmu）。
         減少動態效果時不飄，固定顯示最近三句。
   讓 TA 看見我：自己的畫面下面一顆眼睛鍵（yw_call_see，預設開）。關掉＝鏡頭畫面與照片一張都不送給模型，
         真正的關卡在後端 ywCamFrame／ywSeeOn，這裡只管顯示與開關。TA 用的模型看不了圖片時照實說。
   留影：相機鍵拍下自己這一格 → /api/upload → /api/calls/:id/shot，隨下一句送出；同時放一張到相簿。
         照片在通話紀錄（聊天裡的通話卡片）看得到，可以刪；從這裡刪會連相簿那一張一起刪。
   TA 抓拍：開了「TA 可以抓拍」（yw_call_snap，預設關）而且看得到你時，TA 的回覆帶 [[snap]] 才會拍，拍了一定看得到、可以馬上刪。
   送禮：掛斷鍵右邊一顆，語音、視訊都有。五檔心意禮物在通話畫面上演完，這份禮物當成你這一輪說的話交給 TA。
   來源事件：yw-call-monitor.js 的 yw:call-talk（誰說了什麼）、yw:call-view（通話畫面有變）、yw:call-end。 */
(() => {
  "use strict";
  if (window.YWCallExtra) return;
  const ls = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 存不了就只有這次有效 */ } };
  function canSee() {
    try { return window.ywSeeOff !== true && localStorage.getItem("yw_call_see") !== "off"; }
    catch { return false; }
  }
  const opt = { see: canSee, snap: () => ls("yw_call_snap") === "on", danmu: () => ls("yw_call_danmu") !== "off", sub: () => { const v = ls("yw_call_sub"); return v === "zh" || v === "orig" ? v : "both"; } };
  const calm = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || ls("warmth.lowpower") === "1"; } catch { return false; } };
  const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const svg = (d, w) => '<svg aria-hidden="true" viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = {
    eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    off: '<path d="M4 4l16 16M9.6 6.2A9.6 9.6 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a16 16 0 0 1-3 3.6M6.4 7.8A15.6 15.6 0 0 0 2.5 12S6 18.2 12 18.2c1.4 0 2.7-.3 3.8-.9M10.2 10.2a2.6 2.6 0 0 0 3.6 3.6"/>',
    shutter: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.4" fill="currentColor" stroke="none"/>',
    x: '<path d="M7 7l10 10M17 7L7 17"/>',
    gift: '<path d="M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5C9.6 7.5 7.4 6.6 7.4 4.9 7.4 3.7 8.3 3 9.3 3 11 3 12 5.2 12 7.5zM12 7.5c2.4 0 4.6-.9 4.6-2.6 0-1.2-.9-1.9-1.9-1.9C13 3 12 5.2 12 7.5z"/>',
  };

  const C = { el: null, id: "", chId: "", name: "", vision: null, shots: [], busy: false, on: false };
  const camOn = () => { const K = window.ywCam; return !!(K && K.on && K.id === C.id && C.el && C.el.querySelector("video.self-view")); };
  const st = () => { try { return window.YWCall.state; } catch { return {}; } };
  const api = (p, body, method) => fetch(p, { method: method || (body ? "POST" : "GET"), headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "沒有成功，等一下再試"); return j; });

  // ---------- 一行小提示（不擋按鍵） ----------
  let tipT = 0;
  /** 名字和自己的畫面下面、對話的最上緣：不蓋到按鍵，也不蓋到剛說的話 */
  function under() {
    const v = C.el.querySelector(".yx-see"), t = C.el.querySelector(".top");
    return Math.round(Math.max(v ? v.offsetTop + v.offsetHeight : 0, C.on || !t ? 0 : t.offsetTop + t.offsetHeight, 170) + 12);
  }
  function tip(t, ms) {
    if (!C.el) return;
    let e = C.el.querySelector(".yx-tip");
    if (!e) { e = make("div", "yx-tip"); e.setAttribute("role", "status"); C.el.appendChild(e); }
    e.style.top = under() + "px";
    e.textContent = t; void e.offsetWidth; e.classList.add("in");
    clearTimeout(tipT); tipT = setTimeout(() => e.classList.remove("in"), ms || Math.max(2600, t.length * 130));
  }

  // ---------- 讓 TA 看見我 ----------
  /** 現在 TA 看不看得到：on／off（你關的）／blind（模型看不了圖片）／pause（相機被系統暫停） */
  // The model receives individual JPEG frames. Keep manual photos at
  // their original resolution even when automatic frames are smaller.
  function cameraProfile() {
    const policy = window.WarmthFluid?.policy;
    const link = navigator.connection;
    const saver = policy?.dataSaver || link?.saveData || /(^|-)2g$/.test(link?.effectiveType || "");
    const weak = link?.effectiveType === "3g" || link?.rtt >= 650 || (link?.downlink > 0 && link.downlink < 1.5);
    return {
      fps: saver || policy?.lowQuality || policy?.lowMemory ? 15 : weak ? 20 : 24,
      edge: saver ? 320 : weak ? 384 : 512,
      quality: saver ? 0.48 : weak ? 0.54 : 0.6
    };
  }

  // Own only this previously authorized track. Never reacquire a camera
  // to change quality, or while restoring a minimized call.
  function watchCamera(camera, render, initialRate) {
    const {track} = camera;
    let closed = false, disabled = false, busy = false, applied = initialRate;
    const current = () => !closed && window.ywCam === camera && track.readyState !== "ended";
    async function adjust() {
      if (!current() || busy || camera.suspended || !track.applyConstraints) return;
      const fps = cameraProfile().fps;
      if (fps === applied) return;
      busy = true;
      applied = fps;
      try {
        await track.applyConstraints({...track.getConstraints?.(), frameRate:{ideal:fps}});
      } catch { /* Keeping the working preview is preferable to asking for a new stream. */ }
      finally {
        busy = false;
        if (current() && cameraProfile().fps !== applied) adjust();
      }
    }
    function sync() {
      if (!current()) return;
      const hidden = !!(document.hidden || window.YWCall?.viewHidden);
      if (camera.suspended !== hidden) {
        camera.suspended = hidden;
        camera.revision++;
        try {
          if (hidden && track.enabled !== false) { track.enabled = false; disabled = true; }
          else if (!hidden && disabled) { track.enabled = true; disabled = false; }
        } catch { /* The visibility gate still prevents model frames. */ }
        render();
      }
      if (!hidden) adjust();
    }
    function permission(e) {
      if (current() && (!e.key || e.key === "yw_call_see")) { camera.revision++; paint(); }
    }
    document.addEventListener("yw:call-visibility", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("warmth:fluid", sync);
    window.addEventListener("storage", permission);
    sync();
    return () => {
      closed = true;
      document.removeEventListener("yw:call-visibility", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("warmth:fluid", sync);
      window.removeEventListener("storage", permission);
    };
  }

  function sight() {
    if (!opt.see()) return "off";
    if (C.vision === false) return "blind";
    const v = C.el && C.el.querySelector("video.self-view");
    return v?.hasAttribute("data-paused") || window.ywCam?.suspended ? "pause" : "on";
  }
  const SEE = { on: ["TA 看得到", "TA 看得到你。點一下關掉，之後一張畫面都不會傳"], off: ["TA 看不到", "TA 看不到你，沒有傳任何畫面。點一下打開"], blind: ["TA 看不到", "TA 用的模型看不了圖片，所以看不到你。點一下看說明"], pause: ["畫面暫停", "相機被系統暫停了，TA 現在看不到你"] };
  function askVision() {
    const id = C.chId; if (!id) return;
    api("/api/characters/" + encodeURIComponent(id) + "/sees").then((r) => { if (C.chId === id) { C.vision = r.vision !== false; paint(); if (C.shots.length) tray(); } }, () => { /* 問不到就照開關顯示 */ });
  }
  function toggleSee() {
    const now = sight();
    if (now === "blind" && !C.blindTold) {
      C.blindTold = true;
      tip("TA 用的 AI 模型看不了圖片，所以看不到你的畫面。到「我的 → 連線與服務 → AI 設定」換一個看得懂圖片的模型就可以", 6000); return;
    }
    const on = !opt.see(); C.blindTold = false;
    if (window.ywCam) window.ywCam.revision++;
    put("yw_call_see", on ? null : "off"); window.ywSeeOff = !on && ls("yw_call_see") !== "off"; paint();   // 空間滿了存不下：這次先記在記憶體，關了就一定不傳
    if (on && !canSee()) { tip("無法確認分享設定，鏡頭畫面和照片仍不會傳給 AI。", 4200); return; }
    tip(on ? "TA 看得到你了：每次輪到 TA 說話，會傳一張當下的畫面給 TA 用的 AI 模型" : "關掉了：鏡頭只有你自己看得到，不會傳任何畫面", 4200);
  }

  // ---------- 留影 ----------
  const SEND_MAX = 4;   // 跟後端一次送給模型的張數一樣（OJ 的 ywSh.slice(-4)）：每一張都真的給 TA 看到
  function grab() {
    const v = C.el && C.el.querySelector("video.self-view");
    if (away() || window.ywCam?.suspended || window.ywCam?.track?.enabled === false ||
        !v || !v.videoWidth || v.readyState < 2 || v.hasAttribute("data-paused")) return Promise.reject(new Error("現在沒有畫面可以拍"));
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = make("canvas");
    c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
    const x = c.getContext("2d"); if (!x) return Promise.reject(new Error("這台裝置拍不了照片"));
    x.drawImage(v, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("照片沒有存成功"))), "image/jpeg", .88));
  }
  function album() {
    if (window.WarmthAlbum) return Promise.resolve(window.WarmthAlbum);
    return album.p || (album.p = new Promise((ok, no) => {
      const s = make("script"); s.src = new URL("os/album-store.js", document.baseURI).href;
      s.onload = () => ok(window.WarmthAlbum); s.onerror = () => { album.p = null; no(new Error("相簿沒有打開")); };
      document.head.appendChild(s);
    }));
  }
  const toAlbum = (s, who) => album().then((A) => A.add(s.blob, { at: Date.now(), kind: ["chat"], src: "chat", origin: "chat:" + s.url, ai: false, chars: who.chId ? [{ id: who.chId, name: who.name }] : [], name: s.by === "char" ? who.name + " 在視訊時幫我拍的" : "和 " + who.name + " 視訊時拍的", note: "通話留影" }));
  /** 相簿那一張也刪掉（不管是這次拍的還是以前的） */
  async function offAlbum(url,current=()=>true) {
    const A=await album();
    if (!current()) throw Error('profile_changed');
    const rows=await A.all();
    if (!current()) throw Error('profile_changed');
    const ids=rows.filter(p=>p.origin==="chat:"+url).map(p=>p.id);
    if (!ids.length)return 0;
    await A.trash(ids);
    if (!current()) throw Error('profile_changed');
    return A.destroy(ids);
  }
  /** 滿了：寫在照片旁邊那一行，不用浮在上面的提示（矮的螢幕會蓋住拿掉照片的 ✕） */
  function full() {
    const t = "一次最多給 TA 看 " + SEND_MAX + " 張。先說一句話送出去，或拿掉一張再拍", n = C.el && C.el.querySelector(".yx-tray p");
    if (!n) return tip(t);
    n.setAttribute("role", "status"); n.textContent = t; n.classList.remove("say"); void n.offsetWidth; n.classList.add("say"); layout();
  }
  async function shoot(by) {
    if (C.busy || !C.id) return null;
    if (by === "user" && C.shots.length >= SEND_MAX) { full(); return null; }
    C.busy = true; paint();
    const id = C.id, who = { chId: C.chId, name: C.name || "TA" };
    try {
      if (!camOn()) throw new Error("先打開鏡頭才能拍");
      const blob = await grab();
      flash();
      const f = new FormData(); f.append("file", new File([blob], "call.jpg", { type: "image/jpeg" }));
      const r = await fetch("/api/upload", { method: "POST", body: f }), j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || "照片沒有存成功");
      await api("/api/calls/" + encodeURIComponent(id) + "/shot", { url: j.url, by });
      const s = { url: j.url, by, blob, src: URL.createObjectURL(blob), callId: id };
      toAlbum(s, who).then((ok) => { if (!ok) throw 0; }).catch(() => tip("照片留在這通電話裡了，但沒有放進相簿（可能是空間不夠）"));
      return s;
    } catch (e) {
      if (by === "user") tip(e && e.message || "沒有拍成功，再按一次");
      return null;
    } finally { C.busy = false; paint(); }
  }
  function flash() {
    const v = C.el && C.el.querySelector("video.self-view"); if (!v) return;
    const f = make("div", "yx-flash"); C.el.appendChild(f);
    Object.assign(f.style, { left: v.offsetLeft + "px", top: v.offsetTop + "px", width: v.offsetWidth + "px", height: v.offsetHeight + "px" });
    setTimeout(() => f.remove(), 420);
  }
  async function snapMine() {
    const s = await shoot("user"); if (!s) return;
    if (C.id !== s.callId) { URL.revokeObjectURL(s.src); return; }
    if (!C.shots.some((x) => x.url === s.url)) C.shots.push(s); tray(true);
  }
  function drop(s) {
    return api("/api/calls/" + encodeURIComponent(s.callId) + "/shot/delete", { url: s.url }).then(() => { offAlbum(s.url).catch(() => tip("這通的紀錄刪掉了；相簿那張沒有刪成功，到相簿再刪一次")); free(s); });
  }
  /** 通話縮小再回來、或重新整理：拍了還沒送出去的照片再擺出來。不擺的話，它會在你看不到的時候跟著下一句送出去 */
  function waiting() {
    const id = C.id;
    api("/api/calls/" + encodeURIComponent(id)).then((c) => {
      if (C.id !== id || !C.el || !c || c.status !== "active") return;
      const had = new Set(C.shots.map((s) => s.url)), more = (Array.isArray(c.shots) ? c.shots : []).filter((x) => x.st === "wait" && x.by === "user" && !had.has(x.url));
      if (!more.length) return;
      C.shots = more.map((x) => ({ url: x.url, by: "user", src: x.url, callId: id })).concat(C.shots); if (C.vision === null) askVision(); tray();
    }, () => { /* 讀不到就照舊 */ });
  }
  const free = (s) => { if (/^blob:/.test(s.src)) URL.revokeObjectURL(s.src); };
  /** 還沒送出去的照片：疊在按鍵上方，可以拿掉 */
  function tray(fresh) {
    if (!C.el) return;
    const host = C.el.querySelector(".ctrls"); if (!host) return;
    let e = host.querySelector(".yx-tray");
    const l = C.shots;
    if (!l.length) { if (e) e.remove(); layout(); return; }
    if (!e) { e = make("div", "yx-tray"); host.appendChild(e); }
    const see = sight() === "on" || sight() === "pause";
    e.innerHTML = '<div class="yx-pics">' + l.map((s, i) => '<span class="yx-pic' + (fresh && i === l.length - 1 ? " new" : "") + '"><img alt="剛拍的照片" src="' + s.src + '"><button type="button" data-yx="drop" data-i="' + i + '" aria-label="不要這張，刪掉">' + svg(I.x, 14) + "</button></span>").join("") + "</div>" +
      "<p>" + (see ? "跟下一句一起給 TA 看" : sight() === "blind" ? "TA 的模型看不了圖片，照片留給你自己" : "只留給你自己，TA 看不到") + "</p>";
    layout();
  }
  /** TA 幫你拍了一張：一定看得到，可以馬上刪 */
  async function snapByTa() {
    if (!opt.see() || !opt.snap() || !camOn()) return;
    const s = await shoot("char"); if (!s || C.id !== s.callId || !C.el) { if (s) URL.revokeObjectURL(s.src); return; }
    C.el.querySelectorAll(".yx-snap").forEach((n) => n.remove());
    const e = make("div", "yx-snap", '<img alt="TA 幫你拍的照片"><div><b></b><p>放進相簿和這通的紀錄了</p><span><button type="button" data-k="del">刪掉</button><button type="button" data-k="ok">留著</button></span></div>');
    e.setAttribute("role", "status"); e.querySelector("img").src = s.src; e.querySelector("b").textContent = (C.name || "TA") + " 幫你拍了一張";
    const close = () => { clearTimeout(t); e.classList.remove("in"); setTimeout(() => { e.remove(); URL.revokeObjectURL(s.src); }, 320); };
    let t = setTimeout(close, 9000);
    e.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.k === "ok") return close();
      clearTimeout(t); b.disabled = true;
      drop(s).then(() => { e.remove(); tip("刪掉了，相簿和紀錄裡都沒有了"); }, (er) => { b.disabled = false; tip(er.message); t = setTimeout(close, 6000); });
    });
    const old = C.el.querySelector(".yx-tip"); if (old) old.classList.remove("in");
    e.style.top = under() + "px";
    C.el.appendChild(e); void e.offsetWidth; e.classList.add("in");
  }

  // ---------- 送禮（心意禮物；畫面與底板在 yw-gifts-live.js，按了才載） ----------
  function gifts() {
    if (window.YWGifts) return Promise.resolve(window.YWGifts);
    return gifts.p || (gifts.p = new Promise((ok, no) => {
      const s = make("script"); s.src = new URL("yw-gifts-live.js", document.baseURI).href;
      s.onload = () => ok(window.YWGifts); s.onerror = () => { gifts.p = null; s.remove(); no(new Error("禮物沒有載入，網路好一點再試一次")); };
      document.head.appendChild(s);
    }));
  }
  const told = new Set();   // 已經交給 TA 的禮物：重送拿到同一份結果時不說第二次；第一次沒收到回覆的，這次補說
  function give() {
    const id = C.id, chId = C.chId, name = C.name || "TA"; if (!id || !chId) return;
    gifts().then((G) => {
      if (C.id !== id || !C.el) return;
      G.sheet({ host: C.el, dark: true, name, characterId: chId, callId: id, onSent: (r) => { if (C.id === id && r.say && !told.has(r.entry.id)) { told.add(r.entry.id); window.YWCall.gift(r.say); } } });
    }, (e) => tip(e.message));
  }

  // ---------- 彈幕 ----------
  // 每一句是一顆泡泡，從最下面出來，慢慢往上飄；新的一句把舊的往上推，不會疊在一起。只動 transform／opacity。
  const D = { box: null, list: [], raf: 0, last: 0, now: null };
  const SPEED = 13, GAP = 9;            // 每秒往上幾 px；兩顆之間留多少
  function say(o) {
    if (!D.box || !o || !(o.text || o.sub)) return null;
    const b = make("div", "yx-b " + (o.me ? "me" : "ta"));
    if (o.orig) { const s = make("small"); s.textContent = o.orig; if (o.lang) s.lang = o.lang; b.appendChild(s); }
    if (o.mood && o.mood !== D.mood) { const m = make("i"); m.textContent = o.mood; b.appendChild(m); }   // 情緒換了才標，連著同一種不重複
    if (!o.me) D.mood = o.mood || "";
    const p = make("span"); p.textContent = o.text || o.sub; b.appendChild(p);
    D.box.appendChild(b);
    const B = { el: b, y: -14, h: b.offsetHeight, a: 0, me: !!o.me, it: o.it || null };
    D.list.push(B); if (D.list.length > 12) D.list.shift().el.remove();
    run(); return B;
  }
  const away = () => document.hidden || !!(window.YWCall && window.YWCall.viewHidden);   // 通話縮小、切到別的 App：不動
  function run() { if (!D.raf && D.box && !away()) { D.last = 0; D.raf = requestAnimationFrame(step); } }
  function step(t) {
    D.raf = 0;
    if (!D.box || !D.box.isConnected || away()) return;
    const dt = Math.min(.05, D.last ? (t - D.last) / 1000 : .016), H = D.box.clientHeight || 1, still = calm(); D.last = t;
    let floor = 0;
    if (still) {
      while (D.list.length > 3) D.list.shift().el.remove();
      for (let i = D.list.length - 1; i >= 0; i--) { const b = D.list[i]; b.y = floor; b.a = 1; floor += b.h + GAP; paintB(b); }
      return;
    }
    for (let i = D.list.length - 1; i >= 0; i--) {
      const b = D.list[i], want = i === D.list.length - 1 ? 0 : floor;
      b.y += (b.y < want ? Math.max(SPEED, (want - b.y) * 9) : SPEED) * dt;   // 被推的時候快一點補上去，平常慢慢飄
      if (b.y < want - 60) b.y = want - 60;
      b.a = Math.min(1, b.a + dt * 4);
      floor = b.y + b.h + GAP;
      paintB(b, Math.max(0, Math.min(1, (H - b.y - b.h * .5) / (H * .34))));
    }
    while (D.list.length && D.list[0].y > H + 10) D.list.shift().el.remove();
    if (D.list.length) D.raf = requestAnimationFrame(step);
  }
  const paintB = (b, top) => { b.el.style.transform = "translate3d(0," + (-b.y).toFixed(1) + "px,0)"; b.el.style.opacity = String(Math.min(b.a, top == null ? 1 : top).toFixed(3)); };
  /** 外語角色：中文可能晚一點才到，到了就補進同一顆泡泡 */
  function lines(it) {
    const m = opt.sub(), abroad = it.sub != null || it.nl;
    if (!abroad || m === "orig") return { text: it.text };
    if (it.sub) return { text: it.sub, orig: m === "both" ? it.text : "" };
    return m === "both" || it.sub === "" ? { text: it.text } : { text: "" };
  }
  function subs() {
    D.list.forEach((b) => {
      if (!b.it || b.sub === b.it.sub) return;
      const l = lines(b.it); if (!l.text) return;
      b.sub = b.it.sub;
      let s = b.el.querySelector("small");
      if (l.orig && !s) { s = make("small"); b.el.insertBefore(s, b.el.firstChild); }
      if (s) { s.textContent = l.orig || ""; if (!l.orig) s.remove(); }
      b.el.querySelector("span").textContent = l.text; b.h = b.el.offsetHeight;
    });
    if (calm()) run();
  }
  function onTalk(e) {
    const d = e.detail || {}; if (d.id !== C.id) return;
    if (d.who === "user" && C.shots.length) { C.shots.forEach((s) => setTimeout(() => free(s), 4000)); C.shots = []; tray(); }   // 後端已經把等著的照片附在這一句上了
    if (!C.on) { if (d.who === "char" && d.it) D.now = { it: d.it, at: Date.now() }; else if (d.who === "user") D.now = null; return; }
    if (d.who === "snap") { snapByTa(); return; }
    if (d.who === "user") {
      if (d.text) say({ me: true, text: d.text }); return;
    }
    if (!opt.danmu()) return;
    if (d.who === "sub") { const p = D.wait; if (p && lines(p).text) { D.wait = null; say(Object.assign({ it: p, mood: p.mood }, lines(p))); } subs(); return; }
    if (d.who === "char" && d.it) {
      const l = lines(d.it);
      if (!l.text) { D.wait = d.it; return; }   // 只看中文、中文還沒到：等一下
      const b = say(Object.assign({ it: d.it, mood: d.it.mood }, l)); if (b) b.sub = d.it.sub;
    }
  }

  // ---------- 掛上去、收起來 ----------
  /** 鏡頭剛開：TA 剛說的那一句（例如接起來的第一句）也放上來，不會漏掉 */
  function catchUp() {
    const n = D.now; D.now = null;
    if (!n || !D.box || Date.now() - n.at > 12000) return;
    const l = lines(n.it), b = l.text && say(Object.assign({ it: n.it, mood: n.it.mood }, l)); if (b) b.sub = n.it.sub;
  }
  function layout() {
    const el = C.el, dm = el && el.querySelector(".yx-dm"); if (!dm) return;
    const ctr = el.querySelector(".ctrls"), top = el.querySelector(".top"), tr = el.querySelector(".yx-tray"), v = el.querySelector(".yx-see");
    const H = el.clientHeight, from = ctr ? ctr.offsetTop : H, big = el.classList.contains("ycl") || el.classList.contains("ywa-on");
    const head = big ? Math.max(H * .34, v ? v.offsetTop + v.offsetHeight + 12 : 0) : top ? top.offsetTop + top.offsetHeight + 8 : H * .3;
    dm.style.bottom = Math.round(H - from + 14 + (tr ? tr.offsetHeight + 6 : 0)) + "px";
    dm.style.top = Math.round(Math.min(head, from - 150)) + "px";
    if (calm()) run();
  }
  const KEY = '<button type="button" class="cbtn yx-cam" data-yx="shot"><span class="c">' + svg(I.shutter, 28) + "</span><em>拍一張</em></button>";
  const SHARE = '<button type="button" class="cbtn yx-screen" data-yx="screen"><span class="c">' +
    svg('<rect x="3" y="4" width="18" height="13" rx="3"/><path d="M8 21h8M12 17v4M9 11l3-3 3 3M12 8v6"/>',26) +
    '</span><em>分享畫面</em></button>';
  async function shareScreen() {
    const callId=C.id, characterId=C.chId;
    if (!callId || !characterId || !window.YWNative?.screen) return;
    try {
      const screen=await window.YWNative.screen();
      if (C.id!==callId || C.chId!==characterId) return;
      if (screen.callShare?.(callId)) {
        if (screen.callShare(callId)==="live") await screen.stop("user");
        else screen.cancelCallShare(callId);
        return;
      }
      if (window.YWCall?.state?.sharing) return tip("請先停止通話設定中的畫面分享。");
      if (window.YWCall?.state?.realtime) return tip("即時語音請從通話設定分享單張畫面。");
      const model=await api("/api/characters/"+encodeURIComponent(characterId)+"/sees");
      if (C.id!==callId || C.chId!==characterId) return;
      if (!model.vision || model.mock || model.error) return tip("目前的通話模型無法讀圖，請先選擇支援圖片的模型。");
      if (!screen.callShare) return tip("請重新載入餘溫後再試。");
      const target=window.WarmthCallContext?.display?.(callId,characterId);
      if (!target) return tip("目前無法確認圖片接收端，請檢查通話和模型設定。");
      await screen.openShare({callId,characterId,target,name:C.name||"TA"});
    } catch (error) { if (C.id===callId) tip(error.message || "無法分享畫面"); }
  }
  const GIVE = '<button type="button" class="cbtn yx-give" data-yx="gift" aria-label="送 TA 一份禮物"><span class="c">' + svg(I.gift, 26) + "</span><em>送禮</em></button>";
  function paint() {
    const el = C.el; if (!el) return;
    const on = camOn();
    if (on !== C.on) {
      C.on = on; el.classList.toggle("yx-video", on);
      if (on) { askVision(); }
      else { el.querySelectorAll(".yx-see,.yx-dm,.yx-snap,.yx-flash").forEach((n) => n.remove()); D.box = null; D.list = []; }
    }
    // 掛斷那一排：左邊是相機鍵（鏡頭沒開就空著，掛斷鍵不會跑掉）
    const rows = el.querySelectorAll(".ctrls>.row3"), row = rows[rows.length - 1];
    if (row && row.querySelector(".red") && rows.length > 1 && !row.querySelector(".yx-cam")) row.insertAdjacentHTML("beforeend", KEY + GIVE + (window.YWNative?.screen ? SHARE : ""));
    const share=el.querySelector(".yx-screen");
    if (share) {
      const sharing=window.YWScreen?.callShare?.(C.id);
      share.hidden=on && !sharing;
      share.setAttribute("aria-pressed",String(!!sharing));
      const label=sharing==="once"?"取消附圖":sharing?"停止分享":"分享畫面";
      if (share.querySelector("em").textContent!==label) share.querySelector("em").textContent=label;
      share.setAttribute("aria-label",sharing==="once"?"取消附在下一句的畫面":share.querySelector("em").textContent);
    }
    const cam = el.querySelector(".yx-cam");
    if (cam) { cam.classList.toggle("none", !on || !!share && !share.hidden); cam.disabled = !on || C.busy || !!share && !share.hidden; cam.setAttribute("aria-label", "拍下自己這一格，隨下一句送出"); }
    el.classList.toggle("yx-danmu", on && opt.danmu());
    if (!on) return;
    let s = el.querySelector(".yx-see");
    if (!s) { s = make("button", "yx-see"); s.type = "button"; s.dataset.yx = "see"; el.appendChild(s); }
    const k = sight(), t = SEE[k];
    if (s.dataset.s !== k) {
      s.dataset.s = k; s.innerHTML = svg(k === "on" ? I.eye : I.off, 16) + "<span>" + t[0] + "</span>";
      s.setAttribute("aria-label", t[1]); s.setAttribute("aria-pressed", String(k !== "off"));
      el.dataset.yxSee = k; if (C.shots.length) tray();
    }
    if (opt.danmu() && !D.box) { D.box = make("div", "yx-dm"); D.box.setAttribute("aria-hidden", "true"); el.appendChild(D.box); }
    if (!opt.danmu() && D.box) { D.box.remove(); D.box = null; D.list = []; }
    layout(); catchUp();
  }
  function onClick(e) {
    const b = e.target.closest && e.target.closest("[data-yx]"); if (!b || !C.el || !C.el.contains(b)) return;
    const a = b.dataset.yx;
    if (a === "see") toggleSee();
    else if (a === "screen") shareScreen();
    else if (a === "shot") snapMine();
    else if (a === "gift") give();
    else if (a === "drop") {
      const s = C.shots[+b.dataset.i]; if (!s) return;
      b.disabled = true;
      drop(s).then(() => { C.shots = C.shots.filter((x) => x !== s); tray(); }, (er) => { b.disabled = false; tip(er.message); });
    }
  }
  let ro = null, mo = null;
  function view() {
    const el = window.YWCall && window.YWCall.viewNode, s = st();
    if (!el || !s.id) return;
    if (C.el !== el || C.id !== s.id) {
      reset();
      C.el = el; C.id = s.id; C.on = false;
      if (window.ResizeObserver) { ro = new ResizeObserver(() => layout()); ro.observe(el); }
      // 鏡頭開關、系統暫停：自己的畫面出現、不見、變成暫停
      mo = new MutationObserver((l) => { if (l.some((m) => m.type === "attributes" ? m.target.matches && m.target.matches("video.self-view") : [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1 && (/self-view|row3|typebox|ctrls|subs/.test(n.className))))) paint(); });
      mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-paused"] });
      el.addEventListener("click", onClick);
      waiting();
    }
    if (s.charId && s.charId !== C.chId) { C.chId = s.charId; C.vision = null; if (C.on) askVision(); }
    const h = el.querySelector(".top h2"); if (h && h.textContent !== "…") C.name = h.textContent;
    paint();
  }
  function reset() {
    if (ro) ro.disconnect(); if (mo) mo.disconnect(); ro = mo = null;
    cancelAnimationFrame(D.raf); D.raf = 0; D.list = []; D.box = null; D.wait = D.now = null; D.mood = "";
    if (C.el) {
      if (window.YWGifts && C.el.querySelector(".ywgs,.ywg")) window.YWGifts.halt();
      C.el.removeEventListener("click", onClick);
      C.el.querySelectorAll(".yx-see,.yx-dm,.yx-tray,.yx-snap,.yx-tip,.yx-flash,.yx-cam,.yx-give,.yx-screen,.ywgs,.ywg").forEach((n) => n.remove());
      C.el.classList.remove("yx-video", "yx-danmu");
    }
    C.shots.forEach(free);
    Object.assign(C, { el: null, id: "", chId: "", name: "", vision: null, shots: [], busy: false, on: false, blindTold: false });
  }
  window.addEventListener("yw:screen",e=>{
    if (!C.el || !e.detail) return;
    if (e.detail.type==="sharing") paint();
    if (e.detail.type==="glance" && e.detail.skipped==="risk" && window.YWScreen?.callShare?.(C.id))
      tip("這次沒有附圖，可能有敏感資訊或無法辨識。");
  });
  document.addEventListener("yw:call-view", view);
  document.addEventListener("yw:call-visibility", run);
  document.addEventListener("yw:call-talk", onTalk);
  document.addEventListener("yw:call-end", reset);
  document.addEventListener("visibilitychange", run);
  window.addEventListener("storage", (e) => { if (C.el && (!e.key || /yw_call_(see|snap|danmu|sub)$/.test(e.key))) paint(); });
  window.YWCallExtra = { cameraProfile, watchCamera, canSee, get state() { return { id: C.id, on: C.on, sight: C.on ? sight() : "", shots: C.shots.length, bubbles: D.list.map((b) => ({ me: b.me, t: b.el.innerText, y: b.y })) }; }, view, tip, forget: offAlbum };
  view();
})();
