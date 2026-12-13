/* 通話浮窗（window.WarmthCallPill）· 外殼（最上層視窗）
   通話中按「縮小」（或回桌面）離開通話畫面：電話不會掛，畫面上浮著一條小窗——頭像、名字、TA 剛說的那一句、綠色的通話時間。
   - 點一下回到通話；右邊的紅色鍵直接掛斷；上下拖可以挪位置（記在 warmth.callpill.y）。
   - 哪一通：看網址（#/call/<id>，通話畫面藏在後面時網址還留著）；每 1.5 秒問一次 GET /api/calls/:id（App 內建的後端，不連外），
     結束、未接、被掛斷就收起來，並把藏在後面的通話畫面帶回首頁。
   - 只管「已經接通」的電話；響鈴中的來電是靈動島（os/island.js）的事。
   - 聊天室（os/chat-call.js）會問 current()：已經在講就不撥第二通。 */
(function () {
  "use strict";
  if (window.WarmthCallPill || window.top !== window) return;
  const CALL_RE = /^#\/call\/([^/?#]+)/;
  const KEY = "warmth.callpill.y";
  const html = document.documentElement;
  const OS = () => window.WarmthOS || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => (n < 10 ? "0" : "") + n;
  const mmss = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(s % 60); };
  // 逐字稿的一句：拿掉控制用的 [[…]]、括號裡的動作，只留說出口的話
  const said = (t) => String(t || "").replace(/\[\[[^\]]*\]\]/g, "").replace(/[（(][^）)]{0,40}[）)]/g, "").replace(/\s{2,}/g, " ").trim();

  let cur = null;      // { id, characterId, status, startedAt, name, avatar, last, lastWho }
  let el = null, pollT = 0, tickT = 0, chars = {};

  function css() {
    if (document.getElementById("wos-callpill-css")) return;
    const st = document.createElement("style");
    st.id = "wos-callpill-css";
    st.textContent = `
#wos-callpill{position:fixed;z-index:10012;left:50%;top:calc(env(safe-area-inset-top,0px) + 74px);width:min(calc(100vw - 24px),372px);height:60px;margin:0;padding:0 8px 0 10px;box-sizing:border-box;display:flex;align-items:center;gap:10px;border-radius:30px;color:#F4F7FC;background:rgba(17,23,37,.9);-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5);box-shadow:0 18px 40px -18px rgba(6,10,22,.75),inset 0 0 0 1px rgba(255,255,255,.1);font:500 14px/1.3 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",system-ui,sans-serif;transform:translate(-50%,0);touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;animation:wcpin .42s cubic-bezier(.2,.9,.25,1.1) both}
#wos-callpill[hidden]{display:none}
#wos-callpill.drag{transition:none;cursor:grabbing}
#wos-callpill .go{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:10px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
#wos-callpill .av{flex:none;width:40px;height:40px;border-radius:50%;object-fit:cover;background:linear-gradient(140deg,#6F86C6,#5AA3C8);display:grid;place-items:center;font-size:17px;font-weight:700;color:#fff;box-shadow:0 0 0 2px rgba(52,194,123,.55)}
#wos-callpill .tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
#wos-callpill .tx b{font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wos-callpill .tx small{font-size:12.5px;color:rgba(232,237,246,.72);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wos-callpill .tm{flex:none;display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;color:#4CD98C}
#wos-callpill .tm i{width:7px;height:7px;border-radius:50%;background:#4CD98C;animation:wcpdot 1.6s ease-in-out infinite}
#wos-callpill .end{flex:none;width:44px;height:44px;border:0;border-radius:50%;display:grid;place-items:center;color:#fff;background:#E5484D;cursor:pointer;transition:transform .18s}
#wos-callpill .end:active{transform:scale(.92)}
#wos-callpill .end svg{width:20px;height:20px}
#wos-callpill .go:focus-visible,#wos-callpill .end:focus-visible{outline:2px solid #9FCAFF;outline-offset:2px;border-radius:26px}
html:not(.wos-on) #wos-callpill,html.wos-dreaming #wos-callpill{display:none}
@keyframes wcpin{from{opacity:0;transform:translate(-50%,-14px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes wcpdot{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){#wos-callpill,#wos-callpill .tm i{animation:none}}`;
    document.head.appendChild(st);
  }

  function build() {
    if (el) return el;
    css();
    el = document.createElement("div");
    el.id = "wos-callpill";
    el.hidden = true;
    el.setAttribute("role", "group");
    el.innerHTML = '<button type="button" class="go"><span class="av" aria-hidden="true"></span><span class="tx"><b></b><small></small></span><span class="tm"><i aria-hidden="true"></i><span></span></span></button>' +
      '<button type="button" class="end" aria-label="掛斷"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 14.2c4.9-4.3 12.1-4.3 17 0l-1.7 2.6-3.4-1.3v-2.3a9 9 0 0 0-6.8 0v2.3l-3.4 1.3z"/></svg></button>';
    document.body.appendChild(el);
    placeY(readY());
    // 點一下回通話；上下拖超過 6px 算挪位置（放開後那一下不算點）
    let d = null, moved = false;
    el.addEventListener("pointerdown", (e) => { if (e.button) return; d = { y: e.clientY, top: el.getBoundingClientRect().top, id: e.pointerId }; moved = false; });
    el.addEventListener("pointermove", (e) => {
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y;
      if (!moved && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; el.classList.add("drag"); try { el.setPointerCapture(d.id); } catch { /* 略過 */ } }
      placeY(d.top + dy);
    });
    const up = (e) => { if (!d || (e && e.pointerId !== d.id)) return; d = null; if (moved) { el.classList.remove("drag"); try { localStorage.setItem(KEY, String(Math.round(el.getBoundingClientRect().top))); } catch { /* 略過 */ } setTimeout(() => { moved = false; }, 0); } };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("click", (e) => {
      if (moved) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.target.closest(".end")) { hangup(); return; }
      if (e.target.closest(".go")) open();
    }, true);
    window.addEventListener("resize", () => placeY(el.getBoundingClientRect().top));
    return el;
  }
  function readY() { try { const v = Number(localStorage.getItem(KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; } }
  function placeY(y) {
    if (!el) return;
    if (y == null) { el.style.top = ""; return; }
    const max = Math.max(60, window.innerHeight - 60 - 24);
    el.style.top = Math.max(8, Math.min(max, y)) + "px";
  }

  function paint() {
    if (!cur || cur.status !== "active") { if (el) el.hidden = true; clearInterval(tickT); tickT = 0; return; }
    build();
    const nm = cur.name || "TA", av = el.querySelector(".av");
    if (cur.avatar) { if (av.tagName !== "IMG" || av.getAttribute("src") !== cur.avatar) { const im = document.createElement("img"); im.className = "av"; im.alt = ""; im.src = cur.avatar; av.replaceWith(im); } }
    else { if (av.tagName === "IMG") { const sp = document.createElement("span"); sp.className = "av"; sp.setAttribute("aria-hidden", "true"); av.replaceWith(sp); } el.querySelector(".av").textContent = Array.from(nm)[0] || ""; }
    el.querySelector(".tx b").textContent = nm;
    el.querySelector(".tx small").textContent = cur.last ? (cur.lastWho === "user" ? "你：" : "") + cur.last : "通話中";
    tick();
    el.querySelector(".go").setAttribute("aria-label", "和 " + nm + " 通話中，" + (cur.last ? "剛說：" + cur.last + "。" : "") + "點一下回到通話");
    el.querySelector(".end").setAttribute("aria-label", "掛斷和 " + nm + " 的電話");
    el.hidden = false;
    if (!tickT) tickT = setInterval(tick, 1000);
  }
  function tick() { if (el && cur && cur.startedAt) el.querySelector(".tm span").textContent = mmss((Date.now() - cur.startedAt) / 1000); }

  async function charOf(id) {
    if (!id) return null;
    if (chars[id]) return chars[id];
    try { const r = await window.fetch("/api/characters/" + encodeURIComponent(id), { cache: "no-store" }); if (r.ok) { const c = await r.json(); chars[id] = { name: String(c.name || ""), avatar: typeof c.avatar === "string" ? c.avatar : "" }; } } catch { /* 下次再問 */ }
    return chars[id] || null;
  }
  function drop() {
    const was = cur;
    cur = null; clearTimeout(pollT); pollT = 0; paint();
    const O = OS();
    // 通話畫面還藏在後面（網址還是那一通）：帶它回首頁，免得之後又被打開
    if (was && O && !O.legacy && O.legacyHome && location.hash.indexOf(was.id) >= 0) O.legacyHome();
  }
  async function poll() {
    clearTimeout(pollT); pollT = 0;
    if (!cur) return;
    const id = cur.id;
    try {
      const r = await window.fetch("/api/calls/" + encodeURIComponent(id), { cache: "no-store" });
      if (!cur || cur.id !== id) return;
      if (r.status === 404) { drop(); return; }
      if (r.ok) {
        const c = await r.json();
        if (!cur || cur.id !== id) return;
        cur.status = String(c.status || "");
        if (cur.status !== "active" && cur.status !== "ringing") { drop(); return; }
        cur.characterId = c.characterId || cur.characterId;
        cur.startedAt = Number(c.startedAt) || cur.startedAt || 0;
        const tr = Array.isArray(c.transcript) ? c.transcript : [];
        for (let i = tr.length - 1; i >= 0; i--) { const t = said(tr[i] && tr[i].text); if (t) { cur.last = t; cur.lastWho = tr[i].who; break; } }
        const ch = await charOf(cur.characterId);
        if (!cur || cur.id !== id) return;
        if (ch) { cur.name = ch.name; cur.avatar = ch.avatar; }
      }
    } catch { /* 下次再問 */ }
    paint();
    if (cur) pollT = setTimeout(poll, 1500);
  }
  function track(id) {
    id = String(id || "");
    if (!id) return;
    if (cur && cur.id === id) { if (!pollT) poll(); return; }
    cur = { id, characterId: "", status: "", startedAt: 0, name: "", avatar: "", last: "", lastWho: "" };
    poll();
  }
  function watch() {
    const m = CALL_RE.exec(location.hash);
    if (m) { let id = m[1]; try { id = decodeURIComponent(id); } catch { /* 原樣 */ } if (cur) cur.away = false; track(id); return; }
    // 網址離開了通話（多半是在通話畫面按了掛斷）：馬上問一次，不等下一輪
    if (cur && !cur.away) { cur.away = true; poll(); }
  }

  function open() { const O = OS(); if (cur && O) O.openApp("#/call/" + encodeURIComponent(cur.id)); }
  function hangup() {
    if (!cur) return;
    const id = cur.id;
    try { navigator.vibrate && navigator.vibrate(12); } catch { /* 略過 */ }
    // 通話畫面還在後面：按它自己的掛斷（麥克風、聲音、鈴聲它會收好）；不在了才直接跟後端說結束
    const b = location.hash.indexOf(id) >= 0 ? [...document.querySelectorAll("#root .call button")].find((x) => /掛斷/.test(x.textContent || "")) : null;
    if (b) b.click();
    else window.fetch("/api/calls/" + encodeURIComponent(id) + "/end", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    drop();
    const O = OS();
    if (O && O.toast) O.toast("電話掛斷了");
  }

  window.addEventListener("hashchange", watch);
  window.addEventListener("popstate", watch);
  setInterval(watch, 1200);
  watch();

  window.WarmthCallPill = Object.freeze({
    /** 現在接通中的那一通：{ id, characterId, status, startedAt, name, last }；沒有就是 null */
    current: () => (cur && cur.status === "active" ? { id: cur.id, characterId: cur.characterId, status: cur.status, startedAt: cur.startedAt, name: cur.name, last: cur.last } : null),
    /** 浮窗現在看不看得到（通話中，而且人不在通話畫面） */
    get visible() { return !!(el && !el.hidden && html.classList.contains("wos-on")); },
    open, hangup, track,
  });
})();
