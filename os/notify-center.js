/* WARMTH OS 通知中心與控制中心：window.WarmthNotify（2026-12-17）
   外殼（index.html）載入，一直在背景記錄；畫面第一次打開時才建立。

   通知中心只列這台裝置上真的發生過的事，沒有範例：
   - TA 傳來的訊息（後端 message 事件；同一段聊天疊成一則，寫「還有 N 則」）。「通知預覽」選「只顯示名字」時不記內容。
     你正在看那段聊天時不記；在聊天裡讀過（後端的未讀歸零）就自動拿掉，跟 iPhone 一樣。
   - TA 打來的電話（call 事件）：打開時向 /api/calls/:id 確認，接了、拒接的拿掉，沒接的寫「未接來電」。
   - TA 在聊天裡幫你加的待辦（關閉預覽不儲存標題、時間，完成或刪除後移除。後端 refresh todos 事件 → POST /api/todos/query，只算 TA 建的、這台裝置開始記錄之後的）。
   - 計時器時間到（靈動島的計時器，時鐘不在畫面上時）。
   「訊息通知」關掉時不記訊息、來電、待辦（我的 › 通知與聲音）。
   存在 localStorage「warmth.local.notify.v1」＝{ v:1, list:[…], dropped, todoAt }：
   yw-idn.js 會依身分自動分開；warmth.local.* 不進雲端存檔（只屬於這台裝置）。最多 100 則，滿了拿掉最舊的並在畫面上說拿掉幾則
   （訊息本身還在聊天裡）；存不進去（空間滿了）也照實說。讀不懂的舊資料先另存 .bak。

   控制中心只放真的有作用、顯示真實狀態的開關：
   - 暫停所有自主活動：跟「誰可以主動找你」同一支 GET／PUT /api/autonomy/pause（後端存 yw:pauseAll），不是另一份。
   - 深夜勿擾：warmth.settings 的 dnd（YWPreferences，跟我的 › 通知與聲音、來電鈴聲、推播排程同一份）。
   - 主題：WarmthOS.setTheme（跟「動效、靈動島與開場」同一份）。

   打開：主畫面最上面的通知小膠囊（os/statusbar.js）、從主畫面頂端往下拉（左邊＝通知、右邊＝控制中心）、靈動島往下滑。
   收起：往上滑、點底部橫條或 ×、Esc、返回（iOS 左緣滑回、Android 返回鍵）。
   疊在 #wos-layer 裡（z-index 9100，W3 多工切換器 9000 之上、靈動島 10040 之下），底下的視窗暫時 inert。
   系統或 App 的「減少動態」開著時沒有動畫。 */
(() => {
  "use strict";
  if (window.WarmthNotify) return;

  const KEY = "warmth.local.notify.v1", CAP = 100, TEXT = 90;
  const html = document.documentElement;
  const OS = () => window.WarmthOS || null;
  const PAGE = (p) => new URL("os/" + p, document.baseURI).href;
  const SHEET = "cubic-bezier(.32,.72,0,1)";
  let retired = false;
  const current = () => !retired && window.YWIdn?.isCurrent?.() !== false;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const reduced = () => {
    try { return window.WarmthFluid?.policy?.motion === false || matchMedia("(prefers-reduced-motion: reduce)").matches || html.hasAttribute("data-fluid-still"); }
    catch { return false; }
  };
  const prefs = () => { try { return window.YWPreferences ? window.YWPreferences.notifications() : { notify: true, preview: "full", dnd: true, fromTxt: "23:00", toTxt: "08:00" }; } catch { return { notify: true, preview: "full", dnd: true, fromTxt: "23:00", toTxt: "08:00" }; } };
  const p2 = (n) => String(n).padStart(2, "0");
  const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };

  // ---------------------------------------------------------------- 紀錄
  const KINDS = ["msg", "call", "todo", "timer"];
  const valid = (n) => n && typeof n === "object" && typeof n.id === "string" && KINDS.includes(n.kind) && Number.isFinite(n.at);
  let S = null, saveT = 0, saveErr = false;
  const listeners = new Set();
  function load() {
    if (S) return S;
    let raw = null, o = null, bad = false;
    try { raw = localStorage.getItem(KEY); o = raw ? JSON.parse(raw) : null; } catch { bad = raw != null; o = null; }
    if (raw != null && !bad && !(o && typeof o === "object" && Array.isArray(o.list))) bad = true;
    if (bad) { try { localStorage.setItem(KEY + ".bak", raw); } catch { /* 備份不了也不覆蓋掉：下面照常寫新的 */ } }
    S = { v: 1, list: [], dropped: 0, todoAt: 0 };
    if (o && Array.isArray(o.list)) {
      S.list = o.list.filter(valid).slice(0, CAP);
      S.dropped = Math.max(0, Math.floor(Number(o.dropped) || 0));
      S.todoAt = Number(o.todoAt) || 0;
    }
    // 第一次記錄：從現在開始算（之前 TA 加過的待辦不補成通知）
    if (!S.todoAt) { S.todoAt = Date.now(); save(); }
    scrub();
    return S;
  }
  function save(now) {
    if (!current()) return;
    clearTimeout(saveT);
    const go = () => {
      saveT = 0;
      if (!S || !current()) return;
      const txt = JSON.stringify(S);
      let ok = false;
      try { localStorage.setItem(KEY, txt); ok = localStorage.getItem(KEY) === txt; } catch { ok = false; }
      if (saveErr !== !ok) { saveErr = !ok; emit(); }
    };
    if (now) go(); else saveT = setTimeout(go, 120);
  }
  function emit() {
    const n = unseen();
    for (const fn of [...listeners]) { try { fn(n); } catch { listeners.delete(fn); } }
    if (ui && isOpen()) paint();
  }
  const unseen = () => (S ? S.list.filter((x) => !x.seen).length : 0);
  // 「只顯示名字」：內容不留在這台裝置
  const GENERIC = { text: "傳了一則訊息", voice: "傳了一則語音訊息", image: "傳了一張圖片", sticker: "傳了貼圖" };
  function scrub() {
    if (!S || prefs().preview === "full") return false;
    let changed = false;
    for (const e of S.list) if (e.kind === "msg" && !e.priv) { e.text = GENERIC[e.mk] || GENERIC.text; e.priv = true; changed = true; }
    for(const e of S.list) if(e.kind==="todo" && (!e.priv || e.title || e.due)){
      e.title="";e.due=null;e.priv=true;changed=true;
    }
    if (changed) save(true);
    return changed;
  }
  function add(rec) {
    if (!current()) return null;
    load();
    const list = S.list;
    let e = rec.key ? list.find((x) => x.key === rec.key) : null;
    if (e) {
      list.splice(list.indexOf(e), 1);
      if (e.charId!==rec.charId) delete e.name;
      Object.assign(e, rec, { seen: false });
    } else e = Object.assign({ id: rec.kind + ":" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), seen: false }, rec);
    if (openNow && view === "n") { e.seen = true; fresh.add(e.id); }   // 通知中心開著：新來的直接出現在清單裡，標一個小點
    list.unshift(e);
    while (list.length > CAP) { list.pop(); S.dropped++; }
    save();
    emit();
    return e;
  }
  function drop(id) {
    load();
    const i = S.list.findIndex((x) => x.id === id);
    if (i < 0) return false;
    S.list.splice(i, 1);
    save();
    emit();
    return true;
  }
  function clearAll() {
    load();
    S.list = [];
    S.dropped = 0;
    save(true);
    emit();
  }

  // ---------------------------------------------------------------- 角色名字與頭像（跟靈動島同一支輕量查詢）
  const chars = new Map(), charAsk = new Map();
  function who(id) {
    if (!id || !current()) return Promise.resolve(null);
    if (charAsk.has(id)) return charAsk.get(id).done;
    const shared=window.WarmthIsland?.notificationActor;
    // A previous shell (or a failed island script) still needs the
    // notification center. Its fallback reader has the same lifetime.
    const local=chars.get(id);
    if (!shared && local && Date.now()-local.at<60000) return Promise.resolve(local);
    const entry={ctrl:shared ? null : new AbortController()};
    charAsk.set(id,entry);
    const request=shared ? shared(id) :
      window.fetch("/api/characters?view=island&who="+encodeURIComponent(id),
        {cache:"no-store",signal:entry.ctrl.signal}).then(async r=>{
          const ch=r.ok ? await r.json() : null;
          return ch?.id===id ? ch : null;
        });
    entry.done=request.then(ch=>{
      if (!ch || !current() || charAsk.get(id)!==entry) return null;
      const v={name:String(ch.name||"").slice(0,40),avatar:safeImg(ch.avatar),at:Date.now()};
      chars.delete(id);
      chars.set(id,v);
      while (chars.size>60) chars.delete(chars.keys().next().value);
      return v;
    }).catch(()=>null).finally(()=>{
      if (charAsk.get(id)===entry) charAsk.delete(id);
    });
    return entry.done;
  }
  function forgetActors(id) {
    if (id) chars.delete(id); else chars.clear();
    for (const [key,entry] of charAsk) {
      if (id && id!==key) continue;
      if (!retired && !entry.ctrl) continue; // the island already replaces this read
      charAsk.delete(key);
      entry.ctrl?.abort();
    }
  }
  // Keep the historical name. A group row may have changed sender while
  // the old request was in flight, even though the row itself was reused.
  function named(e) {
    if (!e?.charId) return;
    const sender=e.charId;
    who(sender).then(c=>{
      if (!c || !current() || !S?.list.includes(e) || e.charId!==sender) return;
      if (e.name!==c.name) { e.name=c.name; save(); emit(); }
    });
  }

  // ---------------------------------------------------------------- 事件 → 紀錄
  function textOf(m) {
    const meta = m.meta || {};
    let t = String(meta.sub || (window.YWVfx ? window.YWVfx.display(m.content) : m.content) || "").replace(/\[\[[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();
    if (m.kind === "voice") { const vt = meta.sub || meta.transcript; t = "語音訊息" + (vt ? "：" + String(vt) : ""); }
    else if (m.kind === "image") t = "傳了一張圖片" + (meta.caption ? "：" + String(meta.caption) : "");
    else if (m.kind === "sticker") t = "傳了貼圖" + (meta.name ? "「" + String(meta.name) + "」" : "");
    return t.length > TEXT ? t.slice(0, TEXT - 1) + "…" : t;
  }
  function viewing(conv) {
    try { return !document.hidden && window.WarmthIsland?.viewing?.() === conv; } catch { return false; }
  }
  function onMessage(m, upd) {
    if (!m || !current() || m.sender === "user" || m.sender === "system" || !m.conversationId) return;
    if (!/^(text|voice|image|sticker)$/.test(String(m.kind))) return;
    const meta = m.meta || {};
    if (meta.visit || meta.gcall || m.deletedAt) return;   // 串門（角色之間聊天）不算通知；群通話裡的話你正在聽
    const P = prefs(), full = P.preview === "full";
    load();
    const e = S.list.find((x) => x.kind === "msg" && x.key === "msg:" + m.conversationId);
    if (upd) {   // 字幕、語音轉文字晚一點才到：只更新同一則
      if (e && e.mid === m.id && full) { const t = textOf(m); if (t && t !== e.text) { e.text = t; save(); emit(); } }
      return;
    }
    if (!P.notify || viewing(m.conversationId)) return;
    if (e && e.mid === m.id) return;   // 同一則事件來兩次
    const text = full ? textOf(m) : (GENERIC[m.kind] || GENERIC.text);
    if (!text) return;
    const rec = add({ kind: "msg", key: "msg:" + m.conversationId, convId: String(m.conversationId), charId: String(m.sender), mid: String(m.id || ""), mk: String(m.kind),
      at: Number(m.createdAt) || Date.now(), text, priv: !full, n: e ? (e.n || 1) + 1 : 1 });
    named(rec);
  }
  function onCall(ev) {
    if (!ev.callId || !current() || !prefs().notify) return;
    named(add({ kind: "call", key: "call:" + ev.callId, callId: String(ev.callId), charId: String(ev.characterId || ""), ck: String(ev.kind || ""), video: ev.video === true, st: "ringing", at: Date.now() }));
  }
  function onCallGone(ev) {
    load();
    const e = S.list.find((x) => x.key === "call:" + ev.callId);
    if (e && e.st === "ringing") { e.st = "missed"; save(); emit(); }
  }
  // TA 在聊天裡加的待辦：只看「這台裝置開始記錄之後」建立、而且不是你自己建的
  let todoAsk = null, todoDirty = false;
  // Two actions can create different tasks during the same millisecond.
  // Keep the boundary ids in this session only, including dismissed cards.
  let edgeAt = 0;
  const edgeIds = new Set();
  function checkTodos() {
    if (!current()) return;
    if (todoAsk) { todoDirty=true; return todoAsk; }
    const owner=load(), options=prefs(), since=owner.todoAt;
    const tracked=owner.list.filter(e=>e.kind==="todo").map(e=>e.todoId)
      .filter(id=>typeof id==="string" && id.length>0 && id.length<=100 && !/[\p{Cc}\p{Cs}]/u.test(id));
    const preview=options.notify && options.preview==="full";
    const inclusive=since===edgeAt && edgeIds.size>0 && edgeIds.size<CAP;
    todoAsk = window.fetch("/api/todos/query", { method:"POST",cache:"no-store",headers:{"content-type":"application/json"},
      body:JSON.stringify({view:"notify",since,tracked,preview,inclusive}) }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !Array.isArray(j.todos) || !Array.isArray(j.visible) || !current()) return;
      if (S!==owner || since!==S.todoAt) { todoDirty=true; return; }
      const now=prefs(), full=preview && now.preview==="full";
      const visible=new Map(j.visible.map(t=>[t.id,t]));
      let changed=false;
      S.list=S.list.filter(e=>{
        if(e.kind!=="todo" || !tracked.includes(e.todoId))return true;
        const item=visible.get(e.todoId);
        if(!item || item.createdBy!==e.charId || item.createdAt!==e.at){ changed=true; return false; }
        if(full && !e.priv) {
          const title=String(item.title||"").slice(0,60), due=item.dueAt??null;
          if(e.title!==title || e.due!==due){e.title=title;e.due=due;changed=true;}
        }
        return true;
      });
      if(changed){save();emit();}
      const fresh = j.todos.filter(t=>t?.createdBy && t.createdBy!=="user" && !t.doneAt &&
        (t.createdAt>since || inclusive && t.createdAt===since && !edgeIds.has(t.id)))
        .sort((a,b)=>a.createdAt-b.createdAt);
      if(!fresh.length)return;
      S.todoAt=fresh[fresh.length-1].createdAt;
      if(edgeAt!==S.todoAt){edgeAt=S.todoAt;edgeIds.clear();}
      for(const t of fresh)if(t.createdAt===edgeAt)edgeIds.add(t.id);
      if(!options.notify || !now.notify){save();return;}
      for(const t of fresh)named(add({kind:"todo",key:"todo:"+t.id,todoId:String(t.id),charId:String(t.createdBy),
        priv:!full,title:full?String(t.title||"").slice(0,60):"",due:full?t.dueAt??null:null,at:t.createdAt}));
    }).catch(() => {}).finally(() => {
      todoAsk = null;
      if(todoDirty && current()){todoDirty=false;checkTodos();}
    });
    return todoAsk;
  }
  function onEvent(ev) {
    if (!ev || !ev.type || retired) return;
    if (ev.type === "message") onMessage(ev.message, false);
    else if (ev.type === "message_update") onMessage(ev.message, true);
    else if (ev.type === "call") onCall(ev);
    else if (ev.type === "call_cancelled") onCallGone(ev);
    else if (ev.type === "refresh") {
      if (ev.scope==="characters" || ev.scope==="all") forgetActors();
      else if (/^characters?:/.test(ev.scope)) forgetActors(ev.scope.slice(ev.scope.indexOf(":")+1));
      if (ev.scope==="todos" || ev.scope==="all") checkTodos();
    }
    else if (ev.type === "autonomy" && openNow) readPause();
  }

  // ---------------------------------------------------------------- 打開時核對：讀過的、接過的拿掉
  let convs = null;
  async function reconcile() {
    if (!S || !current()) return;
    let changed = false;
    if (S.list.some((x) => x.kind === "msg")) {
      try {
        const r = await window.fetch("/api/conversations", { cache: "no-store" });
        const rows = r.ok ? await r.json() : null;
        if (Array.isArray(rows)) {
          convs = new Map(rows.map((c) => [String(c.id), c]));
          for (const e of [...S.list]) {
            if (e.kind !== "msg") continue;
            const c = convs.get(e.convId);
            if (c && c.unread === 0 && Number(c.lastMessageAt) >= e.at) { S.list.splice(S.list.indexOf(e), 1); changed = true; }   // 在聊天裡讀過了
            else if (c && c.type === "group" && c.title && e.group !== c.title) { e.group = String(c.title).slice(0, 40); changed = true; }
          }
        }
      } catch { /* 讀不到就照原樣列 */ }
    }
    const calls = S.list.filter((x) => x.kind === "call" && (x.st === "ringing" || x.st === "active")).slice(0, 8);
    await Promise.all(calls.map(async (e) => {
      try {
        const r = await window.fetch("/api/calls/" + encodeURIComponent(e.callId), { cache: "no-store" });
        if (r.status === 404) { e.st = "missed"; changed = true; return; }
        const c = r.ok ? await r.json() : null;
        const st = String(c && c.status || "");
        if (!st) return;
        if (c.startedAt || st === "declined") { S.list.splice(S.list.indexOf(e), 1); changed = true; return; }   // 接了或你拒接的：不算通知
        const next = st === "ringing" ? "ringing" : st === "active" ? "active" : "missed";
        if (next !== e.st) { e.st = next; changed = true; }
      } catch { /* 下次再確認 */ }
    }));
    if (changed) { save(); emit(); }
  }

  // ---------------------------------------------------------------- 點通知 → 真的去處
  async function convOf(charId) {
    try {
      const r = await window.fetch("/api/conversations", { cache: "no-store" });
      const rows = r.ok ? await r.json() : [];
      const c = rows.find((x) => x && x.type === "direct" && Array.isArray(x.members) && x.members[0] === charId);
      return c ? String(c.id) : "";
    } catch { return ""; }
  }
  function openConv(id) {
    const I = window.WarmthIsland;
    if (I && I.openConv) { I.openConv(id); return; }
    try { sessionStorage.setItem("wos.openConv", id); } catch { /* 略過 */ }
    OS()?.nav(PAGE("Main.dc.html"));
  }
  async function go(e) {
    const O = OS();
    if (!O) return;
    if (e.kind === "msg") { drop(e.id); close(); openConv(e.convId); return; }
    if (e.kind === "timer") { drop(e.id); close(); O.nav(PAGE("Clock.dc.html")); return; }
    if (e.kind === "call") {
      let st = "";
      try { const r = await window.fetch("/api/calls/" + encodeURIComponent(e.callId), { cache: "no-store" }); const c = r.ok ? await r.json() : null; st = String(c && c.status || ""); } catch { st = ""; }
      drop(e.id);
      close();
      if (st === "ringing" || st === "active") { O.openApp("#/call/" + encodeURIComponent(e.callId)); return; }
    } else { drop(e.id); close(); }
    // 未接來電、TA 加的待辦：打開和 TA 的聊天（TA 是在聊天裡加的；那段聊天也能回撥）
    const conv = await convOf(e.charId);
    if (conv) openConv(conv);
    else { O.nav(PAGE("Main.dc.html")); setTimeout(() => O.toast?.("找不到和" + (e.name || "TA") + "的聊天，可能已經刪掉了"), 600); }
  }

  // ---------------------------------------------------------------- 控制中心的真實狀態
  const pause = { st: null, err: "", busy: "", note: "" };
  let pauseAsk = null;
  function readPause() {
    if (pauseAsk) return pauseAsk;
    pauseAsk = window.fetch("/api/autonomy/pause", { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || typeof j.paused !== "boolean") throw new Error(j && j.error || "連線失敗");
      pause.st = j; pause.err = "";
    }).catch((e) => { pause.err = "讀不到暫停狀態：" + (e && e.message || "連線失敗"); })
      .finally(() => { pauseAsk = null; if (ui && isOpen()) paint(); });
    return pauseAsk;
  }
  async function setPause(on) {
    if (pause.busy) return;
    pause.busy = on ? "正在暫停…" : "正在恢復…"; pause.note = ""; paint();
    try {
      const r = await window.fetch("/api/autonomy/pause", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paused: on }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || typeof j.paused !== "boolean") throw new Error(j && j.error || "連線失敗，請再試一次");
      pause.st = j; pause.err = "";
      // 外殼：TA 設的鬧鐘、推播排程馬上跟著改（跟「誰可以主動找你」那一頁一樣）
      try { window.YWPhoneAgent?.readPause?.(); } catch { /* 略過 */ }
      try { window.YWPushSched?.run?.(); } catch { /* 略過 */ }
      const kept = (j.kept || []).length;
      pause.note = on ? "所有自主活動都暫停了。你傳訊息、打電話，TA 照常回。" : "恢復了，回到暫停前的設定" + (kept ? "（有 " + kept + " 項照你暫停時改的）" : "") + "，暫停期間的不補發。";
    } catch (e) { pause.note = "沒有" + (on ? "暫停" : "恢復") + "成功：" + (e && e.message || "連線失敗"); }
    pause.busy = "";
    say(pause.note);
    paint();
  }
  function setDnd() {
    const n = prefs(), next = !n.dnd;
    const ok = !!(window.YWPreferences && window.YWPreferences.save({ dnd: next }));
    dndNote = ok ? (next ? "深夜勿擾：" + n.fromTxt + "–" + n.toTxt + "，夜裡 TA 不主動找你，叫醒電話照響" : "深夜勿擾關了，半夜也會通知") : "設定沒有存起來，請檢查這台裝置的儲存空間";
    if (ok) { try { window.YWPushSched?.run?.(); } catch { /* 略過 */ } }
    say(dndNote);
    paint();
  }
  let dndNote = "";
  const THEMES = [
    ["abyss", "深藍夢境"], ["vapor", "蒸汽夢境"], ["christmas", "冬日奇蹟之樹"], ["valentine", "巧克力情書"],
    ["gothic", "薔薇夜宴"], ["amethyst", "紫晶之心"], ["auto", "自動・節日"],
  ];
  let themeOpen = false;

  // ---------------------------------------------------------------- 畫面
  const SVG = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 1.8H4.4z"/><path d="M10 20.2a2.2 2.2 0 0 0 4 0"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18.5V6.8A2.3 2.3 0 0 1 7.3 4.5h9.4A2.3 2.3 0 0 1 19 6.8v6.9a2.3 2.3 0 0 1-2.3 2.3H9z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 4.5h2.4l1.3 3.6-1.8 1.3a10 10 0 0 0 5.5 5.5l1.3-1.8 3.6 1.3v2.4a1.8 1.8 0 0 1-1.9 1.8A14.6 14.6 0 0 1 5.4 6.4a1.8 1.8 0 0 1 1.8-1.9z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9.5h-11zM8.7 10.5V8a3.3 3.3 0 0 1 6.6 0v2.5M12 14.2v2"/></svg>',
    todo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="4"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/></svg>',
    timer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.2 1.6M9.8 3.5h4.4"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 14.6A7.6 7.6 0 0 1 9.4 4.8a7.6 7.6 0 1 0 9.8 9.8z"/></svg>',
    palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h1.9A3.5 3.5 0 0 0 20 10.5C20 6.9 16.4 4 12 4z"/><circle cx="8" cy="11" r="1.1"/><circle cx="11" cy="7.8" r="1.1"/><circle cx="15.2" cy="8.4" r="1.1"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.6 6.6l2.6 2.6M14.8 14.8l2.6 2.6M17.4 6.6l-2.6 2.6M9.2 14.8l-2.6 2.6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.2s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.2c0 5.1-7 9.4-7 9.4z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.8v2.1M12 18.1v2.1M3.8 12h2.1M18.1 12h2.1M6.2 6.2l1.5 1.5M16.3 16.3l1.5 1.5M17.8 6.2l-1.5 1.5M7.7 16.3l-1.5 1.5"/></svg>',
  };
  const APP = { msg: ["聊天", SVG.chat], call: ["電話", SVG.phone], todo: ["待辦", SVG.todo], timer: ["時鐘", SVG.timer] };
  let ui = null, openNow = false, view = "n", fresh = new Set(), clockT = 0, lastFocus = null, inertSet = [], liveT = 0, armClear = 0;

  function build() {
    if (ui) return ui;
    const host = document.getElementById("wos-layer") || document.body;
    const root = document.createElement("div");
    root.id = "wos-nc";
    root.className = "wos-nc";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", "wos-nc-t");
    root.innerHTML =
      '<div class="wos-nc-veil" aria-hidden="true"></div>' +
      '<div class="wos-nc-sheet" tabindex="-1">' +
      '<header class="wos-nc-top" data-pull><h2 id="wos-nc-t" class="wos-nc-sr">通知中心與控制中心</h2>' +
      '<div class="wos-nc-tabs" role="tablist" aria-label="通知中心與控制中心">' +
      '<button type="button" role="tab" id="wos-nc-tn" aria-controls="wos-nc-pn" data-v="n"><span>通知</span><b class="wos-nc-cnt" hidden></b></button>' +
      '<button type="button" role="tab" id="wos-nc-tc" aria-controls="wos-nc-pc" data-v="c"><span>控制中心</span></button></div>' +
      '<button type="button" class="wos-nc-x" data-a="close" aria-label="收起">' + SVG.x + '</button></header>' +
      '<div class="wos-nc-body">' +
      '<section class="wos-nc-pane" role="tabpanel" id="wos-nc-pn" aria-labelledby="wos-nc-tn" tabindex="-1"></section>' +
      '<section class="wos-nc-pane" role="tabpanel" id="wos-nc-pc" aria-labelledby="wos-nc-tc" tabindex="-1" hidden></section></div>' +
      '<button type="button" class="wos-nc-grab" data-a="close" data-pull aria-label="收起（往上滑或點一下）"><i></i></button>' +
      '<p class="wos-nc-live" aria-live="polite"></p></div>';
    host.appendChild(root);
    ui = { root, host, veil: root.querySelector(".wos-nc-veil"), sheet: root.querySelector(".wos-nc-sheet"), pn: root.querySelector("#wos-nc-pn"), pc: root.querySelector("#wos-nc-pc"), live: root.querySelector(".wos-nc-live") };
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    root.addEventListener("pointerdown", onDown);
    return ui;
  }
  function say(t) {
    if (!ui) return;
    clearTimeout(liveT);
    ui.live.textContent = "";
    liveT = setTimeout(() => { if (ui) ui.live.textContent = t; }, 40);
  }

  // ---- 時間的說法
  function ago(t) {
    const now = Date.now(), d = new Date(t), today = new Date(); today.setHours(0, 0, 0, 0);
    const min = Math.floor((now - t) / 60000);
    if (min < 1) return "剛剛";
    if (min < 60) return min + " 分鐘前";
    if (t >= today.getTime()) return hm(t);
    if (t >= today.getTime() - 86400000) return "昨天 " + hm(t);
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + hm(t);
  }
  function dayOf(t) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (t >= today.getTime()) return "今天";
    if (t >= today.getTime() - 86400000) return "昨天";
    const d = new Date(t);
    return (d.getFullYear() !== today.getFullYear() ? d.getFullYear() + " 年 " : "") + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
  }
  const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
  function clockHtml() {
    const d = new Date();
    return '<div class="wos-nc-clock" data-pull><b>' + hm(d.getTime()) + '</b><span>' + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 星期" + WEEK[d.getDay()] + "</span>" + (window.WarmthTone ? "<em>" + esc(window.WarmthTone.text("lock")) + "</em>" : "") + "</div>";
  }

  // ---- 一則通知
  function cardHtml(e) {
    const c = chars.get(e.charId), name = (c && c.name) || e.name || "";
    const [app, icon] = APP[e.kind];
    let title = "", body = "", sub = "", label = "";
    if (e.kind === "msg") {
      title = (name || "TA") + (e.group ? " · " + e.group : "");
      body = e.text || GENERIC.text;
      if ((e.n || 1) > 1) sub = "共 " + e.n + " 則新訊息";
      label = title + "：" + body;
    } else if (e.kind === "call") {
      title = name || "TA";
      const kindTxt = e.ck === "wake" ? "叫醒電話" : e.ck === "reminder" ? "提醒電話" : e.video ? "視訊來電" : "語音來電";
      body = e.st === "ringing" ? kindTxt + "，正在響" : e.st === "active" ? "通話中，點一下回到通話" : "未接來電 · " + kindTxt;
      label = title + "：" + body;
    } else if (e.kind === "todo") {
      title = (name || "TA") + " 幫你加了待辦";
      body = e.title || "";
      sub = (e.due ? "到期 " + (new Date(e.due).getMonth() + 1) + "/" + new Date(e.due).getDate() + " " + hm(e.due) + " · " : "") + "點一下打開和" + (name || "TA") + "的聊天";
      label = title + "：" + body;
    } else {
      title = "計時器";
      body = "時間到了";
      label = "計時器時間到了";
    }
    const av = e.kind === "timer" || !e.charId ? '<span class="wos-nc-av sys">' + icon + "</span>"
      : (c && c.avatar ? '<span class="wos-nc-av"><img alt="" src="' + esc(c.avatar) + '" onerror="this.remove()"><i>' + esc(Array.from(name || "TA").slice(-1)[0]) + "</i></span>"
        : '<span class="wos-nc-av"><i>' + esc(Array.from(name || "TA").slice(-1)[0]) + "</i></span>");
    const missed = e.kind === "call" && e.st === "missed";
    return '<article class="wos-nc-card' + (fresh.has(e.id) ? " new" : "") + (missed ? " missed" : "") + '" data-id="' + esc(e.id) + '">' +
      '<button type="button" class="wos-nc-open" data-a="open" aria-label="' + esc(label + "，" + ago(e.at) + "。點一下打開") + '">' + av +
      '<span class="wos-nc-txt"><span class="wos-nc-meta"><em><i aria-hidden="true">' + icon + "</i>" + app + "</em><time>" + esc(ago(e.at)) + "</time></span>" +
      "<b>" + esc(title) + "</b><span class=\"wos-nc-p\">" + esc(body) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></button>" +
      '<button type="button" class="wos-nc-del" data-a="del" aria-label="清除這則通知">' + SVG.x + "</button></article>";
  }
  function paintNotify() {
    const P = prefs(), list = S ? S.list : [];
    let h = clockHtml();
    if (!list.length) {
      const why = !P.notify ? "「訊息通知」關著，新訊息、來電和 TA 加的待辦不會記在這裡。"
        : "TA 傳訊息、打電話、在聊天裡幫你加待辦，或計時器時間到，會記在這裡。";
      h += '<div class="wos-nc-empty" data-pull><span class="wos-nc-bell" aria-hidden="true">' + SVG.bell + "</span><b>沒有通知</b><p>" + why + "</p>" +
        (!P.notify ? '<button type="button" class="wos-nc-pill" data-a="settings">打開通知設定</button>' : "") + "</div>";
    } else {
      h += '<div class="wos-nc-bar"><span>' + list.length + " 則通知</span>" +
        '<button type="button" class="wos-nc-clear' + (armClear ? " armed" : "") + '" data-a="clear">' + (armClear ? "確定清除 " + list.length + " 則" : "全部清除") + "</button></div>";
      let day = "";
      h += '<div class="wos-nc-list">';
      for (const e of list) {
        const d = dayOf(e.at);
        if (d !== day) { h += '<h3 class="wos-nc-day">' + d + "</h3>"; day = d; }
        h += cardHtml(e);
      }
      h += "</div>";
    }
    const notes = [];
    if (S && S.dropped > 0) notes.push("通知中心只留最近 " + CAP + " 則，更早的 " + S.dropped + " 則已經拿掉（訊息本身還在聊天裡）。");
    if (saveErr) notes.push("這台裝置的儲存空間不夠，新的通知沒有存起來，重新整理後會看不到。");
    if (P.preview !== "full") notes.push("「通知預覽」是「只顯示名字」，所以這裡不記訊息內容。");
    notes.push("只記在這台裝置、只有現在這個身分看得到；在聊天裡讀過的會自己拿掉。");
    h += '<div class="wos-nc-notes">' + notes.map((t) => "<p>" + esc(t) + "</p>").join("") + "</div>";
    ui.pn.innerHTML = h;
  }
  function tile(k, on, icon, title, sub, opts) {
    const o = opts || {};
    const role = o.expand != null ? ' aria-expanded="' + !!o.expand + '"' : ' role="switch" aria-checked="' + !!on + '"';
    return '<button type="button" class="wos-nc-tile' + (o.wide ? " wide" : "") + (on ? " on" : "") + (o.tone ? " " + o.tone : "") + '" data-a="' + k + '"' + role +
      (o.disabled ? " disabled" : "") + (o.busy ? ' aria-busy="true"' : "") + ">" +
      '<span class="wos-nc-ti" aria-hidden="true">' + icon + '</span><span class="wos-nc-tt"><b>' + esc(title) + "</b><small>" + esc(sub) + "</small></span>" +
      (o.expand != null ? '<span class="wos-nc-tc" aria-hidden="true">' + SVG.chev + "</span>" : '<span class="wos-nc-knob" aria-hidden="true"><i></i></span>') + "</button>";
  }
  function paintControl() {
    const O = OS(), P = prefs();
    // 暫停所有自主活動（G1）
    const ps = pause.st, paused = !!(ps && ps.paused);
    const pSub = pause.busy || (pause.err && !ps ? pause.err : !ps ? "讀取中…" : paused ? "暫停中" + (ps.at ? "（" + hm(ps.at) + " 起）" : "") + "，TA 們不會自己找你" : "TA 們照各自的設定主動找你");
    let h = '<div class="wos-nc-grid">';
    h += tile("pause", paused, SVG.pause, "暫停所有自主活動", pSub, { wide: true, tone: "amber", disabled: !ps || !!pause.busy, busy: !!pause.busy });
    // 深夜勿擾
    let quiet = false; try { quiet = !!(window.YWPreferences && window.YWPreferences.quiet()); } catch { quiet = false; }
    const dSub = P.dnd ? P.fromTxt + "–" + P.toTxt + (quiet ? " · 現在生效中" : "") : "關著：半夜也會通知";
    h += tile("dnd", P.dnd, SVG.moon, "深夜勿擾", dSub, { tone: "violet", disabled: !window.YWPreferences });
    // 主題
    const th = O ? O.themeSetting : "abyss", applied = O ? O.dreamName : "";
    const thName = (THEMES.find((t) => t[0] === th) || THEMES[0])[1];
    h += tile("theme", false, SVG.palette, "主題", th === "auto" && applied ? "自動・現在是" + applied : thName, { expand: themeOpen, disabled: !O || !O.setTheme });
    h += "</div>";
    h += '<div class="wos-nc-themes" role="radiogroup" aria-label="主題"' + (themeOpen ? "" : " hidden") + ">" + THEMES.map(([id, n]) => {
      const pic = id === "auto"
        ? '<span class="wos-nc-thp four">' + ["christmas", "valentine", "gothic", "abyss"].map((x) => '<img alt="" loading="lazy" decoding="async" src="os/dream-wall/' + x + '.webp">').join("") + "</span>"
        : '<span class="wos-nc-thp"><img alt="" loading="lazy" decoding="async" src="os/dream-wall/' + id + '.webp"></span>';
      return '<button type="button" role="radio" class="wos-nc-th' + (id === th ? " on" : "") + '" aria-checked="' + (id === th) + '" data-a="pick" data-v="' + id + '">' + pic +
        "<span>" + esc(n) + '</span><i aria-hidden="true">' + SVG.check + "</i></button>";
    }).join("") + "</div>";
    const msgs = [pause.note, dndNote, pause.err && ps ? pause.err : ""].filter(Boolean);
    if (msgs.length) h += '<div class="wos-nc-status">' + msgs.map((t) => "<p>" + esc(t) + "</p>").join("") + "</div>";
    h += '<h3 class="wos-nc-h">更多設定</h3><div class="wos-nc-links">' +
      (O && O.screenLock && O.screenLock.on ? '<button type="button" data-a="lock"><span class="wos-nc-li" aria-hidden="true">' + SVG.lock + '</span><span><b>現在鎖上</b><small>馬上蓋住餘溫的畫面，要解鎖才看得到</small></span>' + SVG.chev + "</button>" : "") +
      '<button type="button" data-a="proactive"><span class="wos-nc-li" aria-hidden="true">' + SVG.heart + '</span><span><b>誰可以主動找你</b><small>每位 TA 的主動聯絡、今天的背景 AI 用量</small></span>' + SVG.chev + "</button>" +
      '<button type="button" data-a="settings"><span class="wos-nc-li" aria-hidden="true">' + SVG.bell + '</span><span><b>通知與聲音</b><small>訊息通知、通知預覽、勿擾時段（在「設定」裡）</small></span>' + SVG.chev + "</button>" +
      '<button type="button" data-a="fx"><span class="wos-nc-li" aria-hidden="true">' + SVG.spark + '</span><span><b>動效、靈動島與開場</b><small>靈動島要顯示的內容、介面效果、開場動畫</small></span>' + SVG.chev + "</button></div>" +
      '<p class="wos-nc-foot">這裡只放真的有作用的開關，顯示的是現在的設定。</p>';
    ui.pc.innerHTML = h;
  }
  function paint() {
    if (!ui) return;
    const keep = document.activeElement && ui.root.contains(document.activeElement) ? focusKey(document.activeElement) : "";
    const pane = view === "n" ? ui.pn : ui.pc, y = pane.scrollTop;
    ui.root.querySelectorAll('[role="tab"]').forEach((b) => {
      const on = b.dataset.v === view;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    const cnt = ui.root.querySelector(".wos-nc-cnt"), n = S ? S.list.length : 0;
    cnt.hidden = !n; cnt.textContent = n > 99 ? "99+" : String(n);
    ui.pn.hidden = view !== "n"; ui.pc.hidden = view !== "c";
    if (view === "n") paintNotify(); else paintControl();
    pane.scrollTop = y;
    if (keep) { const f = ui.root.querySelector(keep); if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ } }
  }
  function focusKey(el) {
    const card = el.closest(".wos-nc-card");
    if (card) return '.wos-nc-card[data-id="' + CSS.escape(card.dataset.id) + '"] [data-a="' + el.dataset.a + '"]';
    if (el.dataset.a === "pick") return '[data-a="pick"][data-v="' + el.dataset.v + '"]';
    if (el.dataset.a) return '[data-a="' + el.dataset.a + '"]';
    if (el.dataset.v) return '[role="tab"][data-v="' + el.dataset.v + '"]';
    return "";
  }
  function setView(v, focus) {
    view = v === "c" ? "c" : "n";
    if (view === "c") readPause();
    else markSeen();
    paint();
    if (focus) ui.root.querySelector('[role="tab"][data-v="' + view + '"]')?.focus();
  }
  function markSeen() {
    if (!S) return;
    let any = false;
    for (const e of S.list) if (!e.seen) { fresh.add(e.id); e.seen = true; any = true; }
    if (any) { save(); for (const fn of [...listeners]) { try { fn(0); } catch { listeners.delete(fn); } } }
  }

  // ---- 動作
  function onClick(ev) {
    const b = ev.target.closest && ev.target.closest("button");
    if (!b || !ui.root.contains(b) || b.disabled) return;
    if (swipeEat) { swipeEat = false; return; }
    if (b.getAttribute("role") === "tab") { setView(b.dataset.v, false); return; }
    const a = b.dataset.a, card = b.closest(".wos-nc-card"), e = card && S && S.list.find((x) => x.id === card.dataset.id);
    if (a === "close") close();
    else if (a === "open" && e) go(e);
    else if (a === "del" && card) dismiss(card, true);
    else if (a === "clear") {
      if (!armClear) { armClear = setTimeout(() => { armClear = 0; paint(); }, 4000); paint(); ui.root.querySelector('[data-a="clear"]')?.focus(); return; }
      clearTimeout(armClear); armClear = 0;
      const n = S.list.length;
      clearAll();
      say("清除了 " + n + " 則通知");
      ui.pn.focus();
    }
    else if (a === "pause") { if (pause.st) setPause(!pause.st.paused); }
    else if (a === "dnd") setDnd();
    else if (a === "lock") { close(true); OS()?.screenLock?.now().catch(() => OS()?.toast("鎖屏沒有載入，等有網路再試")); }
    else if (a === "theme") { themeOpen = !themeOpen; paint(); }
    else if (a === "pick") {
      const O = OS();
      if (!O || !O.setTheme) return;
      O.setTheme(b.dataset.v);
      say("主題換成" + ((THEMES.find((t) => t[0] === b.dataset.v) || [])[1] || ""));
      setTimeout(paint, 60);
    }
    else if (a === "proactive") { close(); OS()?.nav(PAGE("Proactive.html")); }
    else if (a === "settings") { close(); OS()?.nav(PAGE("Settings.dc.html")); }
    else if (a === "fx") { close(true); setTimeout(() => window.WarmthIsland?.settings?.(), 30); }
  }
  function dismiss(card, focusNext) {
    const id = card.dataset.id, next = card.nextElementSibling?.matches?.(".wos-nc-card") ? card.nextElementSibling : card.previousElementSibling?.matches?.(".wos-nc-card") ? card.previousElementSibling : null;
    const nid = next && next.dataset.id;
    const done = () => {
      drop(id);
      say("清除了一則通知");
      if (focusNext) { const f = nid && ui.root.querySelector('.wos-nc-card[data-id="' + CSS.escape(nid) + '"] [data-a="open"]'); (f || ui.pn).focus({ preventScroll: true }); }
    };
    if (reduced() || !card.animate) { done(); return; }
    const h = card.offsetHeight;
    card.animate([{ transform: getComputedStyle(card).transform === "none" ? "translateX(0)" : getComputedStyle(card).transform, opacity: 1, height: h + "px", marginBottom: "" },
      { transform: "translateX(-110%)", opacity: 0, height: "0px", marginBottom: "-8px" }], { duration: window.WarmthMotion?.ms(260) ?? 260, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.then(done, done);
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    const tab = e.target.closest && e.target.closest('[role="tab"]');
    if (tab && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      setView(e.key === "ArrowLeft" || e.key === "Home" ? "n" : "c", true);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      const card = e.target.closest && e.target.closest(".wos-nc-card");
      if (card) { e.preventDefault(); dismiss(card, true); }
    }
  }

  // ---- 手勢：卡片往左滑清除；標題、時間、底部橫條往上滑收起
  let g = null, swipeEat = false;
  function onDown(e) {
    if (g || e.isPrimary===false || window.WarmthMotion?.gestures()===false || e.button>0) return;
    const card = e.target.closest(".wos-nc-card"), pull = e.target.closest("[data-pull]");
    if (card && !e.target.closest('[data-a="del"]')) g = { kind: "card", el: card, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, on: false };
    else if (pull || e.target === ui.veil) g = { kind: "sheet", id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dy: 0, on: false };
    else return;
    g.t=e.timeStamp;g.v=0;g.last=0;
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }
  function onMove(e) {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    const pos=g.kind==="card" ? dx : dy;
    g.v=g.v*.5+.5*(pos-g.last)/Math.max(5,e.timeStamp-g.t);
    g.last=pos;g.t=e.timeStamp;
    if (!g.on) {
      if (g.kind === "card" && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) { g.on = true; g.el.classList.add("drag"); try { g.el.setPointerCapture(e.pointerId); } catch { /* 略過 */ } }
      else if (g.kind === "sheet" && dy < -8 && Math.abs(dy) > Math.abs(dx)) {
        g.on=true;
        g.height=sheetH();
        g.start=freezeSheet();
      }
      else if (Math.abs(dy) > 12 || Math.abs(dx) > 12) { end(); return; }
      else return;
    }
    e.preventDefault();
    if (g.kind === "card") { g.dx = Math.min(24, dx); g.el.style.transform = "translateX(" + (g.dx > 0 ? g.dx * 0.3 : g.dx) + "px)"; }
    else { g.dy = Math.min(0,g.start+dy); place(g.dy,g.height); }
  }
  function onUp(e) {
    if (!g || e.pointerId !== g.id) return;
    const G=g, released=e.type==="pointerup", v=released && e.timeStamp-G.t<100 ? G.v : 0;
    end();
    if (!G.on) return;
    swipeEat = true;
    setTimeout(() => { swipeEat = false; }, 0);
    if (G.kind === "card") {
      G.el.classList.remove("drag");
      if (released && v<.45 && (G.dx < -Math.min(110, G.el.offsetWidth * .32) || (G.dx < -40 && v < -.5))) dismiss(G.el, false);
      else {
        const motion=window.WarmthMotion;
        const duration=motion?.ms("refresh") ?? 300;
        const ease=motion?.easing(motion.release(v,-G.dx,"refresh")) || SHEET;
        G.el.style.transition = reduced() ? "none" : "transform "+duration+"ms "+ease;
        G.el.style.transform = "";
        setTimeout(() => { if (!G.el.classList.contains('drag')) G.el.style.transition = ""; }, duration+20);
      }
    } else {
      if (released && v<.45 && (G.dy < -G.height * .18 || v < -.45)) close(false,v);
      else snapOpen(v);
    }
  }
  function end() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    g = null;
  }

  // ---- 開與關
  const sheetH = () => (ui && ui.sheet.getBoundingClientRect().height) || window.innerHeight || 800;
  function sheetY() {
    const t=getComputedStyle(ui.sheet).transform;
    return t==="none" ? 0 : new DOMMatrixReadOnly(t).m42;
  }
  function freezeSheet() {
    clearTimeout(animTo.t);
    const y=sheetY();
    ui.sheet.style.transition=ui.veil.style.transition="none";
    place(y);
    return y;
  }
  function place(y,H=sheetH()) {
    ui.sheet.style.transform = "translate3d(0," + Math.round(y) + "px,0)";
    const p=Math.max(0, Math.min(1, 1 + y / H));
    ui.veil.style.opacity = String(p);
    if (window.WarmthMotion?.glass()) ui.sheet.style.setProperty("--wm-blur",Math.round(p*30)+"px");
  }
  function animTo(y, after, speed=0) {
    const still = reduced();
    const duration=window.WarmthMotion?.ms("sheet") ?? 380;
    const motion=window.WarmthMotion;
    const ease=motion?.easing(motion.release(speed,y-sheetY(),"sheet"),true) || SHEET;
    const t = still ? "none" : "transform "+duration+"ms "+ease+",backdrop-filter "+duration+"ms ease-out";
    ui.sheet.style.transition = t;
    ui.veil.style.transition = still ? "none" : "opacity "+duration+"ms ease-out";
    void ui.sheet.offsetWidth;
    place(y);
    clearTimeout(animTo.t);
    if (after) animTo.t = setTimeout(after, still ? 0 : duration+10);
  }
  function snapOpen(speed) { animTo(0, () => { if (ui) { ui.sheet.style.transition = ""; ui.sheet.style.transform = ""; } },speed); }
  function canOpen() { const O = OS(); return !!O && O.visible && !html.classList.contains("wos-boot") && !html.classList.contains("wos-legacy") && !html.classList.contains("wos-locked") && current(); }
  // 底下的視窗暫時點不到、Tab 不進去（從主畫面往下拉時，放手之後才鎖，免得拉到一半的手指被中斷）
  function lockBehind() {
    if (!ui || !openNow || inertSet.length) return;
    for (const w of ui.host.querySelectorAll(":scope > .wos-win")) { inertSet.push([w, w.inert]); w.inert = true; }
  }
  function show(v) {
    build();
    try { window.WarmthIsland?.hush?.(); } catch { /* 靈動島沒載入 */ }
    load();
    scrub();
    if(S.list.some(e=>e.kind==="todo"))checkTodos();
    if (!openNow) {
      openNow = true;
      fresh = new Set();
      lastFocus = document.activeElement;
      try { if (window.WarmthSwitcher?.isOpen?.()) window.WarmthSwitcher.close(true); } catch { /* 略過 */ }
      inertSet = [];
      ui.root.hidden = false;
      html.classList.add("wos-nc-open");
      clearInterval(clockT);
      clockT = setInterval(() => { const c = ui && view === "n" && ui.pn.querySelector(".wos-nc-clock b"); if (c) c.textContent = hm(Date.now()); }, 15000);
      reconcile().then(() => { if (openNow) paint(); });
    }
    view = v === "c" ? "c" : "n";
    if (view === "c") readPause(); else markSeen();
    paint();
    emit();
  }
  function open(v) {
    if (!canOpen()) return false;
    const was=openNow, returning=ui && !ui.root.hidden;
    show(v);
    lockBehind();
    if (!was) { if (returning) freezeSheet(); else place(-sheetH()); snapOpen(); }
    ui.sheet.focus({ preventScroll: true });
    return true;
  }
  function close(now,speed=0) {
    if (!ui || !openNow) return;
    openNow = false;
    clearInterval(clockT);
    clearTimeout(armClear); armClear = 0;
    themeOpen = false;
    pause.note = ""; dndNote = "";
    end();
    const fin = () => {
      if (openNow || !ui) return;
      ui.root.hidden = true;
      ui.sheet.style.transform = ""; ui.sheet.style.transition = ""; ui.veil.style.opacity = ""; ui.veil.style.transition = "";
      ui.root.classList.remove("pulling");
    };
    for (const [w, was] of inertSet) w.inert = was;
    inertSet = [];
    html.classList.remove("wos-nc-open");
    if (lastFocus && lastFocus.isConnected && lastFocus !== document.body) { try { lastFocus.focus({ preventScroll: true }); } catch { /* 略過 */ } }
    lastFocus = null;
    if (now) { clearTimeout(animTo.t); fin(); } else animTo(-sheetH(), fin,speed);
  }
  // 主畫面頂端往下拉：手指拉多少、面板就下來多少（statusbar.js 呼叫）
  let pullV = "n", pullHeight=0,pullStart=0;
  function drag(phase, dy, v, vy) {
    if (phase === "start") {
      if (openNow || !canOpen() || window.WarmthMotion?.gestures()===false) return false;
      pullV = v === "c" ? "c" : "n";
      const returning=ui && !ui.root.hidden;
      show(pullV);
      ui.root.classList.add("pulling");   // 拉的時候面板不接事件：滑鼠拖曳也繼續回到主畫面
      pullHeight=sheetH();
      pullStart=returning ? freezeSheet() : -pullHeight;
      ui.sheet.style.transition = "none"; ui.veil.style.transition = "none";
      place(pullStart,pullHeight);
      return true;
    }
    if (!ui || !openNow) return false;
    const H=pullHeight||sheetH();
    if (phase === "move") { place(Math.min(0,pullStart+Math.max(0,dy)),H); return true; }
    ui.root.classList.remove("pulling");
    if (phase === "end" && (vy||0)>-.45 && (dy > Math.min(140, H * 0.16) || (vy || 0) > 0.45)) {
      lockBehind();
      snapOpen(vy);
      ui.sheet.focus({ preventScroll: true });
    } else close(false,vy);
    return true;
  }
  const isOpen = () => openNow;

  // ---------------------------------------------------------------- 啟動
  let started = false;
  function start() {
    const O = OS();
    if (started || !O || !document.body) return;
    started = true;
    load();
    const off = O.subscribe(onEvent);
    document.addEventListener("yw:owner-leaving", () => {
      retired = true;
      forgetActors();
      S={v:1,list:[],dropped:0,todoAt:0};
      if (typeof off === "function") off();
      clearTimeout(saveT);
      close(true);
      listeners.clear();
    }, { once: true });
    // 開機時看一次有沒有 App 關著時 TA 加的待辦（本機資料庫，不連網）
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 2500));
    idle(() => { if (current()) checkTodos(); }, { timeout: 6000 });
    // 返回（iOS 左緣滑回、Android 返回鍵）只收起面板：外殼的 popstate 先問這裡（開著 App 時補回被退掉的那格），主畫面時這裡收
    window.addEventListener("popstate", () => { if (openNow) close(true); });
    // 借舊介面的畫面（來電…）、開機遮罩、身分切換：立刻收起
    new MutationObserver(() => { if (openNow && (html.classList.contains("wos-legacy") || html.classList.contains("wos-boot"))) close(true); })
      .observe(html, { attributes: true, attributeFilter: ["class"] });
    // 別的畫面改了「通知與聲音」：控制中心、內容預覽跟著變
    window.addEventListener("yw:notify-privacy",()=>{ if(current() && scrub() && openNow)paint(); });
    window.addEventListener("storage", (e) => {
      if (!current()) return;
      if (!e.key || /warmth\.settings$/.test(e.key)) { scrub(); if (openNow) paint(); }
      if (e.key && /warmth\.local\.notify\.v1$/.test(e.key) && !saveT) { S = null; load(); emit(); }   // 同一個身分的另一個分頁記了新的
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && openNow) reconcile().then(() => openNow && paint()); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
  (function wait(n) { if (started) return; if (OS()) { start(); return; } if (n < 80) setTimeout(() => wait(n + 1), 250); })(0);

  window.WarmthNotify = Object.freeze({
    /** 打開：view "n"＝通知、"c"＝控制中心；外殼沒在顯示時回傳 false */
    open,
    close,
    toggle: (v) => (openNow && (!v || v === view) ? (close(), false) : open(v)),
    isOpen,
    get view() { return view; },
    /** 主畫面頂端往下拉（os/statusbar.js）：phase start｜move｜end｜cancel，dy＝往下拉了幾 px，vy＝放手時的速度（px/ms） */
    drag,
    /** 還沒在通知中心看過的則數 */
    count: () => (S ? unseen() : (load(), unseen())),
    total: () => (load(), S.list.length),
    /** 則數變了就呼叫 fn(還沒看過的則數)；回傳取消訂閱 */
    on(fn) { if (typeof fn !== "function") return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
    /** 靈動島：計時器時間到（時鐘不在畫面上時）記一則 */
    timer() { add({ kind: "timer", key: "timer", at: Date.now() }); },
  });
})();
